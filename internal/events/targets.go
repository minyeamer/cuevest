package events

import (
	"encoding/json"
	"regexp"
	"strconv"
	"strings"

	"cuevest/internal/platform"
)

// Only pair explicit dollar amounts in a single price-target clause.
const price = `\$([0-9]+(?:,[0-9]{3})*(?:\.[0-9]+)?)`
const broker = `([A-Za-z][A-Za-z .&'-]{0,59}?)`
const targetNoun = `(?:price target|pt)`
const action = `(?:raises?|raised|lowers?|lowered|cuts?|boosts?|boosted|hikes?|hiked)`
const toFrom = ` to ` + price + ` from ` + price
const tail = `(?:$|[ ]|[.,] |[.]$)`

var activePair = regexp.MustCompile(`(?i)^` + broker + ` ` + action + ` [^$]{0,80}?\b` + targetNoun + toFrom + tail)
var passivePair = regexp.MustCompile(`(?i)\b` + targetNoun + ` ` + action + toFrom + ` at ` + broker + `[.]?$`)
var afterPair = regexp.MustCompile(`(?i)\bafter ` + broker + ` (?:maintained [^$]{1,80} and )?` + action + ` (?:its )?` + targetNoun + ` (?:on the stock )?from ` + price + ` to ` + price + tail)

type priceChange struct {
	Broker string  `json:"broker"`
	Before float64 `json:"before"`
	After  float64 `json:"after"`
}

func pair(title string) *priceChange {
	var firm, old, next string
	if a := passivePair.FindStringSubmatch(title); a != nil {
		firm, old, next = a[3], a[2], a[1]
	} else if a := afterPair.FindStringSubmatch(title); a != nil {
		firm, old, next = a[1], a[2], a[3]
	} else if a := activePair.FindStringSubmatch(title); a != nil {
		firm, old, next = a[1], a[3], a[2]
	} else {
		return nil
	}
	from, e := strconv.ParseFloat(strings.ReplaceAll(old, ",", ""), 64)
	to, f := strconv.ParseFloat(strings.ReplaceAll(next, ",", ""), 64)
	if e != nil || f != nil || from <= 0 || to <= 0 || from == to {
		return nil
	}
	return &priceChange{strings.TrimSpace(firm), from, to}
}

func (c priceChange) kind() string {
	if c.After > c.Before {
		return "목표가 상향"
	}
	return "목표가 하향"
}

// Older headlines and newly ingested ones use the same parser. Preserve edited records.
func enrich(data json.RawMessage, filter string, m matcher) []map[string]any {
	var rows []map[string]any
	decoder := json.NewDecoder(strings.NewReader(string(data)))
	decoder.UseNumber()
	platform.Check(decoder.Decode(&rows))
	out := make([]map[string]any, 0, len(rows))
	for _, r := range rows {
		if r["src"] == "Finnhub" && r["edited"] == false {
			title, _ := r["title"].(string)
			if c := pair(title); c != nil {
				r["kind"] = c.kind()
				r["target"] = c
			}
		}
		k, _ := r["kind"].(string)
		delete(r, "headline_rank")
		if r["competitor"] == false && (k == "뉴스" || r["src"] == "Finnhub") {
			r["stars"], r["reason"] = m.score(r["title"].(string))
		}
		if filter == "highlights" && r["stars"] != 3 {
			continue
		}
		if filter != "targets" || strings.HasPrefix(k, "목표가") {
			out = append(out, r)
		}
		if filter != "highlights" && len(out) == 200 {
			break
		}
	}
	return out
}

var earnings = regexp.MustCompile(`(?i)\b(reports|announces)\b.*\b(earnings|financial results|quarter results|EPS)\b`)

func Classify(title string) string {
	if c := pair(title); c != nil {
		return c.kind()
	}
	if earnings.MatchString(title) {
		return "실적 기사"
	}
	return "뉴스"
}
