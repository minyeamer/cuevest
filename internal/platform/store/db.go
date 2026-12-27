package store

import (
	"database/sql"
	"encoding/json"

	_ "github.com/jackc/pgx/v5/stdlib"

	"cuevest/internal/platform"
)

type DB struct{ *sql.DB }

func Open(dsn string) DB {
	conn, err := sql.Open("pgx", dsn)
	platform.Check(err)
	conn.SetMaxOpenConns(12)
	return DB{conn}
}

func (db DB) Run(q string, a ...any) { _, e := db.Exec(q, a...); platform.Check(e) }
func (db DB) Scalar(q string, a ...any) string {
	var s string
	platform.Check(db.QueryRow(q, a...).Scan(&s))
	return s
}

func (db DB) List(q string, a ...any) json.RawMessage {
	return json.RawMessage(db.Scalar("select coalesce(json_agg(t),'[]') from ("+q+") t", a...))
}
