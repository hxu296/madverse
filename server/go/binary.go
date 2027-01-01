package main

import (
	"encoding/binary"
	"encoding/json"
	"strconv"
	"time"
)

const (
	// Binary world delta frames start with version byte 2 and always set bit 7
	// (binFlagMarker) in byte 4. Server voice frames place voiceVersion (1) in
	// byte 4, so the two binary frame types are disjoint for every seat ID and
	// packet length.
	worldBinVersion = 2

	binFlagFull     = 1 << 0 // replace entire nearby peer set; seqs are absolute
	binFlagHotdog   = 1 << 1 // hotdog state follows header
	binFlagHasPeers = 1 << 2 // baseX, baseZ, changedCount + peer records follow
	binFlagHasGone  = 1 << 3 // goneCount + gone seat IDs follow (delta frames only)
	binFlagControl  = 1 << 4 // uvarint len + UTF-8 JSON control patch follows
	binFlagMarker   = 1 << 7 // always set in byte 4

	// Distance-tiered cadence thresholds (cm²).
	nearDistSq     = 4000 * 4000   // <= 40 m: 10 Hz (every tick)
	midDistSq      = 10000 * 10000 // <= 100 m: initial mid/far split
	farEnterDistSq = 10800 * 10800 // > 108 m enters far (2 Hz) tier
	farExitDistSq  = 9200 * 9200   // < 92 m leaves far (2 Hz) tier
	nearRankCap    = 20            // in dense crowds, closest 20 stay 10 Hz
	midRankCap     = 60            // initial mid/far rank split
	farEnterRank   = 64            // rank >= 64 enters far (2 Hz) tier
	farExitRank    = 56            // rank < 56 leaves far (2 Hz) tier

	fastSpeedThreshold = 1200      // cm/s (> 12 m/s): keep fast vehicles at 10 Hz
	velJumpThresholdSq = 120 * 120 // (cm/s)²: flush immediately on > 1.2 m/s delta
)

// Parsed movement frame fields cached on each player so binary snapshots encode
// directly without re-parsing JSON.
type poseData struct {
	yaw      uint16
	vx, vz   int16
	mode     uint8
	greeting uint8
	paused   uint8
	actTag   uint8
	extra    [5]int16
}

func packPose(frame []int) poseData {
	d := poseData{
		yaw:      uint16(frame[4]),
		vx:       int16(frame[6]),
		vz:       int16(frame[7]),
		mode:     uint8(frame[5]),
		greeting: uint8(frame[9]),
		paused:   uint8(frame[10]),
		actTag:   uint8(frame[12]),
	}
	if d.actTag != 0 {
		for i := range 5 {
			d.extra[i] = int16(frame[13+i])
		}
	}
	return d
}

// Discrete pose attributes that flush immediately regardless of cadence tier.
func (p *player) discreteMeta() uint32 {
	return uint32(p.pose.mode) |
		uint32(p.pose.paused)<<3 |
		uint32(p.interior)<<4 |
		uint32(p.pose.actTag)<<9 |
		uint32(p.pose.greeting)<<11
}

// encodeRow formats [id, frame] identically to json.Marshal([2]any{id, frame})
// without reflection overhead.
func encodeRow(id int, frame []int) []byte {
	b := make([]byte, 0, 96)
	b = append(b, '[')
	b = strconv.AppendInt(b, int64(id), 10)
	b = append(b, ',', '[')
	for i, v := range frame {
		if i > 0 {
			b = append(b, ',')
		}
		b = strconv.AppendInt(b, int64(v), 10)
	}
	return append(b, ']', ']')
}

// Per-recipient state tracked for each peer currently visible to a binary-delta client.
type binPeerState struct {
	peer     *player
	id       int
	seq      int
	lastTick uint64
	seenMark uint64
	meta     uint32
	vx, vz   int16
	yaw      uint16
	far      bool
	profile  *profile
	activity uint16
	car      *carClaim
}

// Consume {"bin":true|false} opt-in messages separately from chat.
// Older clients never send this message and continue receiving JSON snapshots.
func (w *world) handleBinOpt(p *player, data []byte) bool {
	var msg map[string]json.RawMessage
	if json.Unmarshal(data, &msg) != nil || msg["bin"] == nil {
		return false
	}
	var enabled *bool
	if len(msg) != 1 || json.Unmarshal(msg["bin"], &enabled) != nil || enabled == nil {
		return true
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	if _, active := w.players[p]; !active || p.seq == 0 || p.last.online == 0 {
		return true
	}
	if p.binEnabled == *enabled {
		return true
	}
	p.binEnabled = *enabled
	if *enabled {
		p.binNeedFull = true
		clear(p.binList[:p.binLen])
		p.binLen = 0
		p.binOnline = p.last.online
		p.binHotdog = p.last.hotdog
		p.binHunt = p.last.hunt
		p.binCar = p.last.car
	} else {
		clear(p.binList[:p.binLen])
		p.binLen = 0
		p.binNeedFull = false
		// Reset legacy view while keeping online != 0 so initial capabilities
		// are not re-advertised; next JSON tick sends a clean full snapshot.
		p.last = view{online: max(1, p.binOnline)}
		p.sent = time.Time{}
	}
	return true
}

func abs16(v int16) int {
	if v < 0 {
		return -int(v)
	}
	return int(v)
}

func yawDiff(a, b uint16) int {
	d := int(a) - int(b)
	if d < 0 {
		d = -d
	}
	if d > 1800 {
		d = 3600 - d
	}
	return d
}

// Fast vehicles (claimed cars, Hot Dog Mobile, motorcycles and > 12 m/s riders)
// stay out of the 2 Hz tier so high-speed motion never outruns client interpolation.
func isFastVehicle(q *player) bool {
	if q.car != nil || q.pose.mode == hotdogMode {
		return true
	}
	return abs16(q.pose.vx)+abs16(q.pose.vz) > fastSpeedThreshold
}

func peerCadence(rank int, distSq int64, sameHunt, fastVehicle, known, wasFar bool) (period uint64, far bool) {
	if sameHunt || fastVehicle {
		return 1, false
	}
	if distSq <= nearDistSq && rank < nearRankCap {
		return 1, false
	}
	if !known {
		far = distSq > midDistSq || rank >= midRankCap
	} else if wasFar {
		far = !(distSq < farExitDistSq && rank < farExitRank)
	} else {
		far = distSq > farEnterDistSq || rank >= farEnterRank
	}
	if far {
		return 5, true
	}
	return 2, false
}

// Bypass cadence throttling on stops, starts, sharp speed changes, or sharp turns
// while moving so remote clients do not extrapolate past a sudden stop.
func velocityChanged(q *player, st *binPeerState) bool {
	wasMoving := abs16(st.vx)+abs16(st.vz) > 5
	movingNow := abs16(q.pose.vx)+abs16(q.pose.vz) > 5
	if wasMoving != movingNow {
		return true
	}
	dvx := int(q.pose.vx) - int(st.vx)
	dvz := int(q.pose.vz) - int(st.vz)
	if dvx*dvx+dvz*dvz > velJumpThresholdSq {
		return true
	}
	if movingNow {
		speed := abs16(q.pose.vx) + abs16(q.pose.vz)
		dy := yawDiff(q.pose.yaw, st.yaw)
		if (speed >= 500 && dy > 200) || dy > 450 {
			return true
		}
	}
	return false
}

type pendingPeer struct {
	peer    *player
	slot    int16 // index in p.binList, or -1 if new / full
	prevSeq int   // 0 if new or full frame (encode absolute seq)
	far     bool
}

func (p *player) publishBin(w *world, now time.Time, online int, nearby []candidate, hd hotdogState, hunt *huntPacket) {
	if len(p.out) != 0 {
		return
	}
	full := p.binNeedFull
	tickNum := w.tickSeq
	playing := w.hunt.includes(p)

	w.visitSeq++
	mark := w.visitSeq

	var goneBuf [nearbyLimit]int
	gone := goneBuf[:0]
	carsChanged := p.car != p.binCar || p.sent.IsZero()

	if !full {
		// Stamp every currently-tracked peer with its direct slot index in p.binList.
		for i := range p.binLen {
			q := p.binList[i].peer
			q.binMark = mark
			q.binIdx = int16(i)
		}
	}

	var changedBuf [nearbyLimit]pendingPeer
	changed := changedBuf[:0]
	var profBuf, actBuf [nearbyLimit]*player
	profUpdates := profBuf[:0]
	actUpdates := actBuf[:0]

	if full {
		// One-time transition from JSON snapshot: compare metadata against p.last.
		for rank, c := range nearby {
			q := c.peer
			prev := p.last.stampAt(rank, q.id)
			if q.profile != prev.profile {
				profUpdates = append(profUpdates, q)
			}
			if q.activity != prev.activity {
				actUpdates = append(actUpdates, q)
			}
			if q.car != prev.car {
				carsChanged = true
			}
			dx, dz := int64(p.x-q.x), int64(p.z-q.z)
			_, far := peerCadence(rank, dx*dx+dz*dz, playing && w.hunt.includes(q), isFastVehicle(q), false, false)
			changed = append(changed, pendingPeer{peer: q, slot: -1, far: far})
		}
		if !carsChanged {
			// Check if any car owner from p.last left nearby before this full sync.
			for i := range p.last.nearby {
				s := p.last.nearby[i]
				if s.id == 0 {
					break
				}
				if s.car != nil {
					found := false
					for _, c := range nearby {
						if c.peer.id == s.id {
							found = true
							break
						}
					}
					if !found {
						carsChanged = true
						break
					}
				}
			}
		}
	} else {
		for rank, c := range nearby {
			q := c.peer
			if q.binMark == mark {
				slot := q.binIdx
				st := &p.binList[slot]
				st.seenMark = mark
				actChanged := q.activity != st.activity
				if q.profile != st.profile {
					profUpdates = append(profUpdates, q)
				}
				if actChanged {
					actUpdates = append(actUpdates, q)
				}
				if q.car != st.car {
					carsChanged = true
				}
				if q.seq > st.seq {
					dx, dz := int64(p.x-q.x), int64(p.z-q.z)
					period, far := peerCadence(rank, dx*dx+dz*dz, playing && w.hunt.includes(q), isFastVehicle(q), true, st.far)
					if period == 1 || far != st.far || actChanged || q.discreteMeta() != st.meta || velocityChanged(q, st) ||
						(tickNum+uint64(q.id))%period == 0 || tickNum-st.lastTick >= period {
						changed = append(changed, pendingPeer{peer: q, slot: slot, prevSeq: st.seq, far: far})
					}
				}
			} else {
				// Newly entering peer: send immediately with absolute seq.
				if q.profile != nil {
					profUpdates = append(profUpdates, q)
				}
				if q.activity != 0 {
					actUpdates = append(actUpdates, q)
				}
				if q.car != nil {
					carsChanged = true
				}
				dx, dz := int64(p.x-q.x), int64(p.z-q.z)
				_, far := peerCadence(rank, dx*dx+dz*dz, playing && w.hunt.includes(q), isFastVehicle(q), false, false)
				changed = append(changed, pendingPeer{peer: q, slot: -1, far: far})
			}
		}
		for i := range p.binLen {
			st := &p.binList[i]
			if st.seenMark != mark {
				gone = append(gone, st.id)
				if st.car != nil {
					carsChanged = true
				}
			}
		}
	}

	huntChanged := hunt != p.binHunt
	hotdogChanged := full || hd != p.binHotdog
	onlineChanged := online != p.binOnline
	hasControl := huntChanged || carsChanged || len(profUpdates) > 0 || len(actUpdates) > 0
	keepalive := now.Sub(p.sent) >= 5*time.Second

	if !full && len(changed) == 0 && len(gone) == 0 && !hotdogChanged && !onlineChanged && !hasControl && !keepalive {
		return
	}

	var flags byte = binFlagMarker
	if full {
		flags |= binFlagFull
	}
	if hotdogChanged {
		flags |= binFlagHotdog
	}
	if len(changed) > 0 {
		flags |= binFlagHasPeers
	}
	if len(gone) > 0 {
		flags |= binFlagHasGone
	}
	if hasControl {
		flags |= binFlagControl
	}

	b := w.pktBuf[:0]
	// 5-byte fixed header: ver(u8), reserved(u8=0), online(u16 LE), flags(u8)
	online16 := uint16(min(online, 65535))
	b = append(b, worldBinVersion, 0, byte(online16), byte(online16>>8), flags)

	if hotdogChanged {
		b = binary.AppendUvarint(b, uint64(hd.driver))
		b = binary.LittleEndian.AppendUint32(b, uint32(int32(hd.x)))
		b = binary.LittleEndian.AppendUint32(b, uint32(int32(hd.z)))
		b = binary.LittleEndian.AppendUint16(b, uint16(int16(hd.y)))
		b = binary.LittleEndian.AppendUint16(b, uint16(hd.yaw))
	}

	if len(gone) > 0 {
		b = binary.LittleEndian.AppendUint16(b, uint16(len(gone)))
		for _, id := range gone {
			b = binary.AppendUvarint(b, uint64(id))
		}
	}

	if len(changed) > 0 {
		b = binary.LittleEndian.AppendUint32(b, uint32(int32(p.x)))
		b = binary.LittleEndian.AppendUint32(b, uint32(int32(p.z)))
		b = binary.LittleEndian.AppendUint16(b, uint16(len(changed)))
		for _, item := range changed {
			q := item.peer
			b = binary.AppendUvarint(b, uint64(q.id))
			if item.prevSeq > 0 {
				b = binary.AppendUvarint(b, uint64(q.seq-item.prevSeq))
			} else {
				b = binary.AppendUvarint(b, uint64(q.seq))
			}
			dx := int16(q.x - p.x)
			dz := int16(q.z - p.z)
			ymp := q.pose.yaw | uint16(q.pose.mode)<<12 | uint16(q.pose.paused)<<15
			iaf := uint8(q.interior) | q.pose.actTag<<5
			if item.far {
				iaf |= 0x80
			}
			b = binary.LittleEndian.AppendUint16(b, uint16(dx))
			b = binary.LittleEndian.AppendUint16(b, uint16(dz))
			b = binary.LittleEndian.AppendUint16(b, uint16(int16(q.y)))
			b = binary.LittleEndian.AppendUint16(b, ymp)
			b = binary.LittleEndian.AppendUint16(b, uint16(q.pose.vx))
			b = binary.LittleEndian.AppendUint16(b, uint16(q.pose.vz))
			b = append(b, iaf, q.pose.greeting)
			if q.pose.actTag != 0 {
				for i := range 5 {
					b = binary.LittleEndian.AppendUint16(b, uint16(q.pose.extra[i]))
				}
			}
		}
	}

	if hasControl {
		ctrl := w.ctrlBuf[:0]
		ctrl = append(ctrl, '{')
		needComma := false
		if huntChanged {
			ctrl = append(ctrl, `"hunt":`...)
			ctrl = append(ctrl, hunt.data...)
			needComma = true
		}
		if carsChanged {
			if needComma {
				ctrl = append(ctrl, ',')
			}
			ctrl = append(ctrl, `"cars":{`...)
			if p.car != nil {
				ctrl = append(ctrl, p.car.entry...)
			}
			for _, c := range nearby {
				if car := c.peer.car; car != nil {
					if ctrl[len(ctrl)-1] != '{' {
						ctrl = append(ctrl, ',')
					}
					ctrl = append(ctrl, car.entry...)
				}
			}
			ctrl = append(ctrl, '}')
			needComma = true
		}
		if len(profUpdates) > 0 {
			if needComma {
				ctrl = append(ctrl, ',')
			}
			ctrl = append(ctrl, `"profiles":{`...)
			for i, q := range profUpdates {
				if i > 0 {
					ctrl = append(ctrl, ',')
				}
				ctrl = append(ctrl, '"')
				ctrl = strconv.AppendInt(ctrl, int64(q.id), 10)
				ctrl = append(ctrl, `":`...)
				ctrl = append(ctrl, q.profile.payload()...)
			}
			ctrl = append(ctrl, '}')
			needComma = true
		}
		if len(actUpdates) > 0 {
			if needComma {
				ctrl = append(ctrl, ',')
			}
			ctrl = append(ctrl, `"activities":{`...)
			for i, q := range actUpdates {
				if i > 0 {
					ctrl = append(ctrl, ',')
				}
				ctrl = append(ctrl, '"')
				ctrl = strconv.AppendInt(ctrl, int64(q.id), 10)
				ctrl = append(ctrl, `":`...)
				ctrl = strconv.AppendUint(ctrl, uint64(q.activity), 10)
			}
			ctrl = append(ctrl, '}')
		}
		ctrl = append(ctrl, '}')
		w.ctrlBuf = ctrl
		b = binary.AppendUvarint(b, uint64(len(ctrl)))
		b = append(b, ctrl...)
	}

	w.pktBuf = b
	pkt := make([]byte, len(b))
	copy(pkt, b)

	select {
	case p.out <- pkt:
		p.sent = now
		p.binNeedFull = false
		p.binOnline = online
		p.binHotdog = hd
		p.binHunt = hunt
		p.binCar = p.car
		if full {
			clear(p.binList[:p.binLen])
			for i, item := range changed {
				q := item.peer
				p.binList[i] = binPeerState{
					peer:     q,
					id:       q.id,
					seq:      q.seq,
					lastTick: tickNum,
					meta:     q.discreteMeta(),
					vx:       q.pose.vx,
					vz:       q.pose.vz,
					yaw:      q.pose.yaw,
					far:      item.far,
					profile:  q.profile,
					activity: q.activity,
					car:      q.car,
				}
			}
			p.binLen = len(changed)
		} else {
			// Update existing peers in place before compacting out gone entries.
			for _, item := range changed {
				if item.slot >= 0 {
					q := item.peer
					st := &p.binList[item.slot]
					st.seq = q.seq
					st.lastTick = tickNum
					st.meta = q.discreteMeta()
					st.vx = q.pose.vx
					st.vz = q.pose.vz
					st.yaw = q.pose.yaw
					st.far = item.far
				}
			}
			if len(profUpdates) > 0 || len(actUpdates) > 0 || carsChanged {
				for _, c := range nearby {
					q := c.peer
					if q.binMark == mark {
						st := &p.binList[q.binIdx]
						st.profile = q.profile
						st.activity = q.activity
						st.car = q.car
					}
				}
			}
			if len(gone) > 0 {
				wIdx := 0
				for i := range p.binLen {
					if p.binList[i].seenMark == mark {
						if wIdx != i {
							p.binList[wIdx] = p.binList[i]
						}
						wIdx++
					}
				}
				clear(p.binList[wIdx:p.binLen])
				p.binLen = wIdx
			}
			for _, item := range changed {
				if item.slot < 0 {
					q := item.peer
					p.binList[p.binLen] = binPeerState{
						peer:     q,
						id:       q.id,
						seq:      q.seq,
						lastTick: tickNum,
						meta:     q.discreteMeta(),
						vx:       q.pose.vx,
						vz:       q.pose.vz,
						yaw:      q.pose.yaw,
						far:      item.far,
						profile:  q.profile,
						activity: q.activity,
						car:      q.car,
					}
					p.binLen++
				}
			}
		}
	default:
	}
}
