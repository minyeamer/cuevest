package main

import (
	"bytes"
	"encoding/json"
	"image"
	_ "image/gif"
	_ "image/jpeg"
	_ "image/png"
	"net/http"
	"strings"
)

func init() {
	api("GET /api/notes", func(r *http.Request) any {
		return list(`select id,symbol,title,updated,published,revision from notes where ($1='' or symbol=$1) order by updated desc`, r.URL.Query().Get("s"))
	})
	api("GET /api/notes/{id}", func(r *http.Request) any {
		return json.RawMessage(scalar(`select row_to_json(n) from notes n where id=$1`, r.PathValue("id")))
	})
	api("POST /api/notes", func(r *http.Request) any {
		var n struct {
			ID, Revision           int64
			Symbol, Title, Content string
			Publish                bool
		}
		body(r, &n)
		n.Title = strings.TrimSpace(n.Title)
		if n.Title == "" || !ticker.MatchString(n.Symbol) || n.Publish && strings.TrimSpace(n.Content) == "" {
			panic("invalid note")
		}
		if n.ID == 0 {
			return scalar(`insert into notes(symbol,title,content,published) values($1,$2,$3,case when $4 then now() end) returning id`, n.Symbol, n.Title, n.Content, n.Publish)
		}
		return scalar(`update notes set title=$1,content=$2,updated=now(),revision=revision+1,published=case when $3 then coalesce(published,now()) end where id=$4 and revision=$5 and symbol=$6 returning id`, n.Title, n.Content, n.Publish, n.ID, n.Revision, n.Symbol)
	})
	api("POST /api/illustrations", func(r *http.Request) any {
		var upload struct{ Data []byte }
		body(r, &upload)
		cfg, kind, e := image.DecodeConfig(bytes.NewReader(upload.Data))
		check(e)
		if len(upload.Data) > 5<<20 || int64(cfg.Width)*int64(cfg.Height) > 24000000 {
			panic("large image")
		}
		id := scalar("select gen_random_uuid()")
		exec("insert into illustrations values($1,$2,$3)", id, "image/"+kind, upload.Data)
		return "/api/illustrations/" + id
	})
	mux.HandleFunc("GET /api/illustrations/{id}", func(w http.ResponseWriter, r *http.Request) {
		var mime string
		var data []byte
		if db.QueryRow("select mime,data from illustrations where id=$1", r.PathValue("id")).Scan(&mime, &data) != nil {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", mime)
		w.Header().Set("Cache-Control", "private, no-store")
		w.Write(data)
	})
}
