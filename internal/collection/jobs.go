package collection

import (
	"log"
	"time"
)

func (svc *Service) job(src, item string, ttl time.Duration, fn func()) {
	status := "완료"
	defer func() {
		if x := recover(); x != nil {
			status = "실패"
			ttl = 30 * time.Minute
			if x == "no facts" || x == "USD 시총 미제공" {
				status = "미제공"
				ttl = 24 * time.Hour
			}
			if x == "휴장 또는 미제공" {
				ttl = 7 * 24 * time.Hour
			}
			if s, ok := x.(string); ok && status == "실패" {
				status += " " + s
			}
			log.Println(src, item, status)
		}
		svc.db.Run(`insert into jobs values($1,$2,$3,now(),now()+$4*interval '1 second') on conflict(src,item) do update set status=excluded.status,updated=now(),due=excluded.due`, src, item, status, ttl.Seconds())
	}()
	fn()
}

func (svc *Service) due(src, item string) bool {
	return svc.db.Scalar("select count(*) from jobs where src=$1 and item=$2 and due>now()", src, item) == "0"
}
