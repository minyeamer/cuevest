package research

import (
	"cuevest/internal/platform/httpapi"
	"cuevest/internal/platform/store"
)

func Register(router *httpapi.Router, db store.DB) {
	registerNotes(router, db)
	registerWatchlists(router, db)
}
