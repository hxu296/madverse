package main

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestCampusMap(t *testing.T) {
	w := &world{players: make(map[*player]struct{})}
	seat := func(x, room int, share bool) *player {
		p := w.join(10)
		p.roster = make(chan []byte, 1)
		if share {
			p.campusMap = make(chan []byte, 1)
		}
		w.move(p, pose(1, x, -800, room))
		return p
	}
	a := seat(0, 0, true)
	b := seat(80000, 1, true)
	old := seat(-300, 2, false)
	idle := w.join(10)
	idle.campusMap = make(chan []byte, 1)
	now := time.Now()
	check := func(p *player, want string) {
		t.Helper()
		select {
		case msg := <-p.campusMap:
			if string(msg) != want {
				t.Fatalf("unexpected map %s, want %s", msg, want)
			}
		default:
			t.Fatal("missing map")
		}
	}
	w.broadcast(now)
	checkView(t, a, 3)
	check(a, `{"campusMap":[[1,0,-800],[2,80000,-800]]}`)
	if len(old.chat) != 0 || len(idle.campusMap) != 0 {
		t.Fatal("unsolicited position broadcast")
	}
	w.move(b, pose(2, 80001, -800, 1))
	w.broadcast(now.Add(499 * time.Millisecond))
	if len(a.campusMap) != 0 {
		t.Fatal("map sent too soon")
	}
	w.broadcast(now.Add(500 * time.Millisecond))
	for _, p := range []*player{a, b} {
		check(p, `{"campusMap":[[1,0,-800],[2,80001,-800]]}`)
	}
	w.broadcast(now.Add(time.Second))
	if len(a.campusMap) != 0 {
		t.Fatal("unchanged map resent")
	}
	for _, phase := range []string{"hide", "seek"} {
		w.hunt = huntRound{phase: phase, roles: map[*player]int{a: 0, b: 1}}
		now = now.Add(2 * time.Second)
		w.publishCampusMap(now)
		check(a, `{"campusMap":[[1,0,-800]]}`)
		w.hunt = huntRound{}
		w.publishCampusMap(now.Add(time.Second))
		check(a, `{"campusMap":[[1,0,-800],[2,80001,-800]]}`)
	}
	w.leave(b)
	w.broadcast(now.Add(2 * time.Second))
	check(a, `{"campusMap":[[1,0,-800]]}`)
}
func TestCampusMapHealth(t *testing.T) {
	w := new(world)
	w.broadcast(time.Now())
	for _, url := range []string{"/health", "/healthz"} {
		req := httptest.NewRequest(http.MethodGet, url, nil)
		res := httptest.NewRecorder()
		w.handler(2, "").ServeHTTP(res, req)
		if res.Header().Get("X-Madverse-Features") != "roster, teamMap, campusMap" || res.Header().Get("Access-Control-Expose-Headers") != "X-Madverse-Features" {
			t.Fatal("missing public capability announcement")
		}
	}
}
