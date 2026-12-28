package events

import (
	"cuevest/internal/platform/httpapi"
	"cuevest/internal/platform/store"
)

func Register(router *httpapi.Router, db store.DB) {
	registerEvents(router, db)
	registerFeed(router, db)
	registerTranslation(router, db)
	registerAnalysis(router, db)
	registerAgenda(router, db)
	registerDetailVersions(router, db)
}
