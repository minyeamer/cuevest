package app

import (
	"net/http"

	"cuevest/internal/collection"
	"cuevest/internal/events"
	"cuevest/internal/market"
	"cuevest/internal/platform/httpapi"
	"cuevest/internal/platform/store"
	"cuevest/internal/portfolio"
	"cuevest/internal/research"
	"cuevest/web"
)

// New wires one server. Workers are started separately so integration tests use
// the same routes and database initialization without contacting providers.
func New(db store.DB) (http.Handler, *collection.Service) {
	db.Migrate()
	market.Seed(db)
	router := httpapi.New()
	market.Register(router, db)
	events.Register(router, db)
	research.Register(router, db)
	portfolio.Register(router, db)
	jobs := collection.New(db)
	jobs.Register(router)
	router.JSON("GET /api/health", func(*http.Request) any { return db.Scalar("select 'ok'") })
	router.Handle("GET /", web.Handler())
	return httpapi.Guard(router), jobs
}
