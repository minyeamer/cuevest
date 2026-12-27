package collection

import (
	"encoding/json"
	"testing"

	"cuevest/internal/platform"
)

func TestExtract(t *testing.T) {
	var c Company
	platform.Check(json.Unmarshal([]byte(`{"facts":{"us-gaap":{"Revenues":{"units":{"USD":[{"end":"2024-06-30","filed":"2024-08-01","val":123}]}}},"ifrs-full":{"Revenue":{"units":{"EUR":[{"end":"2024-12-31","filed":"2025-02-01","val":100}]}}}}}`), &c))
	a := extract(c)
	if len(a) != 2 || a[0].Val != 123 || a[1].Unit != "EUR" {
		t.Fatal(a)
	}
}
