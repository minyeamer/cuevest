package market

import (
	"net/http"

	"cuevest/internal/platform/httpapi"
	"cuevest/internal/platform/store"
)

func registerPeers(router *httpapi.Router, db store.DB) {
	router.JSON("GET /api/stocks", func(*http.Request) any { return db.List("select * from universe order by symbol") })
	router.JSON("GET /api/peers/{symbol}", func(r *http.Request) any {
		return db.List("select peer from peers where symbol=$1 order by peer", r.PathValue("symbol"))
	})
	router.JSON("POST /api/peers/{symbol}", func(r *http.Request) any {
		var p struct {
			Peer, Name string
			Enabled    bool
		}
		httpapi.Body(r, &p)
		s := r.PathValue("symbol")
		if !Ticker.MatchString(p.Peer) || p.Peer == s {
			panic("invalid")
		}
		if p.Enabled {
			db.Run("insert into stocks(symbol,name) values($1,$2) on conflict do nothing", p.Peer, p.Name)
		}
		db.Run("insert into overrides values($1,$2,$3) on conflict(symbol,peer) do update set enabled=excluded.enabled", s, p.Peer, p.Enabled)
		return true
	})
}
