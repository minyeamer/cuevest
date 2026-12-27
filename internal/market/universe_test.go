package market

import (
	"encoding/json"
	"fmt"
	"os"
	"testing"

	"cuevest/internal/platform"
)

func TestSeed(t *testing.T) {
	var data = map[string][]Stock{}
	if os.Getenv("BUILD_SEED") == "1" {
		for k, name := range map[string]string{"NDX": "Nasdaq-100", "SP500": "List_of_S%26P_500_companies", "DJIA": "dow-jones"} {
			f, e := os.Open("/tmp/cuevest-" + name + ".html")
			platform.Check(e)
			data[k] = ParseIndex(k, f)
			f.Close()
		}
		b, e := json.MarshalIndent(data, "", " ")
		platform.Check(e)
		platform.Check(os.WriteFile("stocks.json", b, 0644))
	} else {
		platform.Check(json.Unmarshal(seed, &data))
	}
	sp := map[string]bool{}
	for _, x := range data["SP500"] {
		sp[x.Symbol] = true
	}
	for _, k := range []string{"SP500", "NDX", "DJIA"} {
		a := data[k]
		fmt.Println(k, len(a))
		if len(a) < map[string]int{"SP500": 500, "NDX": 100, "DJIA": 30}[k] {
			t.Fatal(k)
		}
		for _, s := range a {
			if !sp[s.Symbol] {
				fmt.Println(s.Symbol, s.Name)
			}
		}
	}
}
