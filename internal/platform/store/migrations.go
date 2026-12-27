package store

import (
	"embed"
	"io/fs"

	"cuevest/internal/platform"
)

//go:embed sql/*.sql
var files embed.FS

func (db DB) Migrate() {
	names, e := fs.Glob(files, "sql/*.sql")
	platform.Check(e)
	for i, n := range names {
		b, e := files.ReadFile(n)
		platform.Check(e)
		if i == 0 {
			db.Run(string(b))
		}
		if db.Scalar("select count(*) from migrations where name=$1", n) == "1" {
			continue
		}
		tx, e := db.Begin()
		platform.Check(e)
		defer tx.Rollback()
		_, e = tx.Exec(string(b))
		platform.Check(e)
		_, e = tx.Exec("insert into migrations(name) values($1)", n)
		platform.Check(e)
		platform.Check(tx.Commit())
	}
}
