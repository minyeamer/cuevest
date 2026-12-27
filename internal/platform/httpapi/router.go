package httpapi

import (
	"encoding/json"
	"log"
	"net/http"

	"cuevest/internal/platform"
)

type Router struct{ *http.ServeMux }

func New() *Router { return &Router{http.NewServeMux()} }

func (mux *Router) JSON(path string, fn func(*http.Request) any) {
	mux.HandleFunc(path, func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if recover() != nil {
				log.Print("failed ", r.URL.Path)
				http.Error(w, "요청을 처리하지 못했습니다", 400)
			}
		}()
		w.Header().Set("Content-Type", "application/json")
		v := fn(r)
		platform.Check(json.NewEncoder(w).Encode(v))
	})
}

func Body(r *http.Request, v any) { platform.Check(json.NewDecoder(r.Body).Decode(v)) }
