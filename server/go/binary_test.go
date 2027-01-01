package main

import (
	"bytes"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

type decodedPeer struct {
	id    int
	frame []int
	far   bool
}

type decodedBin struct {
	full       bool
	online     int
	hasHotdog  bool
	hotdog     hotdogState
	gone       []int
	changed    []decodedPeer
	hasControl bool
	controlRaw []byte
	control    struct {
		Hunt       json.RawMessage    `json:"hunt"`
		Cars       map[string][]int   `json:"cars"`
		Profiles   map[string]profile `json:"profiles"`
		Activities map[string]uint16  `json:"activities"`
	}
}

func decodeBinPacket(t *testing.T, data []byte, prevSeqs map[int]int) decodedBin {
	t.Helper()
	if len(data) < 5 {
		t.Fatalf("packet too short: %d", len(data))
	}
	if data[0] != worldBinVersion || data[1] != 0 {
		t.Fatalf("bad header: %v", data[:5])
	}
	flags := data[4]
	if flags&binFlagMarker == 0 || flags&0x60 != 0 {
		t.Fatalf("bad flags: 0x%02x", flags)
	}
	out := decodedBin{
		full:       flags&binFlagFull != 0,
		online:     int(binary.LittleEndian.Uint16(data[2:4])),
		hasHotdog:  flags&binFlagHotdog != 0,
		hasControl: flags&binFlagControl != 0,
	}
	if out.full && flags&binFlagHasGone != 0 {
		t.Fatal("full frame cannot include gone list")
	}
	off := 5
	if out.hasHotdog {
		drv, n := binary.Uvarint(data[off:])
		if n <= 0 || off+n+12 > len(data) {
			t.Fatal("truncated hotdog")
		}
		off += n
		out.hotdog = hotdogState{
			driver: int(drv),
			x:      int(int32(binary.LittleEndian.Uint32(data[off : off+4]))),
			z:      int(int32(binary.LittleEndian.Uint32(data[off+4 : off+8]))),
			y:      int(int16(binary.LittleEndian.Uint16(data[off+8 : off+10]))),
			yaw:    int(binary.LittleEndian.Uint16(data[off+10 : off+12])),
		}
		off += 12
	}
	if flags&binFlagHasGone != 0 {
		gc := int(binary.LittleEndian.Uint16(data[off : off+2]))
		off += 2
		for range gc {
			id, n := binary.Uvarint(data[off:])
			if n <= 0 {
				t.Fatal("bad gone uvarint")
			}
			off += n
			out.gone = append(out.gone, int(id))
			delete(prevSeqs, int(id))
		}
	}
	if out.full {
		clear(prevSeqs)
	}
	if flags&binFlagHasPeers != 0 {
		baseX := int(int32(binary.LittleEndian.Uint32(data[off : off+4])))
		baseZ := int(int32(binary.LittleEndian.Uint32(data[off+4 : off+8])))
		pc := int(binary.LittleEndian.Uint16(data[off+8 : off+10]))
		off += 10
		for range pc {
			idU, n1 := binary.Uvarint(data[off:])
			off += n1
			rawSeq, n2 := binary.Uvarint(data[off:])
			off += n2
			id := int(idU)
			seq := int(rawSeq)
			if !out.full {
				if prev, ok := prevSeqs[id]; ok {
					seq = prev + seq
				}
			}
			dx := int(int16(binary.LittleEndian.Uint16(data[off : off+2])))
			dz := int(int16(binary.LittleEndian.Uint16(data[off+2 : off+4])))
			y := int(int16(binary.LittleEndian.Uint16(data[off+4 : off+6])))
			ymp := binary.LittleEndian.Uint16(data[off+6 : off+8])
			vx := int(int16(binary.LittleEndian.Uint16(data[off+8 : off+10])))
			vz := int(int16(binary.LittleEndian.Uint16(data[off+10 : off+12])))
			iaf := data[off+12]
			greeting := int(data[off+13])
			off += 14
			yaw := int(ymp & 0x0fff)
			mode := int((ymp >> 12) & 0x07)
			paused := int((ymp >> 15) & 1)
			interior := int(iaf & 0x1f)
			actTag := int((iaf >> 5) & 0x03)
			far := iaf&0x80 != 0
			frame := []int{seq, baseX + dx, baseZ + dz, y, yaw, mode, vx, vz, interior, greeting, paused, 0, actTag}
			if actTag == 1 || actTag == 2 {
				for range 5 {
					frame = append(frame, int(int16(binary.LittleEndian.Uint16(data[off:off+2]))))
					off += 2
				}
			}
			prevSeqs[id] = seq
			out.changed = append(out.changed, decodedPeer{id: id, frame: frame, far: far})
		}
	}
	if out.hasControl {
		cl, n := binary.Uvarint(data[off:])
		off += n
		out.controlRaw = append([]byte(nil), data[off:off+int(cl)]...)
		off += int(cl)
		if err := json.Unmarshal(out.controlRaw, &out.control); err != nil {
			t.Fatalf("bad control JSON %s: %v", out.controlRaw, err)
		}
	}
	if off != len(data) {
		t.Fatalf("unconsumed bytes: off=%d len=%d", off, len(data))
	}
	return out
}

func TestBinaryRoundTripAllBounds(t *testing.T) {
	cases := []struct {
		name  string
		obsX  int
		obsZ  int
		obsIn int
		frame []int
	}{
		{
			name: "min_bounds", obsX: -350000, obsZ: -170000, obsIn: 0,
			frame: []int{1, -358400, -179200, -400, 0, 0, -3500, -3500, 0, 0, 0, 0, 0},
		},
		{
			name: "max_bounds_sailing", obsX: 170000, obsZ: 120000, obsIn: 31,
			frame: []int{2147483647, 179200, 128000, 22000, 3599, 4, 3500, 3500, 31, 255, 1, 0, 1, -155, 38, -100, 100, -100},
		},
		{
			name: "fishing_extremes", obsX: 0, obsZ: 0, obsIn: 0,
			frame: []int{99999, 18500, 0, 1234, 1800, 3, -123, 456, 0, 42, 0, 0, 2, -9500, 9500, -4500, -180, 100},
		},
		{
			name: "hotdog_mode", obsX: 52000, obsZ: 30000, obsIn: 0,
			frame: []int{42, 52674, 30153, 542, 1360, 5, 400, 0, 0, 7, 0, 0, 0},
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			w := &world{players: make(map[*player]struct{})}
			// Exercise 53-bit JS safe integer seat IDs on 64-bit platforms.
			w.nextID = (1 << 50) + 123
			obs := w.join(4)
			peer := w.join(4)
			now := time.Now()
			w.move(obs, pose(1, tc.obsX, tc.obsZ, tc.obsIn))
			w.move(peer, tc.frame)
			w.broadcast(now)
			<-obs.out // initial JSON snapshot

			if !w.handleBinOpt(obs, []byte(`{"bin":true}`)) {
				t.Fatal("handleBinOpt rejected valid opt-in")
			}
			w.broadcast(now.Add(tick))
			pkt := queuedPacket(t, obs.out)
			seqs := map[int]int{}
			dec := decodeBinPacket(t, pkt, seqs)
			if !dec.full || dec.online != 2 || len(dec.changed) != 1 {
				t.Fatalf("unexpected decoded packet: %+v", dec)
			}
			if dec.changed[0].id != peer.id {
				t.Fatalf("seat id mismatch: got %d want %d", dec.changed[0].id, peer.id)
			}
			if !slices.Equal(dec.changed[0].frame, tc.frame) {
				t.Fatalf("frame mismatch:\ngot:  %v\nwant: %v", dec.changed[0].frame, tc.frame)
			}
			if tc.frame[5] == hotdogMode {
				wantHD := hotdogState{driver: peer.id, x: tc.frame[1], z: tc.frame[2], y: tc.frame[3], yaw: tc.frame[4]}
				if !dec.hasHotdog || dec.hotdog != wantHD {
					t.Fatalf("hotdog mismatch: got %+v want %+v", dec.hotdog, wantHD)
				}
			}
		})
	}
}

func TestBinaryDeltaLifecycleAndKeepalive(t *testing.T) {
	w := &world{players: make(map[*player]struct{})}
	obs, peer := w.join(4), w.join(4)
	now := time.Now()
	w.move(obs, pose(1, 0, 0, 0))
	w.move(peer, pose(1, 500, 0, 0))
	w.broadcast(now)
	<-obs.out // initial JSON snapshot

	w.handleBinOpt(obs, []byte(`{"bin":true}`))
	w.broadcast(now.Add(tick))
	seqs := map[int]int{}
	dec := decodeBinPacket(t, queuedPacket(t, obs.out), seqs)
	if !dec.full || len(dec.changed) != 1 || dec.changed[0].frame[0] != 1 {
		t.Fatalf("bad initial full binary sync: %+v", dec)
	}

	// Stationary tick: zero packets sent.
	w.broadcast(now.Add(2 * tick))
	if len(obs.out) != 0 {
		t.Fatal("stationary peer produced a binary packet")
	}

	// Move peer: delta packet with seqDelta (smaller than full).
	f2 := pose(5, 600, 100, 0)
	w.move(peer, f2)
	w.broadcast(now.Add(3 * tick))
	pkt := queuedPacket(t, obs.out)
	dec = decodeBinPacket(t, pkt, seqs)
	if dec.full || len(dec.changed) != 1 || !slices.Equal(dec.changed[0].frame, f2) || dec.hasControl || dec.hasHotdog {
		t.Fatalf("bad movement delta: %+v", dec)
	}

	// 5-second idle keepalive produces a 5-byte binary frame.
	w.broadcast(now.Add(3*tick + 5*time.Second))
	ka := queuedPacket(t, obs.out)
	if len(ka) != 5 {
		t.Fatalf("expected 5-byte keepalive, got %d bytes", len(ka))
	}
	dec = decodeBinPacket(t, ka, seqs)
	if dec.online != 2 || len(dec.changed) != 0 || len(dec.gone) != 0 {
		t.Fatalf("unexpected keepalive contents: %+v", dec)
	}

	// Peer moves out of range -> gone list.
	w.move(peer, pose(6, radius+500, 0, 0))
	w.broadcast(now.Add(4*tick + 5*time.Second))
	dec = decodeBinPacket(t, queuedPacket(t, obs.out), seqs)
	if dec.full || len(dec.changed) != 0 || !slices.Equal(dec.gone, []int{peer.id}) {
		t.Fatalf("expected gone=[%d], got %+v", peer.id, dec)
	}

	// Peer returns with profile & activity -> sent immediately with absolute seq + control patch.
	w.handleProfile(peer, []byte(campusProfile))
	w.handleActivity(peer, []byte(`{"activity":257}`), now.Add(5*tick+5*time.Second))
	f7 := pose(7, 800, 0, 0)
	w.move(peer, f7)
	w.broadcast(now.Add(5*tick + 5*time.Second))
	dec = decodeBinPacket(t, queuedPacket(t, obs.out), seqs)
	if len(dec.changed) != 1 || !slices.Equal(dec.changed[0].frame, f7) {
		t.Fatalf("re-entry pose mismatch: %+v", dec)
	}
	if !dec.hasControl || dec.control.Profiles["2"].Character != "m20" || dec.control.Activities["2"] != 257 {
		t.Fatalf("re-entry missing profile/activity: %s", dec.controlRaw)
	}
}

func TestBinaryDistanceTieredCadence(t *testing.T) {
	w := &world{players: make(map[*player]struct{})}
	obs := w.join(10)
	near := w.join(10) // 20 m -> 10 Hz
	mid := w.join(10)  // 70 m -> 5 Hz
	far := w.join(10)  // 150 m -> 2 Hz
	now := time.Now()
	w.move(obs, pose(1, 0, 0, 0))
	w.move(near, pose(1, 2000, 0, 0))
	w.move(mid, pose(1, 7000, 0, 0))
	w.move(far, pose(1, 15000, 0, 0))
	w.broadcast(now)
	<-obs.out

	w.handleBinOpt(obs, []byte(`{"bin":true}`))
	w.broadcast(now.Add(tick))
	seqs := map[int]int{}
	decodeBinPacket(t, queuedPacket(t, obs.out), seqs)

	counts := map[int]int{}
	farFlags := map[int]bool{}
	for step := 2; step <= 21; step++ {
		ts := now.Add(time.Duration(step) * tick)
		w.move(near, pose(step, 2000+step, 0, 0))
		w.move(mid, pose(step, 7000+step, 0, 0))
		w.move(far, pose(step, 15000+step, 0, 0))
		w.broadcast(ts)
		dec := decodeBinPacket(t, queuedPacket(t, obs.out), seqs)
		for _, ch := range dec.changed {
			counts[ch.id]++
			farFlags[ch.id] = ch.far
		}
	}
	if counts[near.id] != 20 {
		t.Fatalf("near peer want 20 updates (10 Hz), got %d", counts[near.id])
	}
	if counts[mid.id] < 9 || counts[mid.id] > 11 {
		t.Fatalf("mid peer want ~10 updates (5 Hz), got %d", counts[mid.id])
	}
	if counts[far.id] < 4 || counts[far.id] > 5 {
		t.Fatalf("far peer want ~4 updates (2 Hz), got %d", counts[far.id])
	}
	if farFlags[near.id] || farFlags[mid.id] || !farFlags[far.id] {
		t.Fatalf("unexpected far flags: near=%v mid=%v far=%v", farFlags[near.id], farFlags[mid.id], farFlags[far.id])
	}

	// Discrete gesture (wave) on far peer flushes immediately even on an off-cadence tick.
	waveFrame := pose(22, 15022, 0, 0)
	waveFrame[9] = 1
	w.move(far, waveFrame)
	w.broadcast(now.Add(22 * tick))
	dec := decodeBinPacket(t, queuedPacket(t, obs.out), seqs)
	foundWave := false
	for _, ch := range dec.changed {
		if ch.id == far.id && ch.frame[9] == 1 {
			foundWave = true
		}
	}
	if !foundWave {
		t.Fatal("far peer wave did not flush immediately")
	}
}

func TestBinaryControlPatchesCarsAndHunt(t *testing.T) {
	w := &world{players: make(map[*player]struct{})}
	a, b := w.join(4), w.join(4)
	now := time.Now()
	w.move(a, pose(1, 0, 0, 0))
	w.move(b, pose(1, 100, 0, 0))
	w.broadcast(now)
	<-a.out
	<-b.out

	w.handleBinOpt(b, []byte(`{"bin":true}`))
	w.broadcast(now.Add(tick))
	seqs := map[int]int{}
	decodeBinPacket(t, queuedPacket(t, b.out), seqs)

	// Car claim by a triggers control patch with cars only (no hunt/profiles/activities).
	w.handleCar(a, []byte(`{"car":[1,200,0,0,0]}`), now.Add(2*tick))
	w.broadcast(now.Add(2 * tick))
	dec := decodeBinPacket(t, queuedPacket(t, b.out), seqs)
	if !dec.hasControl || !slices.Equal(dec.control.Cars["1"], []int{1, 200, 0, 0, 0}) || len(dec.control.Hunt) != 0 {
		t.Fatalf("unexpected car control patch: %s", dec.controlRaw)
	}

	// Denied car claim by b still replies with authoritative cars map.
	w.handleCar(b, []byte(`{"car":[1,200,0,4,0]}`), now.Add(3*tick))
	w.broadcast(now.Add(3 * tick))
	dec = decodeBinPacket(t, queuedPacket(t, b.out), seqs)
	if !dec.hasControl || !slices.Equal(dec.control.Cars["1"], []int{1, 200, 0, 0, 0}) || dec.control.Cars["2"] != nil {
		t.Fatalf("denied claim missing cars patch: %s", dec.controlRaw)
	}

	// Releasing car and starting Prop Hunt sends hunt patch.
	w.handleCar(a, []byte(`{"car":[]}`), now.Add(4*tick))
	w.handleHunt(a, []byte(`{"hunt":"join"}`), now.Add(4*tick))
	w.broadcast(now.Add(4 * tick))
	dec = decodeBinPacket(t, queuedPacket(t, b.out), seqs)
	if !dec.hasControl || len(dec.control.Hunt) == 0 || len(dec.control.Cars) != 0 {
		t.Fatalf("expected hunt + empty cars patch: %s", dec.controlRaw)
	}

	// Movement without control changes emits zero control JSON.
	w.move(a, pose(2, 120, 0, 0))
	w.broadcast(now.Add(5 * tick))
	dec = decodeBinPacket(t, queuedPacket(t, b.out), seqs)
	if dec.hasControl {
		t.Fatalf("unexpected control patch on pure movement: %s", dec.controlRaw)
	}
}

func TestBinaryLegacyAndVoiceCoexistence(t *testing.T) {
	w := &world{players: make(map[*player]struct{})}
	s := httptest.NewServer(w.handler(4, "https://game.example"))
	defer s.Close()

	dial := func() *websocket.Conn {
		t.Helper()
		c, _, err := websocket.DefaultDialer.Dial(
			"ws"+strings.TrimPrefix(s.URL, "http")+path,
			http.Header{"Origin": {"https://game.example"}},
		)
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { c.Close() })
		c.SetReadDeadline(time.Now().Add(3 * time.Second))
		return c
	}

	// Seat 1 = upgraded v2 binary + voice client
	// Seat 2 = speaker (senderId=2 => byte 0 of server voice frame is 0x02!)
	// Seat 3 = legacy JSON-only client
	binClient := dial()
	speaker := dial()
	legacy := dial()

	if err := binClient.WriteJSON(pose(1, 0, 0, 0)); err != nil {
		t.Fatal(err)
	}
	if err := speaker.WriteJSON(pose(1, 500, 0, 0)); err != nil {
		t.Fatal(err)
	}
	if err := legacy.WriteJSON(pose(1, 1000, 0, 0)); err != nil {
		t.Fatal(err)
	}

	// Wait until all 3 players are active.
	deadline := time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) {
		w.mu.Lock()
		n := 0
		for p := range w.players {
			if p.seq > 0 {
				n++
			}
		}
		w.mu.Unlock()
		if n == 3 {
			break
		}
		time.Sleep(time.Millisecond)
	}

	now := time.Now()
	w.broadcast(now)

	// Initial JSON snapshot advertises bin:true and voice:true to everyone.
	var speakerID int
	for i, c := range []*websocket.Conn{binClient, speaker, legacy} {
		var initSnap struct {
			Self   int
			Online int
			Voice  bool
			Bin    bool
		}
		if err := c.ReadJSON(&initSnap); err != nil {
			t.Fatalf("client %d initial snapshot failed: %v", i, err)
		}
		if !initSnap.Bin || !initSnap.Voice || initSnap.Online != 3 {
			t.Fatalf("client %d unexpected capabilities: %+v", i, initSnap)
		}
		if i == 1 {
			speakerID = initSnap.Self
		}
	}
	if speakerID != 2 {
		t.Fatalf("expected speaker seat 2 to test 0x02 byte-0 voice collision, got %d", speakerID)
	}

	// Upgraded client opts into both binary world deltas and voice; invalid bin opt must not leak to chat.
	if err := binClient.WriteMessage(websocket.TextMessage, []byte(`{"bin":123}`)); err != nil {
		t.Fatal(err)
	}
	if err := binClient.WriteMessage(websocket.TextMessage, []byte(`{"bin":true}`)); err != nil {
		t.Fatal(err)
	}
	if err := binClient.WriteMessage(websocket.TextMessage, []byte(`{"voice":true}`)); err != nil {
		t.Fatal(err)
	}
	// Wait until server registers both flags.
	deadline = time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) {
		w.mu.Lock()
		ok := false
		for p := range w.players {
			if p.id == 1 && p.binEnabled && p.voiceEnabled {
				ok = true
			}
		}
		w.mu.Unlock()
		if ok {
			break
		}
		time.Sleep(time.Millisecond)
	}

	// Move speaker and send a voice frame from seat 2 (starts with 0x02, byte 4 == 0x01).
	if err := speaker.WriteJSON(pose(2, 600, 0, 0)); err != nil {
		t.Fatal(err)
	}
	voicePkt := makeVoicePacket(9, 640, 0x42)
	if err := speaker.WriteMessage(websocket.BinaryMessage, voicePkt); err != nil {
		t.Fatal(err)
	}
	// Wait until speaker pose seq=2 is applied.
	deadline = time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) {
		w.mu.Lock()
		ok := false
		for p := range w.players {
			if p.id == 2 && p.seq == 2 {
				ok = true
			}
		}
		w.mu.Unlock()
		if ok {
			break
		}
		time.Sleep(time.Millisecond)
	}
	w.broadcast(now.Add(tick))

	// binClient receives BOTH a binary v2 world frame (byte 4 has 0x80 set) AND a binary voice frame from seat 2 (byte 4 == 1).
	gotWorld, gotVoice := false, false
	seqs := map[int]int{}
	for !(gotWorld && gotVoice) {
		kind, data, err := binClient.ReadMessage()
		if err != nil {
			t.Fatalf("binClient read failed (world=%v voice=%v): %v", gotWorld, gotVoice, err)
		}
		if kind != websocket.BinaryMessage {
			t.Fatalf("expected binary frame on binClient, got kind=%d data=%s", kind, data)
		}
		if len(data) >= 5 && data[0] == worldBinVersion && data[4]&binFlagMarker != 0 {
			dec := decodeBinPacket(t, data, seqs)
			if len(dec.changed) != 2 {
				t.Fatalf("expected 2 nearby peers in full binary sync, got %d", len(dec.changed))
			}
			gotWorld = true
		} else if len(data) == voiceServerHeader+640 && binary.LittleEndian.Uint32(data[0:4]) == 2 && data[4] == voiceVersion {
			if !bytes.Equal(data[4:], voicePkt) {
				t.Fatal("voice payload corrupted")
			}
			gotVoice = true
		} else {
			t.Fatalf("unrecognized binary frame len=%d head=%x", len(data), data[:min(8, len(data))])
		}
	}

	// Legacy client receives ONLY a text JSON snapshot (zero binary frames).
	kind, raw, err := legacy.ReadMessage()
	if err != nil || kind != websocket.TextMessage {
		t.Fatalf("legacy client expected text JSON snapshot, got kind=%d err=%v", kind, err)
	}
	var legacySnap struct {
		Self   int
		Online int
		Nearby []json.RawMessage
	}
	if json.Unmarshal(raw, &legacySnap) != nil || legacySnap.Online != 3 || len(legacySnap.Nearby) != 2 {
		t.Fatalf("unexpected legacy snapshot: %s", raw)
	}

	// Opting back out of binary cleanly restores JSON snapshots.
	if err := binClient.WriteMessage(websocket.TextMessage, []byte(`{"bin":false}`)); err != nil {
		t.Fatal(err)
	}
	deadline = time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) {
		w.mu.Lock()
		ok := false
		for p := range w.players {
			if p.id == 1 && !p.binEnabled {
				ok = true
			}
		}
		w.mu.Unlock()
		if ok {
			break
		}
		time.Sleep(time.Millisecond)
	}
	w.broadcast(now.Add(2 * tick))
	kind, raw, err = binClient.ReadMessage()
	if err != nil || kind != websocket.TextMessage || !strings.HasPrefix(string(raw), `{"self":1,`) {
		t.Fatalf("opt-out did not restore JSON snapshot: kind=%d err=%v raw=%s", kind, err, fmt.Sprintf("%.40s", raw))
	}
}

func TestBinaryScratchAndBinListNoLeaks(t *testing.T) {
	w := &world{players: make(map[*player]struct{})}
	now := time.Now()
	obs := w.join(100)
	w.move(obs, pose(1, 0, 0, 0))
	peers := make([]*player, 64)
	for i := range peers {
		p := w.join(100)
		w.move(p, pose(1, (i+1)*100, 0, 0))
		peers[i] = p
	}
	w.broadcast(now)
	<-obs.out
	for _, p := range peers {
		<-p.out
	}

	w.handleBinOpt(obs, []byte(`{"bin":true}`))
	for _, p := range peers {
		w.handleBinOpt(p, []byte(`{"bin":true}`))
	}
	w.broadcast(now.Add(tick))
	<-obs.out
	for _, p := range peers {
		<-p.out
	}
	if obs.binLen != 64 {
		t.Fatalf("expected observer binLen=64, got %d", obs.binLen)
	}
	if cap(w.scratch) < 64 {
		t.Fatalf("expected scratch cap >= 64, got %d", cap(w.scratch))
	}

	// Remove all 64 peers and broadcast with only the single observer remaining.
	for _, p := range peers {
		w.leave(p)
		if p.binLen != 0 {
			t.Fatalf("departed player %d kept binLen=%d", p.id, p.binLen)
		}
		for i := range p.binList {
			if p.binList[i].peer != nil || p.binList[i].profile != nil || p.binList[i].car != nil {
				t.Fatalf("departed player %d retained pointer in binList[%d]", p.id, i)
			}
		}
	}
	w.broadcast(now.Add(2 * tick))
	<-obs.out

	fullScratch := w.scratch[:cap(w.scratch)]
	for i, c := range fullScratch {
		if c.peer != nil {
			t.Fatalf("w.scratch[%d] retained departed *player pointer (id=%d)", i, c.peer.id)
		}
	}
	if obs.binLen != 0 {
		t.Fatalf("expected observer binLen=0 after all peers left, got %d", obs.binLen)
	}
	for i := range obs.binList {
		if obs.binList[i].peer != nil || obs.binList[i].profile != nil || obs.binList[i].car != nil {
			t.Fatalf("observer retained departed pointer in binList[%d]", i)
		}
	}
}

func TestBinaryTeamVoiceAndDeltaCoexistence(t *testing.T) {
	w := &world{players: make(map[*player]struct{})}
	s := httptest.NewServer(w.handler(8, "https://game.example"))
	defer s.Close()

	dial := func() *websocket.Conn {
		t.Helper()
		c, _, err := websocket.DefaultDialer.Dial(
			"ws"+strings.TrimPrefix(s.URL, "http")+path,
			http.Header{"Origin": {"https://game.example"}},
		)
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { c.Close() })
		c.SetReadDeadline(time.Now().Add(3 * time.Second))
		return c
	}

	a := dial()
	b := dial()
	if err := a.WriteJSON(pose(1, 0, 0, 0)); err != nil {
		t.Fatal(err)
	}
	if err := b.WriteJSON(pose(1, 500, 0, 0)); err != nil {
		t.Fatal(err)
	}
	deadline := time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) {
		w.mu.Lock()
		n := 0
		for p := range w.players {
			if p.seq > 0 {
				n++
			}
		}
		w.mu.Unlock()
		if n == 2 {
			break
		}
		time.Sleep(time.Millisecond)
	}
	now := time.Now()
	w.broadcast(now)

	var aID, bID int
	for i, c := range []*websocket.Conn{a, b} {
		var initSnap struct {
			Self  int
			Voice bool
			Team  bool
			Bin   bool
		}
		if err := c.ReadJSON(&initSnap); err != nil {
			t.Fatalf("client %d initial snapshot failed: %v", i, err)
		}
		if !initSnap.Voice || !initSnap.Team || !initSnap.Bin {
			t.Fatalf("client %d missing capabilities: %+v", i, initSnap)
		}
		if i == 0 {
			aID = initSnap.Self
		} else {
			bID = initSnap.Self
		}
	}

	// Enable both binary deltas and voice on a, then run a full team invite/accept/scope/leave cycle.
	if err := a.WriteMessage(websocket.TextMessage, []byte(`{"bin":true}`)); err != nil {
		t.Fatal(err)
	}
	if err := a.WriteMessage(websocket.TextMessage, []byte(`{"voice":true}`)); err != nil {
		t.Fatal(err)
	}
	if err := a.WriteMessage(websocket.TextMessage, []byte(fmt.Sprintf(`{"teamInvite":%d}`, bID))); err != nil {
		t.Fatal(err)
	}

	// Expect inviteResult=sent on a and invite notice on b.
	var invRes struct {
		TeamEvent string `json:"teamEvent"`
		Target    int    `json:"target"`
		Status    string `json:"status"`
	}
	if err := a.ReadJSON(&invRes); err != nil || invRes.TeamEvent != "inviteResult" || invRes.Target != bID || invRes.Status != "sent" {
		t.Fatalf("unexpected inviteResult on a: %+v err=%v", invRes, err)
	}
	var invNotice struct {
		TeamEvent string `json:"teamEvent"`
		From      int    `json:"from"`
	}
	if err := b.ReadJSON(&invNotice); err != nil || invNotice.TeamEvent != "invite" || invNotice.From != aID {
		t.Fatalf("unexpected invite notice on b: %+v err=%v", invNotice, err)
	}

	// Accept from b -> a receives accepted + team state, then toggles scope to "all".
	if err := b.WriteMessage(websocket.TextMessage, []byte(fmt.Sprintf(`{"teamRespond":{"from":%d,"accept":true}}`, aID))); err != nil {
		t.Fatal(err)
	}
	var accRes struct {
		TeamEvent string `json:"teamEvent"`
		Status    string `json:"status"`
	}
	if err := a.ReadJSON(&accRes); err != nil || accRes.TeamEvent != "inviteResult" || accRes.Status != "accepted" {
		t.Fatalf("unexpected accept result on a: %+v err=%v", accRes, err)
	}
	var teamState struct {
		TeamEvent string          `json:"teamEvent"`
		TeamID    int             `json:"teamId"`
		Scope     string          `json:"scope"`
		Members   []teamMemberMsg `json:"members"`
	}
	if err := a.ReadJSON(&teamState); err != nil || teamState.TeamEvent != "state" || teamState.TeamID == 0 || teamState.Scope != "team" || len(teamState.Members) != 2 {
		t.Fatalf("unexpected team state on a: %+v err=%v", teamState, err)
	}

	if err := a.WriteMessage(websocket.TextMessage, []byte(`{"voiceScope":"all"}`)); err != nil {
		t.Fatal(err)
	}
	if err := a.ReadJSON(&teamState); err != nil || teamState.TeamEvent != "state" || teamState.Scope != "all" {
		t.Fatalf("unexpected scope update on a: %+v err=%v", teamState, err)
	}

	// Move b and send voice while teamed up -> a receives BOTH binary v2 world delta and binary voice frame.
	if err := b.WriteJSON(pose(2, 600, 0, 0)); err != nil {
		t.Fatal(err)
	}
	voicePkt := makeVoicePacket(3, 640, 0x33)
	if err := b.WriteMessage(websocket.BinaryMessage, voicePkt); err != nil {
		t.Fatal(err)
	}
	deadline = time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) {
		w.mu.Lock()
		ok := false
		for p := range w.players {
			if p.id == bID && p.seq == 2 {
				ok = true
			}
		}
		w.mu.Unlock()
		if ok {
			break
		}
		time.Sleep(time.Millisecond)
	}
	w.broadcast(now.Add(tick))

	gotWorld, gotVoice := false, false
	seqs := map[int]int{}
	for !(gotWorld && gotVoice) {
		kind, data, err := a.ReadMessage()
		if err != nil {
			t.Fatalf("a read failed (world=%v voice=%v): %v", gotWorld, gotVoice, err)
		}
		if kind != websocket.BinaryMessage {
			t.Fatalf("unexpected text frame during binary+voice check: %s", data)
		}
		if len(data) >= 5 && data[0] == worldBinVersion && data[4]&binFlagMarker != 0 {
			dec := decodeBinPacket(t, data, seqs)
			if len(dec.changed) != 1 || dec.changed[0].id != bID || dec.changed[0].frame[1] != 600 {
				t.Fatalf("unexpected binary delta: %+v", dec)
			}
			gotWorld = true
		} else if len(data) == voiceServerHeader+640 && binary.LittleEndian.Uint32(data[0:4]) == uint32(bID) && data[4] == voiceVersion {
			gotVoice = true
		} else {
			t.Fatalf("unrecognized binary frame len=%d", len(data))
		}
	}

	// Leave team cleanly over the same binary-enabled socket.
	if err := a.WriteMessage(websocket.TextMessage, []byte(`{"teamLeave":true}`)); err != nil {
		t.Fatal(err)
	}
	if err := a.ReadJSON(&teamState); err != nil || teamState.TeamEvent != "state" || teamState.TeamID != 0 || len(teamState.Members) != 0 {
		t.Fatalf("unexpected leave state on a: %+v err=%v", teamState, err)
	}
}

func TestBinaryImmediateFlushOnStopActivityAndFastVehicle(t *testing.T) {
	frame := func(seq, x, z, yaw, mode, vx, vz int) []int {
		return []int{seq, x, z, 0, yaw, mode, vx, vz, 0, 0, 0, 0, 0}
	}

	// 1. Sudden stop on far-tier 10 m/s bike flushes immediately on every seat-ID phase.
	for extra := range 5 {
		w := &world{players: make(map[*player]struct{})}
		now := time.Now()
		obs := w.join(20)
		w.move(obs, frame(1, 0, 0, 0, 0, 0, 0))
		for range extra {
			d := w.join(20)
			w.move(d, frame(1, -200000, -100000, 0, 0, 0, 0))
		}
		bike := w.join(20)
		w.move(bike, frame(1, 0, 15000, 900, 1, 1000, 0))
		w.broadcast(now)
		<-obs.out
		w.handleBinOpt(obs, []byte(`{"bin":true}`))
		w.broadcast(now.Add(tick))
		seqs := map[int]int{}
		decodeBinPacket(t, queuedPacket(t, obs.out), seqs)

		for k := 2; k <= 12; k++ {
			w.move(bike, frame(k, (k-1)*100, 15000, 900, 1, 1000, 0))
			w.broadcast(now.Add(time.Duration(k) * tick))
			if len(obs.out) > 0 {
				decodeBinPacket(t, <-obs.out, seqs)
			}
		}
		// Stop immediately on tick 13: must flush on tick 13 regardless of cadence phase.
		w.move(bike, frame(13, 1100, 15000, 900, 1, 0, 0))
		w.broadcast(now.Add(13 * tick))
		dec := decodeBinPacket(t, queuedPacket(t, obs.out), seqs)
		if len(dec.changed) != 1 || dec.changed[0].id != bike.id || dec.changed[0].frame[6] != 0 {
			t.Fatalf("extra=%d: sudden stop did not flush immediately: %+v", extra, dec)
		}
	}

	// 2. Far-tier walker stopping and starting dance (activity 3073) flushes pose + activity on same tick.
	for extra := range 5 {
		w := &world{players: make(map[*player]struct{})}
		now := time.Now()
		obs := w.join(20)
		w.move(obs, frame(1, 0, 0, 0, 0, 0, 0))
		for range extra {
			d := w.join(20)
			w.move(d, frame(1, -200000, -100000, 0, 0, 0, 0))
		}
		walker := w.join(20)
		w.move(walker, frame(1, 0, 15000, 900, 0, 145, 0))
		w.broadcast(now)
		<-obs.out
		w.handleBinOpt(obs, []byte(`{"bin":true}`))
		w.broadcast(now.Add(tick))
		seqs := map[int]int{}
		decodeBinPacket(t, queuedPacket(t, obs.out), seqs)

		w.move(walker, frame(2, 15, 15000, 900, 0, 145, 0))
		w.broadcast(now.Add(2 * tick))
		if len(obs.out) > 0 {
			decodeBinPacket(t, <-obs.out, seqs)
		}

		// Tick 3: stop and start dance 3073.
		w.move(walker, frame(3, 30, 15000, 900, 0, 0, 0))
		w.handleActivity(walker, []byte(`{"activity":3073}`), now.Add(3*tick))
		w.broadcast(now.Add(3 * tick))
		dec := decodeBinPacket(t, queuedPacket(t, obs.out), seqs)
		if !dec.hasControl || dec.control.Activities[fmt.Sprint(walker.id)] != 3073 {
			t.Fatalf("extra=%d: missing dance activity on tick 3: %s", extra, dec.controlRaw)
		}
		if len(dec.changed) != 1 || dec.changed[0].id != walker.id || dec.changed[0].frame[6] != 0 {
			t.Fatalf("extra=%d: stopped pose did not accompany dance activity on tick 3: %+v", extra, dec)
		}
	}

	// 3. Fast vehicles (claimed car at 43 m/s, hotdog, fast moto) stay at 10 Hz (far=false) even > 100 m away.
	{
		w := &world{players: make(map[*player]struct{})}
		now := time.Now()
		obs := w.join(10)
		car := w.join(10)
		hotdog := w.join(10)
		moto := w.join(10)
		w.move(obs, frame(1, 0, 0, 0, 0, 0, 0))
		w.move(car, frame(1, -6000, 12000, 900, 0, 0, 0))
		w.handleCar(car, []byte(`{"car":[1,-6000,12000,101,0]}`), now)
		w.handleCar(car, []byte(`{"car":[1,-6000,12000,101,1]}`), now)
		w.move(hotdog, frame(1, 0, 14000, 900, hotdogMode, 900, 0))
		w.move(moto, frame(1, 0, 15000, 900, 1, 2500, 0))
		w.broadcast(now)
		<-obs.out

		w.handleBinOpt(obs, []byte(`{"bin":true}`))
		w.broadcast(now.Add(tick))
		seqs := map[int]int{}
		decodeBinPacket(t, queuedPacket(t, obs.out), seqs)

		counts := map[int]int{}
		for step := 2; step <= 11; step++ {
			w.move(car, frame(step, -6000+(step-1)*430, 12000, 900, 0, 3500, 0))
			w.move(hotdog, frame(step, (step-1)*90, 14000, 900, hotdogMode, 900, 0))
			w.move(moto, frame(step, (step-1)*250, 15000, 900, 1, 2500, 0))
			w.broadcast(now.Add(time.Duration(step) * tick))
			dec := decodeBinPacket(t, queuedPacket(t, obs.out), seqs)
			for _, ch := range dec.changed {
				counts[ch.id]++
				if ch.far {
					t.Fatalf("fast vehicle %d unexpectedly marked far=true at step %d", ch.id, step)
				}
			}
		}
		for _, p := range []*player{car, hotdog, moto} {
			if counts[p.id] != 10 {
				t.Fatalf("fast vehicle %d expected 10/10 ticks (10 Hz), got %d", p.id, counts[p.id])
			}
		}
	}
}

func TestBinaryTierHysteresis(t *testing.T) {
	frame := func(seq, x, z int) []int {
		return []int{seq, x, z, 0, 900, 1, 800, 0, 0, 0, 0, 0, 0}
	}

	// Distance hysteresis around 100 m (enter > 108 m, leave < 92 m).
	{
		w := &world{players: make(map[*player]struct{})}
		now := time.Now()
		obs := w.join(4)
		peer := w.join(4)
		w.move(obs, pose(1, 0, 0, 0))
		w.move(peer, frame(1, 9500, 0)) // 95 m -> initially mid (far=false)
		w.broadcast(now)
		<-obs.out

		w.handleBinOpt(obs, []byte(`{"bin":true}`))
		w.broadcast(now.Add(tick))
		seqs := map[int]int{}
		dec := decodeBinPacket(t, queuedPacket(t, obs.out), seqs)
		if dec.changed[0].far {
			t.Fatal("expected peer at 95 m to start with far=false")
		}

		// Move across 100 m to 105 m -> stays mid (far=false) due to 108 m enter threshold.
		seq := 2
		for step := 2; step <= 6; step++ {
			w.move(peer, frame(seq, 10500, 0))
			seq++
			w.broadcast(now.Add(time.Duration(step) * tick))
			if len(obs.out) > 0 {
				dec = decodeBinPacket(t, <-obs.out, seqs)
				for _, ch := range dec.changed {
					if ch.far {
						t.Fatalf("peer at 105 m flipped to far=true before 108 m threshold")
					}
				}
			}
		}

		// Cross 108 m to 109 m -> immediately flushes with far=true.
		w.move(peer, frame(seq, 10900, 0))
		seq++
		w.broadcast(now.Add(7 * tick))
		dec = decodeBinPacket(t, queuedPacket(t, obs.out), seqs)
		if len(dec.changed) != 1 || !dec.changed[0].far {
			t.Fatalf("peer crossing 109 m did not immediately flush far=true: %+v", dec)
		}

		// Move back inside 100 m to 95 m -> stays far=true due to 92 m exit threshold.
		for step := 8; step <= 13; step++ {
			w.move(peer, frame(seq, 9500, 0))
			seq++
			w.broadcast(now.Add(time.Duration(step) * tick))
			if len(obs.out) > 0 {
				dec = decodeBinPacket(t, <-obs.out, seqs)
				for _, ch := range dec.changed {
					if !ch.far {
						t.Fatalf("peer at 95 m left far tier before 92 m threshold")
					}
				}
			}
		}

		// Cross below 92 m to 91 m -> immediately flushes with far=false.
		w.move(peer, frame(seq, 9100, 0))
		w.broadcast(now.Add(14 * tick))
		dec = decodeBinPacket(t, queuedPacket(t, obs.out), seqs)
		if len(dec.changed) != 1 || dec.changed[0].far {
			t.Fatalf("peer crossing 91 m did not immediately flush far=false: %+v", dec)
		}
	}

	// Rank hysteresis around rank 60 (enter >= 64, leave < 56).
	if _, far := peerCadence(62, 5000*5000, false, false, true, false); far {
		t.Fatal("rank 62 should stay mid when previously !far (enter >= 64)")
	}
	if _, far := peerCadence(64, 5000*5000, false, false, true, false); !far {
		t.Fatal("rank 64 should enter far tier")
	}
	if _, far := peerCadence(58, 5000*5000, false, false, true, true); !far {
		t.Fatal("rank 58 should stay far when previously far (exit < 56)")
	}
	if _, far := peerCadence(55, 5000*5000, false, false, true, true); far {
		t.Fatal("rank 55 should leave far tier")
	}
}
