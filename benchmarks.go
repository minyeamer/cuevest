package main

import (
	"bytes"
	"encoding/csv"
	"encoding/json"
	"io"
	"math"
	process "os/exec"
	"strconv"
	"time"
)

func benchmarkCSV(r io.Reader, id string) map[string]float64 {
	reader := csv.NewReader(r)
	head, err := reader.Read()
	check(err)
	if len(head) != 2 || head[0] != "observation_date" || head[1] != id {
		panic("unexpected benchmark header")
	}
	levels := map[string]float64{}
	for {
		row, err := reader.Read()
		if err == io.EOF {
			break
		}
		check(err)
		if row[1] == "" || row[1] == "." {
			continue
		}
		_, err = time.Parse(time.DateOnly, row[0])
		check(err)
		level, err := strconv.ParseFloat(row[1], 64)
		check(err)
		if level <= 0 || math.IsNaN(level) || math.IsInf(level, 0) {
			panic("invalid benchmark level")
		}
		levels[row[0]] = level
	}
	if len(levels) == 0 {
		panic("empty benchmark")
	}
	return levels
}

func syncBenchmarks() {
	for _, id := range []string{"SP500", "NASDAQ100", "DEXKOUS"} {
		if !due("FRED", id) {
			continue
		}
		job("FRED", id, 6*time.Hour, func() {
			// FRED closes HTTP/2 streams with Go's default transport on some networks.
			raw, err := process.Command("curl", "--disable", "--fail", "--silent",
				"--max-time", "30", "--max-filesize", "2097152",
				"https://fred.stlouisfed.org/graph/fredgraph.csv?id="+id).Output()
			if err != nil {
				panic("FRED CSV download")
			}
			b, err := json.Marshal(benchmarkCSV(bytes.NewReader(raw), id))
			check(err)
			if id == "DEXKOUS" {
				exec(`insert into usd_krw select key::date,value::numeric from jsonb_each_text($1)
 on conflict(day) do update set rate=excluded.rate where usd_krw.rate<>excluded.rate`, string(b))
				return
			}
			exec(`insert into benchmark_closes select $1,key::date,value::numeric from jsonb_each_text($2)
 on conflict(series,day) do update set level=excluded.level where benchmark_closes.level<>excluded.level`, id, string(b))
		})
	}
}
