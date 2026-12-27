package collection

import (
	"strings"
	"testing"
)

func TestBenchmarkCSV(t *testing.T) {
	v := benchmarkCSV(strings.NewReader("observation_date,SP500\n2025-01-01,\n2025-01-02,5345.6\n2025-01-03,.\n"), "SP500")
	if len(v) != 1 || v["2025-01-02"] != 5345.6 {
		t.Fatal(v)
	}
}
