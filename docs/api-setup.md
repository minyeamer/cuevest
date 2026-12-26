# 무료 데이터 연결

개인용 로컬 설치에서 필요한 제공처만 연결한다. 지수와 경쟁사 목록은 별도 키 없이 사용할 수 있다. 일봉과 뉴스가 필요하면 Massive와 Finnhub부터 설정한다. 새 증권 계좌나 유료 구독은 필요 없다.

## 1. 일봉·거래량·분할·배당

1. [Massive 주식 요금제](https://massive.com/pricing?product=stocks)에서 Stocks Basic이 월 $0인지 확인하고 Sign up을 선택한다.
2. 무료 계정을 만들고 화면에 이메일 인증이나 개인 사용 여부 확인이 나오면 완료한다. 유료 업그레이드는 건너뛴다.
3. 로그인 후 [Dashboard](https://massive.com/dashboard/keys)에서 API Key를 찾아 복사한다. [공식 시작 안내](https://massive.com/docs/rest/quickstart)에서도 대시보드로 이동할 수 있다.
4. 로컬 .env의 MASSIVE_KEY에 넣는다. 무료 범위는 과거 2년, 분당 5회이므로 전체 이력을 채우는 데 여러 시간이 걸릴 수 있다.

## 2. 뉴스·목표가 변경 기사

1. [Finnhub 가입](https://finnhub.io/register)에서 이름, 이메일, 비밀번호를 입력하고 개인용 무료 계정을 만든다. 이메일 확인 요청이 있으면 인증한다.
2. [무료 플랜](https://finnhub.io/pricing)을 유지한 상태에서 [Dashboard](https://finnhub.io/dashboard)의 API Key를 복사해 FINNHUB_KEY에 넣는다.
3. Cuevest는 회사별 뉴스 제목에서 일부 실적·목표가 변경을 추출한다. 증권사별 전체 목표가 이력을 보장하지 않는다.

## 3. SEC 재무제표와 공시

[SEC EDGAR 공개 조회](https://www.sec.gov/search-filings/edgar-application-programming-interfaces)는 회원가입과 키가 필요 없다. SEC_AGENT에는 앱 이름과 본인 이름, 실제 연락 가능한 이메일을 큰따옴표 안에 적는다. 이 값은 [SEC 요청의 User-Agent](https://www.sec.gov/about/developer-resources)로 전송된다. 예시 주소를 그대로 쓰지 않는다.

## 4. 선택 사항인 장기 시세

Massive로 시작하면 Alpaca 두 칸은 비워 둬도 된다. [Alpaca](https://alpaca.markets/learn/register-on-alpaca)를 사용할 때는 무료 Paper Only 환경이나 기존 모의 계정만 사용한다. 이메일 인증과 다중 인증 안내를 완료하고 [대시보드](https://app.alpaca.markets/account/login)에서 Paper Trading을 선택한다. API Keys에서 모의 Key ID와 Secret Key를 발급해 각각 ALPACA_KEY와 ALPACA_SECRET에 넣는다. 기존 키를 재발급하면 다른 연동이 끊길 수 있다. 실거래용 키는 넣지 않는다.

[모의 계정](https://docs.alpaca.markets/docs/paper-trading)과 [과거 SIP 권한](https://docs.alpaca.markets/docs/market-data-faq)은 다를 수 있다. SIP가 거절되면 두 값을 비우고 Massive만 사용한다. 토스증권과 Yahoo 키는 현재 코드에서 읽지 않는다.

## 5. 로컬 설정 적용

프로젝트 루트에서 최초 한 번만 실행한다. 이미 .env가 있다면 DB_PASSWORD는 유지하고 필요한 키만 편집한다.

```sh
test -f .env || (umask 077 && sed "s/^DB_PASSWORD=.*/DB_PASSWORD=$(openssl rand -hex 32)/" .env.example > .env)
chmod 600 .env
git check-ignore -v .env
```

각 등호 뒤에 복사한 값만 넣는다. 사용하지 않는 칸은 빈칸으로 유지한다. 아래는 형식 예시다.

```dotenv
MASSIVE_KEY=
FINNHUB_KEY=
SEC_AGENT="Cuevest/1.0 YourName your-email@example.com"
ALPACA_KEY=
ALPACA_SECRET=
```

저장 후 처음 실행할 때는 `docker compose up -d --build`, 키만 바꿨다면 `docker compose up -d`를 실행한다. 기존 컨테이너를 단순 재시작하면 환경 변수가 갱신되지 않을 수 있다.

[로컬 서비스](http://localhost:5760) 오른쪽 위 **수집 상태**에서 설정 여부, 실제 작업 결과와 일봉 보유 구간을 확인한다. 설정됨은 값이 있다는 뜻이다. 401이면 키를 확인하고 403이면 플랜 권한 또는 SEC 연락처를 확인한다. 429이면 재시도를 반복하지 말고 자동 재시도를 기다린다. 과거 실패 기록이 남아 있다면 설정 수정 후 실패 작업 재시도를 한 번 누른다.

## 공개 저장소 주의사항

실제 키와 이메일은 .env에만, 비공개 문서는 docs/draft/에만 저장한다. .env.example에는 빈 값과 가상의 예시만 남긴다. 키 값, 전체 환경 설정 출력, 덤프, 개인 문서를 이슈나 커밋에 붙이지 않는다. 공개 전 `git status --short`와 `git diff --cached`를 로컬에서 확인한다. 이미 공개한 키는 발급처에서 즉시 폐기하고 재발급한다.
