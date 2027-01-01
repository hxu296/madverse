// Command load simulates moving players against a dedicated loopback server.
package main

import (
	"bytes"
	"encoding/binary"
	"encoding/json"
	"flag"
	"fmt"
	"log"
	"math"
	"net/http"
	"os"
	"strconv"
	"sync"
	"sync/atomic"
	"time"

	"github.com/gorilla/websocket"
)

const (
	tick        = 100 * time.Millisecond
	nearbyLimit = 100
	stale       = 500  // milliseconds (JSON 10 Hz threshold)
	maxAgeMs    = 1000 // histogram cap for reporting p50/p95/p99
	chatText    = "Hello from the Terrace"

	worldBinVersion = 2
	binFlagFull     = 1 << 0
	binFlagHotdog   = 1 << 1
	binFlagHasPeers = 1 << 2
	binFlagHasGone  = 1 << 3
	binFlagControl  = 1 << 4
	binFlagMarker   = 1 << 7
)

type player struct {
	conn                  *websocket.Conn
	sent, received, fresh int
	bytesSent, bytesRecv  int64
	binFrames             int
	self, chatFrom        int
	optBin                atomic.Bool
	ages                  [maxAgeMs + 1]int
	readErr, writeErr     error
}

func (p *player) move(start time.Time, rounds, spacing, id, count int, chat, stationary bool) error {
	// Spread the sends across each tick. Walk small circles on a grid.
	next := start.Add(tick * time.Duration(id) / time.Duration(count))
	width := int(math.Ceil(math.Sqrt(float64(count))))
	bx := (id%width - width/2) * spacing
	bz := (id/width - width/2) * spacing
	binSent := false
	for r := range rounds {
		time.Sleep(time.Until(next))
		next = next.Add(tick)
		if !binSent && p.optBin.Load() {
			msg := []byte(`{"bin":true}`)
			if err := p.conn.WriteMessage(websocket.TextMessage, msg); err != nil {
				return err
			}
			p.bytesSent += int64(len(msg))
			binSent = true
		}
		if stationary && r > 0 && r%40 != 0 {
			continue
		}
		// Use monotonic milliseconds as the sequence number to measure the
		// age of each pose as seen by other players on this machine.
		seq := int(time.Since(start).Milliseconds()) + 1
		var x, z, yaw, vx int
		if stationary {
			x, z, yaw, vx = bx, bz, 900, 0
		} else {
			t := float64(seq) / 1000
			x = bx + int(200*math.Sin(t))
			z = bz + int(200*math.Cos(t))
			yaw = int(t*1800/math.Pi+900) % 3600
			vx = 200
		}
		raw, err := json.Marshal([13]int{seq, x, z, 0, yaw, 0, vx})
		if err != nil {
			return err
		}
		if err := p.conn.WriteMessage(websocket.TextMessage, raw); err != nil {
			return err
		}
		p.bytesSent += int64(len(raw))
		p.sent++
		if chat && id == 0 && p.sent == min(11, rounds/2+1) {
			msg, _ := json.Marshal(map[string]string{"chat": chatText})
			if err := p.conn.WriteMessage(websocket.TextMessage, msg); err != nil {
				return err
			}
			p.bytesSent += int64(len(msg))
		}
	}
	return nil
}

func (p *player) applyBinary(data []byte, peers map[int]int, now int) (online int, err error) {
	if len(data) < 5 || data[0] != worldBinVersion || data[1] != 0 {
		return 0, fmt.Errorf("invalid binary header")
	}
	online = int(binary.LittleEndian.Uint16(data[2:4]))
	flags := data[4]
	if online < 1 || flags&binFlagMarker == 0 || flags&0x60 != 0 {
		return 0, fmt.Errorf("invalid binary flags")
	}
	full := flags&binFlagFull != 0
	if full && flags&binFlagHasGone != 0 {
		return 0, fmt.Errorf("full frame with gone list")
	}
	off := 5
	if flags&binFlagHotdog != 0 {
		_, n := binary.Uvarint(data[off:])
		if n <= 0 || off+n+12 > len(data) {
			return 0, fmt.Errorf("invalid hotdog section")
		}
		off += n + 12
	}
	if flags&binFlagHasGone != 0 {
		if off+2 > len(data) {
			return 0, fmt.Errorf("truncated gone count")
		}
		gc := int(binary.LittleEndian.Uint16(data[off : off+2]))
		off += 2
		for range gc {
			id, n := binary.Uvarint(data[off:])
			if n <= 0 || id < 1 {
				return 0, fmt.Errorf("invalid gone id")
			}
			off += n
			delete(peers, int(id))
		}
	}
	if full {
		clear(peers)
	}
	if flags&binFlagHasPeers != 0 {
		if off+10 > len(data) {
			return 0, fmt.Errorf("truncated peers header")
		}
		pc := int(binary.LittleEndian.Uint16(data[off+8 : off+10]))
		off += 10
		for range pc {
			idU, n1 := binary.Uvarint(data[off:])
			if n1 <= 0 || idU < 1 {
				return 0, fmt.Errorf("invalid peer id")
			}
			off += n1
			rawSeq, n2 := binary.Uvarint(data[off:])
			if n2 <= 0 || rawSeq < 1 {
				return 0, fmt.Errorf("invalid peer seq")
			}
			off += n2
			if off+14 > len(data) {
				return 0, fmt.Errorf("truncated peer record")
			}
			iaf := data[off+12]
			actTag := (iaf >> 5) & 0x03
			off += 14
			if actTag == 1 || actTag == 2 {
				if off+10 > len(data) {
					return 0, fmt.Errorf("truncated activity payload")
				}
				off += 10
			}
			id := int(idU)
			seq := int(rawSeq)
			if !full {
				if prev, ok := peers[id]; ok {
					seq = prev + seq
				}
			}
			if id == p.self || seq > now {
				return 0, fmt.Errorf("invalid peer seq %d > %d", seq, now)
			}
			peers[id] = seq
		}
	}
	if flags&binFlagControl != 0 {
		cl, n := binary.Uvarint(data[off:])
		if n <= 0 || off+n+int(cl) != len(data) {
			return 0, fmt.Errorf("invalid control block")
		}
		off += n + int(cl)
	}
	if off != len(data) {
		return 0, fmt.Errorf("trailing bytes in binary frame")
	}
	if len(peers) > nearbyLimit {
		return 0, fmt.Errorf("peer limit exceeded: %d", len(peers))
	}
	return online, nil
}

func (p *player) watch(start, end time.Time, count int, useBin bool, stationaryPct int) error {
	p.conn.SetReadDeadline(end)
	// Reuse buffers across ticks, including the individual [id, frame] rows.
	var buf bytes.Buffer
	var snapshot struct {
		Self, Online int
		Bin          bool
		Nearby       []json.RawMessage
		From         int
		Chat         string
	}
	seen := make(map[int]bool, nearbyLimit+1)
	peers := make(map[int]int, nearbyLimit)
	for time.Now().Before(end) {
		kind, reader, err := p.conn.NextReader()
		if err == nil {
			buf.Reset()
			_, err = buf.ReadFrom(reader)
		}
		if err != nil {
			if os.IsTimeout(err) {
				break
			}
			return err
		}
		p.bytesRecv += int64(buf.Len())
		now := int(time.Since(start).Milliseconds()) + 1
		if kind == websocket.BinaryMessage {
			if !useBin {
				return fmt.Errorf("unexpected binary frame in JSON mode")
			}
			online, err := p.applyBinary(buf.Bytes(), peers, now)
			if err != nil {
				return err
			}
			p.received++
			p.binFrames++
			fresh := online == count && len(peers) == min(nearbyLimit, count-1)
			for _, seq := range peers {
				age := now - seq
				if stationaryPct == 0 {
					p.ages[min(max(age, 0), maxAgeMs)]++
					fresh = fresh && age < 750
				}
			}
			if fresh {
				p.fresh++
			}
			continue
		}
		snapshot.Self, snapshot.Online, snapshot.Bin, snapshot.From, snapshot.Chat = 0, 0, false, 0, ""
		if err := json.Unmarshal(buf.Bytes(), &snapshot); err != nil {
			return err
		}
		if snapshot.Chat != "" {
			if snapshot.Chat != chatText || snapshot.From < 1 || p.chatFrom != 0 {
				return fmt.Errorf("invalid or duplicate chat")
			}
			p.chatFrom = snapshot.From
			continue
		}
		if snapshot.Self < 1 || snapshot.Online < 1 || len(snapshot.Nearby) > nearbyLimit {
			return fmt.Errorf("invalid world snapshot")
		}
		p.self = snapshot.Self
		if useBin && snapshot.Bin {
			p.optBin.Store(true)
		}
		p.received++
		fresh := snapshot.Online == count && len(snapshot.Nearby) == min(nearbyLimit, count-1)
		clear(seen)
		clear(peers)
		seen[snapshot.Self] = true
		for _, row := range snapshot.Nearby {
			// Only parse the ID and sequence from the server's compact JSON.
			key, frame, _ := bytes.Cut(row[1:], []byte(",["))
			head, _, _ := bytes.Cut(frame, []byte(","))
			id, idErr := strconv.Atoi(string(key))
			seq, seqErr := strconv.Atoi(string(head))
			if idErr != nil || id < 1 || seen[id] || seqErr != nil || seq < 1 || seq > now || bytes.Count(frame, []byte(",")) != 12 {
				return fmt.Errorf("invalid nearby player")
			}
			seen[id] = true
			peers[id] = seq
			if stationaryPct == 0 {
				age := now - seq
				p.ages[min(max(age, 0), maxAgeMs)]++
				fresh = fresh && age < stale
			}
		}
		if fresh {
			p.fresh++
		}
	}
	return nil
}

func isStationary(id, pct int) bool {
	if pct <= 0 {
		return false
	}
	if pct >= 100 {
		return true
	}
	return (id*pct)/100 != ((id+1)*pct)/100
}

func main() {
	port := flag.Int("port", 3000, "loopback port")
	count := flag.Int("players", 512, "concurrent players")
	rounds := flag.Int("rounds", 150, "updates per player at 10 Hz")
	dense := flag.Bool("dense", false, "put all players within sight of each other")
	chat := flag.Bool("chat", false, "verify one world message reaches everyone including the sender")
	useBin := flag.Bool("binary", false, "opt into v2 binary delta snapshots")
	stationaryPct := flag.Int("stationary", 0, "percentage of stationary players sending 4s heartbeats (0-100)")
	flag.Parse()
	if *port < 1 || *port > 65535 || *count < 2 || *rounds < 5 || *stationaryPct < 0 || *stationaryPct > 100 {
		log.Fatal("use a valid port, at least two players, at least five rounds and stationary 0..100")
	}
	spacing := 1300 // cm, enough peers within 185 m even in the corners
	if *dense {
		spacing = 250
	}
	server := fmt.Sprintf("127.0.0.1:%d", *port)
	headers := http.Header{"Origin": {"http://" + server}}
	dialer := websocket.Dialer{HandshakeTimeout: 5 * time.Second}
	players := make([]player, *count)
	var wg sync.WaitGroup
	for i := range players {
		wg.Go(func() {
			c, _, err := dialer.Dial("ws://"+server+"/api/world/v1", headers)
			if err != nil {
				log.Fatal(err)
			}
			players[i].conn = c
		})
	}
	wg.Wait()
	start := time.Now().Add(tick)
	duration := time.Duration(*rounds) * tick
	end := start.Add(duration)
	for i := range players {
		p := &players[i]
		p.conn.SetWriteDeadline(end.Add(time.Second))
		stat := isStationary(i, *stationaryPct)
		wg.Go(func() { p.readErr = p.watch(start, end, *count, *useBin, *stationaryPct) })
		wg.Go(func() { p.writeErr = p.move(start, *rounds, spacing, i, *count, *chat, stat) })
	}
	wg.Wait()
	var ages [maxAgeMs + 1]int
	total := 0
	sent, received, binFrames, failed, delivered := 0, 0, 0, 0, 0
	var totalBytesSent, totalBytesRecv int64
	goodbye := websocket.FormatCloseMessage(websocket.CloseNormalClosure, "")
	for i := range players {
		p := &players[i]
		p.conn.WriteControl(websocket.CloseMessage, goodbye, end.Add(time.Second))
		p.conn.Close()
		sent += p.sent
		received += p.received
		binFrames += p.binFrames
		totalBytesSent += p.bytesSent
		totalBytesRecv += p.bytesRecv
		if *chat {
			if p.chatFrom > 0 && p.chatFrom == players[0].self {
				delivered++
			} else if p.readErr == nil {
				p.readErr = fmt.Errorf("missing chat or wrong sender")
			}
		}
		for ms, n := range p.ages {
			ages[ms] += n
			total += n
		}
		// Require a full roster and recent poses on most ticks per player.
		minFresh := *rounds * 8 / 10
		if *stationaryPct >= 100 {
			minFresh = 1
		}
		if p.readErr != nil || p.writeErr != nil || p.fresh < minFresh || (*useBin && p.binFrames == 0) {
			if failed == 0 {
				log.Printf("player %d: read %v, write %v, %d/%d fresh snapshots, %d binFrames", i, p.readErr, p.writeErr, p.fresh, *rounds, p.binFrames)
			}
			failed++
		}
	}
	secs := duration.Seconds()
	egressMBs := float64(totalBytesRecv) / secs / (1024 * 1024)
	egressKBs := float64(totalBytesRecv) / secs / 1024 / float64(*count)
	ingressKBs := float64(totalBytesSent) / secs / 1024
	mode := "json"
	if *useBin {
		mode = "bin-v2"
	}
	fmt.Printf("%d players (%s, dense=%v, stat=%d%%), %s, %d updates (%.0f/s), %d snapshots (%.0f/s), %d failed players\n",
		*count, mode, *dense, *stationaryPct, duration, sent, float64(sent)/secs, received, float64(received)/secs, failed)
	fmt.Printf("egress: %.2f MB/s (%.2f KB/s/player), ingress: %.1f KB/s\n", egressMBs, egressKBs, ingressKBs)
	if *chat {
		fmt.Printf("world chat delivered to %d/%d players\n", delivered, *count)
	}
	if total > 0 {
		percentile := func(percent int) string {
			rank := total * percent / 100
			for ms, n := range ages[:maxAgeMs] {
				rank -= n
				if rank < 0 {
					return fmt.Sprintf("%dms", ms)
				}
			}
			return fmt.Sprintf(">=%dms", maxAgeMs)
		}
		fmt.Printf("visible pose age: p50 %s, p95 %s, p99 %s\n", percentile(50), percentile(95), percentile(99))
	}
	if failed > 0 {
		os.Exit(1)
	}
}
