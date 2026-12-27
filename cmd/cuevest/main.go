package main

import (
	"cmp"
	"log"
	"net/http"
	"os"
	"time"

	"cuevest/internal/app"
	"cuevest/internal/platform/store"
)

func main() {
	db := store.Open(os.Getenv("DATABASE_URL"))
	handler, jobs := app.New(db)
	jobs.Start()
	srv := http.Server{Addr: cmp.Or(os.Getenv("BIND"), "127.0.0.1") + ":5760", ReadTimeout: 10 * time.Second, WriteTimeout: 45 * time.Second, Handler: handler}
	log.Fatal(srv.ListenAndServe())
}
