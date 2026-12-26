package main

import (
	"cmp"
	"database/sql"
	"embed"
	"encoding/json"
	_ "github.com/jackc/pgx/v5/stdlib"
	"io/fs"
	"log"
	"net/http"
	"os"
	"time"
	_ "time/tzdata"
)

//go:embed sql/*.sql dist/*
var files embed.FS
var db *sql.DB
var mux = http.NewServeMux()

func check(e error) {
	if e != nil {
		panic(e)
	}
}
func exec(q string, a ...any)          { _, e := db.Exec(q, a...); check(e) }
func scalar(q string, a ...any) string { var s string; check(db.QueryRow(q, a...).Scan(&s)); return s }
func list(q string, a ...any) json.RawMessage {
	return json.RawMessage(scalar("select coalesce(json_agg(t),'[]') from ("+q+") t", a...))
}
func api(path string, fn func(*http.Request) any) {
	mux.HandleFunc(path, func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if recover() != nil {
				log.Print("failed ", r.URL.Path)
				http.Error(w, "요청을 처리하지 못했습니다", 400)
			}
		}()
		w.Header().Set("Content-Type", "application/json")
		v := fn(r)
		check(json.NewEncoder(w).Encode(v))
	})
}
func guard(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if (r.Host != "localhost:5760" && r.Host != "127.0.0.1:5760") || (r.Method != "GET" && (r.Method != "POST" || r.Header.Get("Origin") != "http://"+r.Host || r.Header.Get("Content-Type") != "application/json")) {
			http.Error(w, "forbidden", 403)
			return
		}
		w.Header().Set("Content-Security-Policy", "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		limit := int64(65536)
		if r.URL.Path == "/api/illustrations" {
			limit = 7 << 20
		}
		if r.URL.Path == "/api/notes" {
			limit = 1 << 20
		}
		r.Body = http.MaxBytesReader(w, r.Body, limit)
		next.ServeHTTP(w, r)
	})
}
func migrate() {
	names, e := fs.Glob(files, "sql/*.sql")
	check(e)
	for i, n := range names {
		b, e := files.ReadFile(n)
		check(e)
		if i == 0 {
			exec(string(b))
		}
		if scalar("select count(*) from migrations where name=$1", n) == "1" {
			continue
		}
		tx, e := db.Begin()
		check(e)
		defer tx.Rollback()
		_, e = tx.Exec(string(b))
		check(e)
		_, e = tx.Exec("insert into migrations(name) values($1)", n)
		check(e)
		check(tx.Commit())
	}
}

var starters []func()

func main() {
	var e error
	db, e = sql.Open("pgx", os.Getenv("DATABASE_URL"))
	check(e)
	db.SetMaxOpenConns(12)
	migrate()
	for _, start := range starters {
		start()
	}
	startSync()
	api("GET /api/health", func(*http.Request) any { return scalar("select 'ok'") })
	static, e := fs.Sub(files, "dist")
	check(e)
	mux.Handle("GET /", http.FileServerFS(static))
	srv := http.Server{Addr: cmp.Or(os.Getenv("BIND"), "127.0.0.1") + ":5760", ReadTimeout: 10 * time.Second, WriteTimeout: 45 * time.Second, Handler: guard(mux)}
	log.Fatal(srv.ListenAndServe())
}
