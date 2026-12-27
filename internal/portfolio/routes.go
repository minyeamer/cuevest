package portfolio

import (
	"cuevest/internal/platform/httpapi"
	"cuevest/internal/platform/store"
)

func Register(router *httpapi.Router, db store.DB) {
	registerPortfolio(router, db)
	registerJournal(router, db)
	registerCash(router, db)
}
