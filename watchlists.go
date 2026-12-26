package main

import (
	"encoding/json"
	"net/http"
	"strings"
)

func init() {
	api("GET /api/watchlists", func(*http.Request) any {
		return list(`select id,name,revision,array(select symbol from watched where list_id=w.id order by symbol) symbols from watchlists w order by name`)
	})
	api("POST /api/watchlists", func(r *http.Request) any {
		var v struct {
			ID, Revision int64
			Name         string
			Symbols      []string
			Remove       bool
		}
		body(r, &v)
		tx, err := db.Begin()
		check(err)
		defer tx.Rollback()
		v.Name = strings.TrimSpace(v.Name)
		switch {
		case v.Remove:
			check(tx.QueryRow("delete from watchlists where id=$1 and revision=$2 returning id", v.ID, v.Revision).Scan(&v.ID))
		case v.ID == 0:
			check(tx.QueryRow("insert into watchlists(name) values($1) returning id", v.Name).Scan(&v.ID))
		default:
			check(tx.QueryRow("update watchlists set name=$1,revision=revision+1 where id=$2 and revision=$3 returning id", v.Name, v.ID, v.Revision).Scan(&v.ID))
			_, err = tx.Exec("delete from watched where list_id=$1", v.ID)
			check(err)
		}
		if !v.Remove && len(v.Symbols) > 0 {
			data, err := json.Marshal(v.Symbols)
			check(err)
			_, err = tx.Exec("insert into watched select distinct $1::bigint,jsonb_array_elements_text($2)", v.ID, string(data))
			check(err)
		}
		check(tx.Commit())
		return v.ID
	})
}
