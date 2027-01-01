package main

import (
	"bytes"
	"encoding/binary"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

func makeVoicePacket(seq uint16, payloadLen int, fill byte) []byte {
	pkt := make([]byte, voiceClientHeader+payloadLen)
	pkt[0] = voiceVersion
	binary.LittleEndian.PutUint16(pkt[1:3], seq)
	pkt[3] = voiceCodecUlaw
	for i := voiceClientHeader; i < len(pkt); i++ {
		pkt[i] = fill
	}
	return pkt
}

func TestVoiceProximityAndInteriors(t *testing.T) {
	w := &world{players: make(map[*player]struct{})}
	now := time.Now()
	place := func(x, z, y, interior int, listen bool) *player {
		p := w.join(16)
		w.move(p, poseAtHeight(1, x, z, y, interior))
		if listen {
			w.handleVoiceOpt(p, []byte(`{"voice":true}`))
		}
		return p
	}

	speaker := place(0, 0, 0, 0, true)
	near := place(3499, 0, 0, 0, true)        // 34.99 m -> audible
	atCutoff := place(3500, 0, 0, 0, true)    // 35.00 m -> silent
	far3D := place(2500, 2500, 0, 0, true)    // 35.36 m -> silent
	diag3D := place(2000, 2000, 2000, 0, true) // 34.64 m -> audible
	indoors := place(100, 0, 0, 1, true)      // different interior -> silent
	nonVoice := place(200, 0, 0, 0, false)    // did not opt in -> silent

	pkt := makeVoicePacket(7, 640, 0x5a)
	if !w.handleVoice(speaker, pkt, now) {
		t.Fatal("valid voice packet rejected")
	}

	// Speaker never receives own voice.
	if len(speaker.voice) != 0 {
		t.Fatal("speaker received own voice packet")
	}
	if len(near.voice) != 1 || len(diag3D.voice) != 1 {
		t.Fatalf("expected audible peers to receive packet: near=%d diag3D=%d", len(near.voice), len(diag3D.voice))
	}
	if len(atCutoff.voice) != 0 || len(far3D.voice) != 0 || len(indoors.voice) != 0 || len(nonVoice.voice) != 0 {
		t.Fatalf("ineligible peers received voice: cutoff=%d far3D=%d indoors=%d nonVoice=%d",
			len(atCutoff.voice), len(far3D.voice), len(indoors.voice), len(nonVoice.voice))
	}

	got := <-near.voice
	if len(got) != 4+len(pkt) {
		t.Fatalf("unexpected voice frame len %d", len(got))
	}
	if id := binary.LittleEndian.Uint32(got[0:4]); int(id) != speaker.id {
		t.Fatalf("want sender id %d, got %d", speaker.id, id)
	}
	if !bytes.Equal(got[4:], pkt) {
		t.Fatal("forwarded payload mismatch")
	}

	// Red Gym stacked floors: lower (286) vs upper (760) isolated; stair landing (523) hears both.
	lower := place(12500, 9700, 286, redGym, true)
	upper := place(12500, 9700, 760, redGym, true)
	landing := place(12550, 9700, 523, redGym, true)
	otherRoom := place(12500, 9700, 286, 2, true)

	w.handleVoice(lower, pkt, now)
	if len(upper.voice) != 0 || len(otherRoom.voice) != 0 {
		t.Fatalf("Red Gym floor or room leaked: upper=%d otherRoom=%d", len(upper.voice), len(otherRoom.voice))
	}
	if len(landing.voice) != 1 {
		t.Fatalf("stair landing missed lower floor voice: %d", len(landing.voice))
	}
	<-landing.voice

	w.handleVoice(upper, pkt, now)
	if len(lower.voice) != 0 || len(landing.voice) != 1 {
		t.Fatalf("upper floor routing wrong: lower=%d landing=%d", len(lower.voice), len(landing.voice))
	}
}

func TestVoiceValidationAndMaxSpeakers(t *testing.T) {
	w := &world{players: make(map[*player]struct{})}
	now := time.Now()
	listener := w.join(16)
	w.move(listener, pose(1, 0, 0, 0))
	w.handleVoiceOpt(listener, []byte(`{"voice":true}`))

	unjoined := w.join(16)
	if w.handleVoice(unjoined, makeVoicePacket(1, 640, 1), now) {
		t.Fatal("accepted voice before first pose")
	}

	// Invalid headers / sizes rejected cleanly.
	p0 := w.join(16)
	w.move(p0, pose(1, 100, 0, 0))
	for _, bad := range [][]byte{
		{},
		makeVoicePacket(1, 159, 1), // too short
		makeVoicePacket(1, 961, 1), // too large
		func() []byte { b := makeVoicePacket(1, 640, 1); b[0] = 2; return b }(),
		func() []byte { b := makeVoicePacket(1, 640, 1); b[3] = 9; return b }(),
	} {
		if w.handleVoice(p0, bad, now) {
			t.Fatalf("accepted invalid voice packet len=%d", len(bad))
		}
	}
	if len(listener.voice) != 0 {
		t.Fatal("invalid packet reached listener")
	}

	// 8 speakers: 6 closest fill slots, 7th & 8th farther speakers are dropped,
	// and a newly-arriving even closer speaker evicts the farthest active one.
	var speakers []*player
	for i := range 8 {
		s := w.join(16)
		// Distances: 5 m, 8 m, 11 m, 14 m, 17 m, 20 m, 23 m, 26 m
		w.move(s, pose(1, (5+i*3)*100, 0, 0))
		speakers = append(speakers, s)
	}
	pkt := makeVoicePacket(1, 320, 0x33)
	for _, s := range speakers {
		w.handleVoice(s, pkt, now)
	}
	if len(listener.voice) != voiceMaxSpeakers {
		t.Fatalf("want %d active speakers delivered, got %d", voiceMaxSpeakers, len(listener.voice))
	}
	for range voiceMaxSpeakers {
		<-listener.voice
	}

	// A 2 m speaker beats the 20 m speaker and is immediately admitted.
	closest := w.join(16)
	w.move(closest, pose(1, 200, 0, 0))
	w.handleVoice(closest, pkt, now)
	if len(listener.voice) != 1 {
		t.Fatal("closer speaker failed to preempt farthest active speaker")
	}
	got := <-listener.voice
	if int(binary.LittleEndian.Uint32(got[0:4])) != closest.id {
		t.Fatal("wrong speaker preempted")
	}

	// Slow reader overflow drops oldest packets without blocking.
	for i := range voiceQueueCap + 10 {
		w.handleVoice(closest, makeVoicePacket(uint16(i+1), 160, byte(i)), now)
	}
	if len(listener.voice) != voiceQueueCap {
		t.Fatalf("expected full bounded voice queue %d, got %d", voiceQueueCap, len(listener.voice))
	}
	first := <-listener.voice
	seq := binary.LittleEndian.Uint16(first[5:7])
	if seq != 11 {
		t.Fatalf("expected oldest 10 dropped (seq 11 next), got seq %d", seq)
	}
}

func TestVoiceSocketAndLegacyCompatibility(t *testing.T) {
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

	speaker := dial()
	listener := dial()
	legacy := dial()

	if err := speaker.WriteJSON(pose(1, 0, 0, 0)); err != nil {
		t.Fatal(err)
	}
	if err := listener.WriteJSON(pose(1, 1000, 0, 0)); err != nil {
		t.Fatal(err)
	}
	if err := legacy.WriteJSON(pose(1, 500, 0, 0)); err != nil {
		t.Fatal(err)
	}

	// Wait until all 3 players are admitted.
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

	w.broadcast(time.Now())

	// Initial snapshot advertises voice: true; legacy clients ignore unknown fields.
	var speakerID int
	for i, c := range []*websocket.Conn{speaker, listener, legacy} {
		var snap struct {
			Self   int
			Online int
			Voice  bool
		}
		if err := c.ReadJSON(&snap); err != nil {
			t.Fatalf("client %d snapshot read failed: %v", i, err)
		}
		if !snap.Voice || snap.Online != 3 {
			t.Fatalf("client %d unexpected initial snapshot: %+v", i, snap)
		}
		if i == 0 {
			speakerID = snap.Self
		}
	}

	// Only listener opts into voice; legacy stays non-voice.
	if err := listener.WriteMessage(websocket.TextMessage, []byte(`{"voice":true}`)); err != nil {
		t.Fatal(err)
	}
	waitVoiceOpt := func(want bool) {
		t.Helper()
		until := time.Now().Add(2 * time.Second)
		for time.Now().Before(until) {
			w.mu.Lock()
			ok := false
			for p := range w.players {
				if p.id != speakerID && p.x == 1000 {
					ok = p.voiceEnabled == want
				}
			}
			w.mu.Unlock()
			if ok {
				return
			}
			time.Sleep(time.Millisecond)
		}
		t.Fatalf("timed out waiting for voiceEnabled=%v", want)
	}
	waitVoiceOpt(true)

	// Send a burst exceeding voiceRatePerSec (30/s): extras silently dropped without disconnect,
	// followed by a chat sentinel to verify the speaker socket is still alive.
	for i := range 36 {
		if err := speaker.WriteMessage(websocket.BinaryMessage, makeVoicePacket(uint16(i+1), 640, byte(i))); err != nil {
			t.Fatal(err)
		}
	}
	if err := speaker.WriteMessage(websocket.TextMessage, []byte(`{"chat":"still alive"}`)); err != nil {
		t.Fatal(err)
	}

	// Listener receives binary voice frames (capped by queue/rate) plus the chat sentinel.
	received := 0
	for {
		kind, data, err := listener.ReadMessage()
		if err != nil {
			t.Fatalf("listener read failed after %d voice frames: %v", received, err)
		}
		if kind == websocket.TextMessage {
			if !strings.Contains(string(data), "still alive") {
				t.Fatalf("unexpected text frame on listener: %s", data)
			}
			break
		}
		if kind != websocket.BinaryMessage {
			t.Fatalf("expected binary voice frame, got kind %d", kind)
		}
		if len(data) != voiceServerHeader+640 || int(binary.LittleEndian.Uint32(data[0:4])) != speakerID {
			t.Fatalf("unexpected voice frame header len=%d sender=%d", len(data), binary.LittleEndian.Uint32(data[0:4]))
		}
		received++
	}
	if received == 0 || received > voiceRatePerSec {
		t.Fatalf("unexpected forwarded voice count: %d", received)
	}

	// Legacy non-voice client must receive ONLY the text chat and ZERO binary frames.
	kind, raw, err := legacy.ReadMessage()
	if err != nil {
		t.Fatalf("legacy client read failed: %v", err)
	}
	if kind != websocket.TextMessage {
		t.Fatalf("legacy non-voice client received non-text frame kind=%d", kind)
	}
	var chatMsg struct {
		From int
		Chat string
	}
	if json.Unmarshal(raw, &chatMsg) != nil || chatMsg.Chat != "still alive" {
		t.Fatalf("legacy client got unexpected message: %s", raw)
	}

	// Opting out disables voice reception cleanly.
	if err := listener.WriteMessage(websocket.TextMessage, []byte(`{"voice":false}`)); err != nil {
		t.Fatal(err)
	}
	waitVoiceOpt(false)
}

func TestVehicleRadioRange(t *testing.T) {
	for _, hot := range []bool{true, false} {
		w := &world{players: make(map[*player]struct{})}
		s := w.join(12)
		row := pose(1, 3490, 0, 0)
		if hot {
			row[5] = hotdogMode
		}
		w.move(s, row)
		rad := 500
		if hot {
			rad = 5000
		}
		var ps []*player
		for i, dist := range []int{rad - 1, rad, rad + 10, 123, 387, 230} {
			p := w.join(12)
			f := pose(1, 3490+dist, 0, 0)
			if i == 3 {
				f[8] = 1
			}
			if i == 4 {
				f[3] = rad
			}
			w.move(p, f)
			if i != 5 {
				w.handleVoiceOpt(p, []byte(`{"voice":true}`))
			}
			ps = append(ps, p)
		}
		w.broadcast(time.Now())
		select {
		case snapshot := <-s.out:
			if !bytes.Contains(snapshot, []byte(`"radio":true`)) {
				t.Fatal("initial snapshot did not advertise radio")
			}
		default:
			t.Fatal("missing initial snapshot")
		}
		pkt := makeVoicePacket(4, 320, 255)
		pkt[3] = voiceCodecRadio
		if !w.handleVoice(s, pkt, time.Now()) {
			t.Fatal("not handled")
		}
		for i, p := range ps {
			if (len(p.voice) == 1) != (i == 0) {
				t.Errorf("hot=%v i=%d deliveries=%d", hot, i, len(p.voice))
			}
			if i == 0 && len(p.voice) > 0 && (<-p.voice)[7] != voiceCodecRadio {
				t.Error("wrong codec")
			}
		}
	}
}
