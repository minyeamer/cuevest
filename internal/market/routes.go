package market

import (
	"cuevest/internal/platform/httpapi"
	"cuevest/internal/platform/store"
)

func Register(router *httpapi.Router, db store.DB) {
	registerPeers(router, db)
	registerScreen(router, db)
	registerActions(router, db)
	registerFinance(router, db)
}
