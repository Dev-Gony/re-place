# Re:Place

**피드백을 원하는 가게 사장님과 인증된 블로거를 무료로 잇는 체험단 서비스**로 개편하고 있습니다(V4). 계획은 [`docs/REVAMP_PLAN.md`](docs/REVAMP_PLAN.md)에 있습니다.

- 사장님이 체험단을 열고, 블로그 RSS로 인증한 블로거가 신청해 방문합니다.
- 블로그 글은 공개하고, 솔직한 개선 의견은 사장님에게만 비공개로 전달합니다.
- 사장님이 의견을 반영하면 의견을 쓴 블로거에게 알립니다.
- 사장님과 블로거 모두 무료입니다.

**Live:** https://re-place.devgony.com/

## 현재 상태 (RPL-066)

- V1(여러 체험단 정보 수집·검색)은 숨겼습니다. 자동 수집 워크플로를 멈췄고, 메인 화면은 `V1_DISCOVERY_ENABLED=true`일 때만 V1 검색을 보여줍니다. 코드와 `campaigns` 데이터는 지우지 않았고 `v1-aggregator` 태그로 남겼습니다.
- V2 개인 기록(내 체험단·일정·정산)과 V3 블로그 분석은 그대로 씁니다.
- 서비스 이름은 아직 정하지 않아 `lib/site-config.ts`의 `SERVICE_NAME` 한곳에서 바꿀 수 있습니다.

---

## V1 기록: 멀티소스 수집·정규화 (보관)

아래는 숨기기 전 V1의 설계 기록입니다. 지금은 운영 수집을 하지 않습니다.

여러 체험단 플랫폼의 캠페인 정보를 한곳에서 검색하기 위해 만든 **멀티소스 데이터 수집·정규화 서비스**였습니다.

플랫폼마다 데이터 제공 방식이 다르기 때문에 하나의 크롤링 방식에 맞추지 않고, 각 사이트 구조에 맞는 Collector를 구성한 뒤 공통 Campaign 모델로 정규화합니다.

## Architecture

```text
Platform Collectors
        |
        v
Normalize Campaign Data
        |
        v
Neon PostgreSQL
        |
        v
Next.js App Router
        |
        v
Unified Campaign Search
```

## Production Collection

RPL-066 직전 운영 배치 및 정책 상태(현재 자동 수집은 멈춤):

| Platform | Status |
| --- | --- |
| 리뷰노트 | Blocked by source policy |
| 디너의여왕 | Active |
| 미블 | Active |
| 리뷰플레이스 | Active |
| 리뷰어스 | Active |
| 레뷰 | Temporarily excluded |
| 강남맛집 | Temporarily excluded |
| 포블로그 | Temporarily excluded |

운영 대상 Collector 중 하나라도 실패하면 배치가 실패하도록 구성해 조용히 데이터가 끊기는 상황을 줄였습니다. 외부 소스 이용 범위는 `docs/SOURCE_USAGE_REGISTER.md`에서 관리합니다.

## What Is Implemented

### Data collection

- 플랫폼별 독립 Collector
- HTTP / HTML / Next.js 데이터 구조에 맞춘 수집 전략
- 공통 `Campaign` 모델 정규화
- 지역 / 캠페인 유형 / 마감일 / 리워드 메타데이터 정규화
- GitHub Actions 기반 6시간 주기 자동 수집
- 플랫폼별 실패 감지 및 Batch failure propagation

### Data storage

- Neon PostgreSQL
- `campaigns` / `platform_sources` 테이블
- `(platform, source_campaign_id)` 기준 Unique + Upsert
- 반복 수집 시 동일 캠페인 갱신
- 검색 / 정렬용 인덱스
- Python crawler는 `psycopg`, Next.js는 `pg` 기반 연결

### Frontend

- Next.js App Router
- 키워드 검색
- 지역 / 플랫폼 / 매체 / 캠페인 유형 필터
- 리워드 조건 필터
- 최신순 / 마감임박순 정렬
- 서버 페이지네이션
- 즉시 반영 필터와 모바일 overflow 대응
- Neon Auth 로그인
- 사용자별 찜 / 내 체험단 / 수동 등록 / 상태 관리
- 개인정보처리방침 / 이용약관 / SEO metadata
- Vercel Analytics / Speed Insights

## Reliability Decisions

### Failure isolation

한 플랫폼의 인증이나 구조 변경이 전체 운영을 멈추지 않도록, 문제가 있는 Collector는 운영 배치에서 분리하고 정상 동작하는 소스는 계속 수집합니다.

### Duplicate prevention

플랫폼 원본 ID를 공통 키로 사용하고 Unique Constraint + Upsert로 반복 수집 시 중복 적재를 방지합니다.

### Database migration

초기 Supabase 기반 데이터 경로를 Neon PostgreSQL로 이전했습니다.

이전 과정에서 단순 연결 문자열만 바꾸지 않고 다음 경로를 함께 검증했습니다.

- crawler write
- frontend read
- GitHub Actions secret
- SQL parameter format
- connection pool
- database health check

## Tech Stack

### Web

- Next.js 16
- React 19
- TypeScript
- Tailwind CSS
- Vercel

### Data / Collection

- Python
- Neon PostgreSQL
- psycopg
- pg
- requests
- BeautifulSoup4
- GitHub Actions

## Run Locally

Frontend:

```bash
npm install
npm run dev
```

Crawler:

```bash
pip install -r requirements.txt
python crawlers/run_all.py
```

필수 환경변수:

```env
DATABASE_URL=...
```

## V1 Status (RPL-066 이전)

V1에서 구현했던 핵심 흐름:

- 4개 플랫폼 운영 수집
- 공통 데이터 모델 및 Upsert
- 중복 방지
- 검색 / 필터 / 정렬 / 페이지네이션
- 6시간 주기 자동 수집
- 플랫폼 장애 감지
- Neon PostgreSQL 기반 운영 데이터 경로
- Next.js 웹서비스 배포
- 사용자별 개인 데이터 소유권 경계
- 런칭용 SEO / 정책 / 오류·로딩 상태

현재 새 Production 배포는 Vercel Hobby build-rate 제한의 영향을 받을 수 있습니다. 제한 해제 후 최신 main commit을 Production에서 최종 검증합니다.

## Why This Project Matters

이 프로젝트의 핵심은 단순 크롤링이 아니라 서로 다른 외부 서비스 구조를 분석해 하나의 데이터 흐름으로 통합한 것입니다.

```text
source analysis
-> collection strategy
-> normalization
-> deduplication
-> database
-> search UI
-> scheduled operation
```
