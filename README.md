# Cuevest

미국 주식 스윙 투자 후보를 일봉과 기업 이벤트로 살펴보는 로컬 도구다. 주문과 사용자 계정 기능은 없다.

## 실행

Docker Desktop을 켜고 이 폴더에서 실행한다. 새 설치에서는 아래 명령으로 로컬 전용 DB 비밀번호를 만든다. 기존 .env에는 DB_PASSWORD가 있어야 하며 기존 볼륨의 PostgreSQL 비밀번호와 일치해야 한다.

```sh
if [ ! -e .env ]; then
  (umask 077 && sed "s/^DB_PASSWORD=.*/DB_PASSWORD=$(openssl rand -hex 32)/" .env.example > .env)
fi
docker compose up -d --build
docker compose ps
```

[종목 탐색](http://localhost:5760)을 연다. 종료할 때는 `docker compose stop`, 재시작할 때는 `docker compose start`를 쓴다. 소스 변경 시 다시 빌드한다. PostgreSQL은 전용 볼륨에 남는다. 볼륨 삭제 옵션은 사용하지 않는다.

## 외부 데이터 연결

[무료 가입부터 API 키 발급과 설정까지](docs/api-setup.md)

기본 상태에서 세 지수의 공개 구성표를 갱신한다. 무료 제공처의 개인용 저장 조건과 권한을 확인한 다음 [.env.example](.env.example)을 참고해 .env에 필요한 항목만 입력한다. 기존 .env 파일이 있다면 직접 수정한다. 키는 채팅이나 Git에 남기지 않는다.

|항목|용도|
|---|---|
|[MASSIVE_KEY](https://massive.com/pricing)|미국 주식 일봉. Stocks Basic의 2년 범위를 최근 완료일에서 과거 방향으로 수집한다.|
|[ALPACA_KEY 및 ALPACA_SECRET](https://docs.alpaca.markets/docs/market-data-faq)|선택 사항. 과거 SIP 권한이 있는 경우 1970년부터 제공 가능한 범위를 페이지 조회한다. 권한 오류 시 IEX로 대체하지 않는다.|
|[SEC_AGENT](https://www.sec.gov/about/developer-resources)|SEC 요청의 User-Agent로 사용할 앱 이름, 실제 이름과 연락 가능한 이메일. SEC에 전송된다.|
|[FINNHUB_KEY](https://finnhub.io/pricing)|회사별 뉴스. 최초 최대 365일을 요청한다. 공급자가 반환하는 기사 수와 무료 이력에는 제한이 있다.|

설정 변경 후 `docker compose up -d`로 반영한다. 오른쪽 위 **수집 상태**에서 실제 성공 여부, 보유 날짜, 재시도 예정 시각을 확인한다. API 키가 없어도 지수 탐색, 경쟁사 편집과 직접 이벤트 등록이 가능하다. 키가 없을 때 시세나 실적을 생성하지 않는다.

## 화면 사용

오른쪽 위 화면 테마에서 시스템 설정(기본), 라이트 모드, 다크 모드를 선택한다. 선택은 이 브라우저의 현재 사이트에 저장한다. 시스템 설정은 운영체제의 밝기 모드 변경을 따른다.

1. 기본 목록은 기업별 시가총액 내림차순이다. 섹터 맵에서 면적은 시총, 초록과 빨강은 각각 상승과 하락을 뜻한다. 섹터 제목으로 확대할 수 있다. 티커나 기업명, 세부 업종으로 검색하고 지수와 섹터를 선택한다. 거래량·등락률 헤더를 누르면 큰 값부터 정렬한다. 최근 90거래일 차트 종류를 바꿀 수 있다.
2. 행을 누르면 주식 클래스별 상세 화면이 열린다. 경쟁사는 같은 세부 업종에서 가져오며 개별 기업마다 추가·제외한다. SEC 공식 티커 목록과 대조해 비어 있는 기업 번호를 채운다. 티커로 식별할 수 없는 종목은 수집 상태에서 확인한다.
3. 이벤트를 등록할 때 컴퓨터 현지 시각을 입력한다. 시각을 모르면 비운다. 기사 게시와 SEC 접수 시각은 실제 발표와 다를 수 있다. 수정 시 원본을 유지하며 같은 종목과 동일한 원문 URL의 이벤트는 한 건으로 묶는다. 자사 실적·경쟁사 실적·SEC 공시·목표가 변경·직접 등록 및 수정 중 하나를 고르면 해당 유형에서 최근 200건을 표시한다. 일부 영문 기사에서 증권사와 변경 전후 달러 가격을 추출해 목표가 변동률을 보여 준다. 제목이 새 목표가와 방향만 밝힌 경우에는 ‘상향 기사’ 또는 ‘하향 기사’로 표시하고 이전 가격은 추정하지 않는다.
4. 수익률 버튼을 누르면 선택한 종목의 두 진입 기준과 시장·섹터·경쟁사 비교가 열린다. 가격을 확보하지 못한 값은 대시로 표시한다. [계산 기준](docs/metrics.md)과 [데이터 검증 기록](docs/sources.md)을 함께 확인한다.

## 운영과 복구

Go 앱은 시작할 때부터 지수·시세·뉴스·SEC를 독립된 작업으로 실행한다. 소스별로 한 번에 한 묶음만 처리하며, 이전 작업이 끝난 뒤 다음 기한을 확인한다. Alpaca는 종목 간 요청 속도를 공유하고 최근 10일을 겹쳐 갱신하며 7일마다 전체 구간을 재조회한다. 지수는 하루, SEC는 기업별 하루, 뉴스는 종목별 12시간, Alpaca는 종목별 18시간 간격이다. 실제 완료 시간은 실행 시간과 요청량에 달려 있다. Massive는 순회당 조정·비조정 일봉 최대 4건과 분할·배당 한 달치 한 건을 13초 간격으로 처리한다. 종목·일자·출처 키로 중복을 방지한다. 재시작하면 완료하지 못한 작업을 다시 실행한다. 중단 중 제공 기간이 지난 뉴스는 복원되지 않을 수 있다.

**수집 상태 → 누락 구간 검사**에서 첫 Alpaca 일봉 이후 거래일 달력과 비교한 누락 후보를 확인한다. 거래 정지 등 실제로 거래가 없었던 기간도 포함될 수 있다. 전체 기간 재조회는 해당 종목의 기존 요청 기한을 앞당긴다. 새로 조회해도 없는 가격은 채워 넣지 않는다. 만료 목록은 기록된 Massive 미완료 작업과 Finnhub 수집 점검을 시작한 후 365일 한도를 넘긴 공백만 포함한다. 기사가 없었던 기간과 공급자가 일부만 반환한 기간은 구별할 수 없다.

백업과 복구 연습은 아래처럼 별도 DB를 사용한다. 복구 대상 이름은 기존에 없는 이름을 선택한다.

```sh
docker compose exec -T db pg_dump -U cuevest -Fc cuevest > cuevest-backup.dump
docker compose exec -T db createdb -U cuevest cuevest_restore
docker compose exec -T db pg_restore --exit-on-error -U cuevest -d cuevest_restore < cuevest-backup.dump
docker compose exec -T db psql -U cuevest -d cuevest_restore -c 'select count(*) from universe'
```

복원 연습은 `python3 scripts/verify_restore.py`로 실행한다. 실행 중인 DB와 같은 시점의 스냅샷을 네트워크가 차단된 임시 PostgreSQL 볼륨에 복원한다. 모든 테이블의 행 수, 이벤트 수정·직접 입력과 경쟁사 설정을 비교하고 임시 컨테이너와 볼륨을 정리한다. 영구 백업 파일은 별도로 보관한다.

복구본으로 전환하려면 앱을 중지하고 compose.yaml의 앱 DATABASE_URL 마지막 DB 이름을 cuevest_restore로 변경한 뒤 앱을 다시 기동한다. 덤프에는 개인 편집 내용이 포함된다. 별도 안전한 위치에 보관한다.

접속은 127.0.0.1:5760과 localhost:5760만 허용한다. DB 포트는 호스트에 공개하지 않는다. 로그인 없는 개인용이므로 인터넷 포트 포워딩을 하지 않는다. 원격 접속이 필요하면 인증된 사설망에서 SSH 로컬 포워딩으로 같은 주소를 사용한다. 공유 컴퓨터에서는 로컬 사용자도 접근할 수 있다.

## 개발

Go 1.26, Node 24 이상에서 다음 순서로 실행한다. 정적 파일을 Go 바이너리에 포함하므로 프론트엔드를 먼저 빌드한다.

```sh
npm ci
npm run build
go test ./...
go vet ./...
```

별도 빈 PostgreSQL에 대한 연결 문자열을 CUEVEST_TEST_DATABASE에 지정하면 통합 테스트가 실행된다. 운영 DB를 사용하지 않는다. 마이그레이션은 sql/에 새 번호 파일로 추가한다.
