# RPL-067: 역할과 RSS 코드 블로거 인증

## 상태

- Issue: #188
- Branch: `feat/rpl-067-blogger-verification`
- Base: `main@f84a579`
- Owner: Dev-Gony
- Status: IN REVIEW
- 계획: `docs/REVAMP_PLAN.md` 7장 1단계

## 문제

V4에서는 인증된 블로거만 사장님 캠페인에 신청할 수 있어야 한다. 지금은 아무 블로그 ID나 입력할 수 있어서, 그 블로그가 신청자 본인 것인지 확인할 방법이 없다.

## 목표

- 로그인한 사용자가 일회용 코드를 받아 자기 네이버 블로그 공개 글에 넣으면, 서버가 공개 RSS에서 코드를 찾아 블로그 소유를 인증한다.
- 인증에 성공하면 `blogger` 역할을 얻고, 같은 RSS 응답으로 계산한 블로그 분석 스냅샷이 저장된다.
- 블로그 하나는 계정 하나에만 연결된다.

## 비목표

- 캠페인 신청·선정 (RPL-068)
- 사장님 역할 부여와 가게 등록 (RPL-068)
- 관리자 역할 부여 화면
- 인증 해제(revoke) 화면. 스키마에는 `revoked` 상태를 두지만 이번에는 쓰지 않는다.
- 네이버 블로그 외 채널

## 사용자 흐름

1. `/blog-analysis` 상단 "블로그 인증"에서 블로그 주소나 아이디를 입력하고 "코드 받기"를 누른다. 로그인하지 않았으면 로그인 링크를 본다.
2. `RP-XXXXXX` 형식의 코드(24시간 유효)를 받는다.
3. 네이버 블로그 새 글의 제목이나 본문에 코드를 넣고 공개로 발행한다.
4. "글에서 확인"을 누르면 서버가 `https://rss.blog.naver.com/{blogId}.xml`을 한 번 읽어 최근 글의 제목·본문 요약에서 코드를 찾는다.
5. 찾으면 "인증됨"으로 바뀌고 글은 지워도 된다고 안내한다. 못 찾으면 RSS 공개 설정과 발행 여부를 확인하라고 안내한다.

## 요구사항

### 기능

- [x] 코드: `RP-` + 헷갈리는 글자(0/O, 1/I/L)를 뺀 6자, `node:crypto` 난수, 24시간 유효
- [x] 블로그 ID는 기존 `normalizeNaverBlogIdentity`로 정규화한 뒤 소문자로 저장
- [x] 같은 계정·같은 블로그는 열린 요청 1개만 둔다. 유효하면 재사용, 만료되었거나 확인 횟수를 다 쓰면 새 코드로 갱신
- [x] 계정당 유효한 대기 요청 최대 3개
- [x] 다른 계정에 이미 인증된 블로그는 `409 BLOG_ALREADY_LINKED`
- [x] 확인은 요청당 최대 10회, 30초 간격. 외부 요청 전에 횟수를 먼저 센다
- [x] 코드는 RSS `item`의 `title`·`description`에서만 찾는다(채널 제목·설명 무시). 대소문자와 코드 안 공백은 무시
- [x] 인증 성공 시 한 트랜잭션에서 상태 변경, `user_roles`에 `blogger` 추가, `blog_snapshots` 저장
- [x] 동시에 두 계정이 같은 블로그를 인증하면 나중 계정은 unique 위반으로 롤백되고 `409`

### 데이터 / API

- [x] DB migration 필요: `db/migrations/20261208_v4_roles_blogger_verification.sql` (새 테이블 3개만 추가, 기존 테이블 변경 없음)
- [x] API
  - `GET /api/v1/me/blogger-verification`: 내 역할과 열린 인증 요청
  - `POST /api/v1/me/blogger-verification` `{ blog }`: 코드 발급 또는 기존 요청 반환
  - `POST /api/v1/me/blogger-verification/{id}/check`: RSS에서 코드 확인
- [x] 모든 응답 `Cache-Control: private, no-store`
- [x] 외부 API / 비용: 확인 1회당 RSS 1건. 기존 V3 timeout 5초, 1MB 제한, redirect 거부를 그대로 사용(`fetchNaverBlogRssXml`로 분리). 새 외부 사이트 없음
- [x] 인증 / 권한: 소유자는 서버 세션에서만. 다른 계정의 요청 ID는 외부 요청 없이 404

### UI / UX

- [x] 로그인 확인 중 / 비로그인 / 대기 / 인증됨 / 오류 상태
- [x] 모바일에서 입력과 버튼이 줄바꿈
- [x] 실제 확인 불가능한 데이터 생성 금지: 스냅샷의 미관측 signal은 null 유지

## 구현 계획

1. 마이그레이션
2. `lib/naver-blog-rss.mjs`에서 원문 XML 읽기를 `fetchNaverBlogRssXml`로 분리
3. `lib/blogger-verification.mjs` 순수 로직, `lib/blogger-verification-api.ts` 응답 형식
4. API 2개
5. `/blog-analysis` 인증 패널
6. 테스트와 문서(`AUTH_BOUNDARY.md`, `BLOG_ANALYSIS_SCORE.md`)

## 테스트

- `test/rpl-067-blogger-verification.test.cjs`
  - 코드 형식, 블로그 ID 정규화, 코드 찾기(제목·본문·대소문자·공백·채널 무시), 확인 제한, 스냅샷
  - RSS 원문 읽기가 고정 URL·크기 제한을 지킴
  - 메모리 DB로 라우트 실행: 비로그인 401, 본인 블로그 인증 성공과 역할·스냅샷 저장, 남의 블로그는 코드 없음으로 실패, 이미 연결된 블로그 409, 경합 시 409와 롤백, 다른 계정의 요청 404(외부 요청 없음), 30초 제한 429, 재발급 재사용, 대기 3개 제한, 잘못된 입력
  - 마이그레이션 제약 정적 검사
- 로컬 PostgreSQL 16 통합 확인(CI 아님): 마이그레이션 적용, 제약 위반 케이스, 실제 라우트 코드를 실제 DB에 연결해 발급·재사용·404·인증·경합 409·역할·스냅샷 확인

## 위험 / 롤백

- 운영 DB에 마이그레이션을 먼저 적용해야 한다. 적용 전 배포되면 인증 API만 500이 나고 다른 화면에는 영향이 없다.
- 롤백: 새 테이블 3개를 drop하면 된다(다른 테이블이 참조하지 않음). 코드 롤백은 PR revert.
- RSS 비공개 블로그는 인증할 수 없다. 안내 문구로 RSS 공개 설정을 알려준다.
- 네이버 RSS 형식이 바뀌면 코드 찾기가 실패할 수 있다. 실패는 "코드 없음"으로 끝나고 잘못 인증되지는 않는다.

## 완료 조건

- [x] 본인 블로그로 인증 성공
- [x] 남의 blog_id로 실패
- [x] 같은 블로그 중복 연결 거부
- [ ] 기존 CI 통과 (PR에서 확인)
- [ ] 운영 DB 마이그레이션 적용 (Gony 승인 필요)
