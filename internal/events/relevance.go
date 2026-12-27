package events

import (
	"regexp"
	"strings"

	"cuevest/internal/platform/store"
)

var suffix = regexp.MustCompile(`(?i)(?:[ ,]+(?:incorporated|inc|corp|corporation|plc|ltd|limited|company|co|holdings|group|class [a-z]|\(class [a-z]\))\.?)+$`)
var comparison = regexp.MustCompile(`(?i)\b(vs|versus|compared|rivals?|which|top \d+|\d+ stocks|ETF|roundup|among|portfolio)\b`)
var sentenceBreak = regexp.MustCompile(`\.\s+[A-Z]`)
var otherSubject = regexp.MustCompile(`(?i)\b(q[1-4]|earnings|quarterly results|reports?|amid|against|rival|despite|competes? with)\b`)
var catalyst = regexp.MustCompile(`(?i)\b(earnings|revenue|profit[s]?|sales|eps|guidance|outlook|forecast[s]?|results|price target|pt|upgrade[sd]?|downgrade[sd]?|acqui(?:re[sd]?|sition)|merger|takeover|deal|contract|lawsuit|antitrust|court|probe|ban|fines?|recall|approval|approves?|dividend|buybacks?|repurchase|split|layoffs?|resigns?|bankruptcy|breach|launch(?:es)?|surges?|plunges?)\b|실적|매출|인수|배당|목표가|자사주|소송`)
var aliases = map[string]string{
	"GOOG": "Google|Alphabet|구글|알파벳", "GOOGL": "Google|Alphabet|구글|알파벳",
	"AAPL": "애플", "TSLA": "테슬라", "MSFT": "마이크로소프트", "NVDA": "엔비디아",
	"META": "Facebook|인스타그램|메타", "AMZN": "아마존", "TSM": "TSMC", "BRK.B": "Berkshire",
}

type matcher struct{ company *regexp.Regexp }

func newMatcher(names map[string]string) matcher {
	var patterns []string
	for ticker, name := range names {
		// Short tickers such as A, IT and ON are common English words.
		tag := regexp.QuoteMeta(ticker)
		if len(ticker) <= 2 {
			patterns = append(patterns, `(?:\$|\(|:)\s*`+tag+`\b`)
		} else {
			patterns = append(patterns, `\b`+tag+`\b`)
		}
		clean := suffix.ReplaceAllString(strings.TrimSpace(name), "")
		if len(clean) > 2 {
			patterns = append(patterns, `(?i:\b`+regexp.QuoteMeta(clean)+`\b)`)
		}
		for _, a := range strings.Split(aliases[ticker], "|") {
			if a == "" {
				continue
			}
			if a[0] < 128 {
				a = `(?i:\b` + a + `\b)`
			}
			patterns = append(patterns, a)
		}
	}
	if len(patterns) == 0 {
		return matcher{}
	}
	return matcher{regexp.MustCompile(strings.Join(patterns, "|"))}
}

func issuer(db store.DB, symbol string) matcher {
	rows, err := db.Query("select symbol,name from stocks where symbol=$1 or cik=(select cik from stocks where symbol=$1 and cik<>'')", symbol)
	if err != nil {
		panic(err)
	}
	defer rows.Close()
	names := map[string]string{}
	for rows.Next() {
		var t, n string
		if err := rows.Scan(&t, &n); err != nil {
			panic(err)
		}
		names[t] = n
	}
	if rows.Err() != nil {
		panic(rows.Err())
	}
	return newMatcher(names)
}

func (m matcher) score(title string) (int, string) {
	if m.company == nil {
		return 1, "기업명 미확인"
	}
	pos := m.company.FindStringIndex(title)
	if pos == nil {
		return 1, "제목에 기업명·티커 없음"
	}
	name := title[pos[0]:pos[1]]
	if comparison.MatchString(title) {
		return 2, name + " · 비교·종합 기사"
	}
	if otherSubject.MatchString(title[:pos[0]]) && !strings.HasPrefix(strings.ToLower(title), "earnings preview:") {
		return 2, name + " · 다른 주제와 함께 언급"
	}
	// Require proximity. A catalyst in another headline clause is weak evidence.
	start := max(strings.LastIndexAny(title[:pos[0]], ";|!?")+1, strings.LastIndex(title[:pos[0]], ". ")+1)
	end := len(title)
	if i := strings.IndexAny(title[pos[1]:], ";|!?"); i >= 0 {
		end = pos[1] + i
	}
	if split := sentenceBreak.FindStringIndex(title[pos[1]:]); split != nil {
		end = min(end, pos[1]+split[0])
	}
	if term := catalyst.FindStringIndex(title[start:end]); term != nil && start+term[0] < pos[1]+85 && start+term[1] > pos[0]-55 {
		return 3, name + " · " + title[start+term[0]:start+term[1]]
	}
	return 2, name + " · 제목에 직접 언급"
}
