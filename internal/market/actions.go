package market

import (
	"net/http"

	"cuevest/internal/platform/httpapi"
	"cuevest/internal/platform/store"
)

func registerActions(router *httpapi.Router, db store.DB) {
	router.JSON("GET /api/actions/{s}", func(r *http.Request) any {
		return db.List("select day,kind,details from actions where symbol=$1 order by day desc", r.PathValue("s"))
	})
}
