package collection

import (
	"log"
	"time"
)

// Each provider has one loop. Retries wake that loop without overlapping a running batch.
func (svc *Service) schedule(name string, delay time.Duration, run func()) {
	wake := make(chan struct{}, 1)
	svc.workers = append(svc.workers, wake)
	go func() {
		for {
			func() {
				defer func() {
					if recover() != nil {
						log.Print(name, " sync interrupted")
					}
				}()
				run()
			}()
			select {
			case <-wake:
			case <-time.After(delay):
			}
		}
	}()
}

func (svc *Service) Start() {
	svc.schedule("FRED", time.Minute, svc.syncBenchmarks)
	svc.schedule("BEA", time.Minute, svc.syncBEA)
	svc.schedule("index", time.Minute, svc.syncIndexes)
	svc.schedule("Massive", 10*time.Second, svc.syncMassive)
	svc.schedule("SEC", 2*time.Second, func() {
		svc.syncIdentifiers()
		svc.secBatch("SEC Filings", svc.filings)
		svc.secBatch("SEC Facts", svc.facts)
	})
	svc.schedule("Finnhub", 3*time.Second, func() { svc.syncEarnings(); svc.syncValuations(); svc.syncMetrics(); svc.syncNews() })
	svc.schedule("Alpaca", time.Second, svc.syncHistory)
}
