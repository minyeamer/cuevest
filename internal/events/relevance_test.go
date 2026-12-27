package events

import (
	"strings"
	"testing"
)

func TestRelevance(t *testing.T) {
	m := newMatcher(map[string]string{"GOOG": "Alphabet Inc. (Class C)", "GOOGL": "Alphabet Inc. (Class A)"})
	for title, want := range map[string]int{
		"NIQ Q3: Google Partnership and a New Buyback":                 2,
		"Tesla beats earnings despite Google competition":              2,
		"Record sales. Google expands":                                 2,
		"Tesla launches a new vehicle":                                 1,
		"Meet the Vanguard ETF with 56.9% in Magnificent Seven stocks": 1,
		"Alphabet vs. Apple: Which stock wins after earnings?":         2,
		"The case for GOOG":                                            2,
		"Google reports quarterly earnings":                            3,
		"Alphabet Inc. announces buyback":                              3,
		"GOOGL price target raised":                                    3,
		"Google news | Tesla earnings surprise":                        2,
		"Googlebot reports sales":                                      1,
	} {
		if got, _ := m.score(title); got != want {
			t.Errorf("%s: %d", title, got)
		}
	}
	a := newMatcher(map[string]string{"A": "Agilent Technologies Inc."})
	if n, _ := a.score("A dividend for everyone"); n != 1 {
		t.Fatal(n)
	}
}
func TestTranslation(t *testing.T) {
	if translatedText(strings.NewReader(`[[["첫 문장. "],["두 번째."]],null,"en"]`)) != "첫 문장. 두 번째." {
		t.Fatal("segments")
	}
	for _, bad := range []string{"", "[]", "[null]", "<html>", "[[[123]]]"} {
		if translatedText(strings.NewReader(bad)) != "" {
			t.Fatal(bad)
		}
	}
}
