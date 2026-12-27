# 무료 수집 경로 검증

2026-12-26 로컬 네트워크에서 공개 URL을 요청했다. 최초 무인증 응답과 이후 인증 결과를 구분한다. 전체 과거 범위와 장기 저장 권한은 미확인이다. 개인 저장 조건을 확인한 뒤에만 해당 키를 설정한다. 계좌 개설은 필요하지 않다.

|경로|관찰과 사용 기준|
|---|---|
|[S&P](https://en.wikipedia.org/wiki/List_of_S%26P_500_companies), [NDX](https://stockanalysis.com/list/nasdaq-100-stocks/), [DJIA](https://stockanalysis.com/list/dow-jones-stocks/)|각 503, 101, 30행. 비공식 공개 표의 관측값이며 효력일 보증 없음. Nasdaq과 다우 위키 본문에는 AAPL 티커가 없고 Slickcharts는 403.|
|[Massive Basic](https://massive.com/pricing)|2025-03-03 grouped daily 무키 401. 무료 명시 범위 2년, 분당 5회. 일자별 전체 시장 OHLCV와 분할조정 여부를 대조한다.|
|[Alpaca](https://docs.alpaca.markets/docs/market-data-faq)|AAPL bars 무키 401. 모의 환경 권한으로 SIP 과거 데이터가 허용되는지 먼저 확인. 단일 거래소 IEX로 대체하지 않는다.|
|[토스](https://developers.tossinvest.com/docs/market-data)|기존 계좌 토큰 필요. 200개 단위 이전 페이지와 시간외 거래량 포함 여부 확인 전까지 보류.|
|[SEC](https://www.sec.gov/search-filings/edgar-application-programming-interfaces)|Apple submissions 기본 요청 403. 실명·연락처가 있는 User-Agent 설정 후 재확인. 원문 접수와 실적 발표는 다른 사건이다.|
|[Finnhub](https://finnhub.io/pricing)|profile2 무키 401. 뉴스에서 기관·변경 전후 값 확인 가능한 것만 목표가로 분류. 개인용 보관 범위 재확인 필요.|

인증 후 AAPL(2020-08-31 분할), BRK.B와 BRK.A(클래스), TSM(ADR), MSFT(배당)의 원본·조정 가격과 거래량, 최초 거래일, 배당락일을 각 제공처 화면과 대조한다. 키별 403과 제한 응답은 자료 없음으로 해석하지 않는다. 무단 수집 제한이 있는 Yahoo 자동화는 사용하지 않는다.

## Docker 확인 결과

세 공개 구성표의 실제 갱신을 확인했다. S&P 500은 초기 HTTP 403 이후 앱 식별 헤더를 적용하고 재시도해 성공했다. 원본 표의 날짜 차이, 지수 변경 공지와의 시차, 외부 티커의 수동 분류 오류가 있을 수 있다. `internal/market/stocks.json`은 초기 관측본이다. S&P 회사명과 업종의 출처는 [Wikipedia 기여자](https://en.wikipedia.org/wiki/List_of_S%26P_500_companies)이며 [CC BY-SA](https://creativecommons.org/licenses/by-sa/4.0/)에 따라 일부 열을 추출해 JSON으로 변환했다. 주식 클래스 구분을 유지한다.

실제 연결 후 Massive 조정·비조정 일봉, Finnhub 뉴스, SEC 공시·재무 수집을 확인했다. Alpaca SIP로 AAPL과 SPY의 2016-01-04부터 2026-12-24까지 각각 2,761개 일봉을 확인했다. 실제 최초일은 상장일과 제공 범위에 따라 다르다. [SEC 티커 파일](https://www.sec.gov/files/company_tickers.json)에서 누락된 CIK를 보완한다. 테스트 데이터는 전용 PostgreSQL에만 넣어 확인했다. 현재 공개 표의 관측일을 기록하며 발표된 편입 효력일과 과거 티커 변동의 자동 대조는 지원하지 않는다. Massive를 설정하면 비조정 일봉과 [분할](https://massive.com/docs/rest/stocks/corporate-actions/splits)·[배당](https://massive.com/docs/rest/stocks/corporate-actions/dividends) 내역도 별도 보관한다. 월별 조회가 25페이지를 초과하면 불완전한 구간으로 표시한다. 분할 직후에는 기존 분할조정 일봉의 갱신이 끝날 때까지 시계열 비교에 주의한다.
