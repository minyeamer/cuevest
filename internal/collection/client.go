package collection

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"

	"cuevest/internal/platform"
)

var client = http.Client{Timeout: 25 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}

func fetch(address string, headers map[string]string, consume func(io.Reader)) {
	req, e := http.NewRequest("GET", address, nil)
	req.Header.Set("User-Agent", "Cuevest/1.0 (personal stock dashboard)")
	platform.Check(e)
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	res, e := client.Do(req)
	if e != nil {
		panic("network")
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		panic(fmt.Sprintf("HTTP %d", res.StatusCode))
	}
	consume(io.LimitReader(res.Body, 64<<20))
}

func get(address string, h map[string]string, v any) {
	fetch(address, h, func(r io.Reader) { platform.Check(json.NewDecoder(r).Decode(v)) })
}
