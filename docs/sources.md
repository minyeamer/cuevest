# 무료 수집 경로 검증

2026-12-26 로컬 네트워크에서 공개 URL을 요청했다. 인증 키가 없어 유료·로그인 데이터의 실제 범위와 장기 저장 권한은 미확인이다. 개인 저장 조건을 확인한 뒤에만 해당 키를 설정한다. 계좌 개설은 필요하지 않다.

|경로|관찰과 사용 기준|
|---|---|
|[S&P](https://en.wikipedia.org/wiki/List_of_S%26P_500_companies), [NDX](https://stockanalysis.com/list/nasdaq-100-stocks/), [DJIA](https://stockanalysis.com/list/dow-jones-stocks/)|각 503, 101, 30행. 비공식 공개 표의 관측값이며 효력일 보증 없음. Nasdaq과 다우 위키 본문에는 AAPL 티커가 없고 Slickcharts는 403.|
|[Massive Basic](https://massive.com/pricing)|2025-03-03 grouped daily 무키 401. 무료 명시 범위 2년, 분당 5회. 일자별 전체 시장 OHLCV와 분할조정 여부를 대조한다.|
|[Alpaca](https://docs.alpaca.markets/docs/market-data-faq)|AAPL bars 무키 401. 모의 환경 권한으로 SIP 과거 데이터가 허용되는지 먼저 확인. 단일 거래소 IEX로 대체하지 않는다.|
|[토스](https://developers.tossinvest.com/docs/market-data)|기존 계좌 토큰 필요. 200개 단위 이전 페이지와 시간외 거래량 포함 여부 확인 전까지 보류.|
|[SEC](https://www.sec.gov/search-filings/edgar-application-programming-interfaces)|Apple submissions 기본 요청 403. 실명·연락처가 있는 User-Agent 설정 후 재확인. 원문 접수와 실적 발표는 다른 사건이다.|
|[Finnhub](https://finnhub.io/pricing)|profile2 무키 401. 뉴스에서 기관·변경 전후 값 확인 가능한 것만 목표가로 분류. 개인용 보관 범위 재확인 필요.|

인증 후 AAPL(2020-08-31 분할), BRK.B와 BRK.A(클래스), TSM(ADR), MSFT(배당)의 원본·조정 가격과 거래량, 최초 거래일, 배당락일을 각 제공처 화면과 대조한다. 키별 403과 제한 응답은 자료 없음으로 해석하지 않는다. 무단 수집 제한이 있는 Yahoo 자동화는 사용하지 않는다.
