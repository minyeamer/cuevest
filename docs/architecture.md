# Cuevest 아키텍처

Cuevest는 Go 실행 파일 하나에 웹 화면과 마이그레이션을 포함한다. Docker Compose는 이 앱과 PostgreSQL을 실행한다. 개발 시에도 저장소 루트에서 명령을 실행한다. 기능을 추가할 때는 먼저 해당 데이터와 화면의 소유 위치를 찾는다.

## 파일 위치

| 위치 | 책임 |
| --- | --- |
| `cmd/cuevest/main.go` | 환경 설정, DB 연결, 수집기와 HTTP 서버 시작 |
| `internal/app` | 마이그레이션, 초기 데이터, 라우터 및 수집기 조립, 통합 테스트 |
| `internal/platform` | 공통 오류 처리, `httpapi`의 요청 제한·JSON 처리, `store`의 DB 접근과 SQL 적용 |
| `internal/market` | 종목·지수 구성·거래일·경쟁사·시세 및 재무 조회, 초기 `stocks.json` |
| `internal/events` | 기업 이벤트·일정 저장 및 조회, 목표가 분류, 이벤트 수익률 |
| `internal/collection` | 공급자 호출, 저장 작업, 스케줄, 공백 점검, 상태 및 재시도 |
| `internal/research` | 분석 노트, 이미지, 관심 그룹 |
| `internal/portfolio` | 매매 일지, 현금·환전 원장, 자산 및 성과 조회 |
| `web/src/app` | React 진입점, 화면 간 이동, 모달 연결과 스타일 적용 순서 |
| `web/src/features` | `explorer` 종목 탐색, `news` 전체 기업 뉴스, `stock` 종목 상세, `research` 노트·관심 그룹·일정, `portfolio` 일지·자산, `status` 수집 상태 |
| `web/src/shared` | API 클라이언트, 숫자 형식, 공통 시장 타입, `news/`의 제목 번역과 카드 스타일, 탐색과 상세가 함께 쓰는 `chart/` |
| `web/src/styles`, `web/src/theme` | 공통 스타일·반응형 규칙, 첫 화면 테마 적용 및 선택 UI |
| `web/static`, `web/embed.go` | 직접 관리하는 index.html, 생성된 JS·CSS와 Go 정적 파일 핸들러 |
| `scripts/`, `docs/` | 운영·검증 스크립트와 공개 문서. 내부 자료는 무시되는 `docs/draft/`에 보관 |

## 의존 방향

- `cmd/cuevest`가 DB를 열고 `app.New(db)`를 호출한다. 앱은 각 패키지의 `Register`를 호출한다. 수집기 시작은 실행 진입점에서 따로 수행한다. 통합 테스트는 동일한 조립 코드를 사용하면서 외부 수집을 시작하지 않는다.
- Go 기능 패키지는 공통 기반인 `platform`을 사용할 수 있다. `collection`은 `market`과 `events`의 저장·해석 함수를 사용한다. `events`, `research`, `portfolio`는 `market`의 거래일과 티커 규칙을 사용할 수 있다. 역방향 의존은 허용하지 않는다.
- React 기능은 자기 폴더와 `shared`만 참조한다. 여러 화면을 연결할 때 상위 app에서 상태와 콜백을 전달한다. 같은 기능의 계산 함수와 타입은 `*.ts`로 분리해 렌더링 없이 테스트한다. 기능 스타일은 해당 기능 디렉터리에 두고 app에서 순서를 명시한다.
- 새 파일은 기존 책임에 맞춰 배치한다. 독립적인 책임이나 여러 파일이 함께 변경되는 단위가 생기면 하위 폴더로 분리한다. Go 하위 디렉터리는 별도 패키지이므로 공개할 최소 API와 의존 방향을 먼저 정한다.

## 변경 예시

포트폴리오 지표를 추가한다면 저장이 필요한 값은 `internal/platform/store/sql/`의 새 마이그레이션에 둔다. API 조회는 `internal/portfolio`, 통화 계산은 `web/src/features/portfolio/currency.ts`, 표시 코드는 같은 기능의 TSX에 둔다. 다른 화면에서도 사용하는 계산만 공통 모듈로 옮긴다.

새 공급자는 `internal/collection`에 공급자별 파일과 단위 테스트를 추가한다. 기존 요청·작업 관리 함수를 재사용하고 `scheduler.go`에서 등록한다. 노트북이 꺼진 동안의 미처리 범위는 DB에 기록된 작업 상태로 판단한다.

## 빌드와 검증

1. `npm ci` 후 `npm run check:architecture`로 소스 배치와 직접 import 방향을 확인한다. 검사는 Go의 `go list`와 TypeScript의 import 분석을 사용한다. 새로운 최상위 기능 경계는 검사와 문서에 함께 반영한다.
2. `npm run build`로 `web/static/`에 app.js, app.css, theme.js를 생성한다. `npm test`는 기능 폴더의 계산 테스트를 실행한다.
3. `go test ./...`, `go vet ./...`, `go build ./cmd/cuevest`를 실행한다. `CUEVEST_TEST_DATABASE`가 없으면 DB 통합 테스트는 건너뛴다. 별도 빈 DB를 지정한 경우 `go test -count=1 ./internal/app`으로 실제 적용과 재적용을 검증한다.
4. Docker는 별도 Node 단계에서 웹을 빌드한 뒤 Go 단계에서 결과를 포함한다. 입력 파일을 옮길 때 `.dockerignore`의 허용 목록과 Dockerfile의 COPY 경로를 확인한다. `docker compose build app`으로 호스트의 빌드 산출물 없이 검증한다.

마이그레이션은 `internal/platform/store/sql/NN.sql`에 순서대로 추가한다. Go 임베드 경로와 DB 기록 키는 계속 `sql/NN.sql`이다. 이미 적용한 파일의 위치를 바꿀 때 이 키가 달라지면 기존 DB에서 같은 변경을 다시 실행할 수 있다.
