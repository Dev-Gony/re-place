# RPL-069: 공개 글 URL과 비공개 피드백

## 상태

- Issue: #193
- Branch: `feat/rpl-069-private-feedback`
- Base: `main@576e23d`
- Owner: Dev-Gony
- Status: IN REVIEW
- 계획: `docs/REVAMP_PLAN.md` 7장 3단계

## 문제

선정(RPL-068)까지는 되지만, 블로거가 글을 올렸는지와 사장님이 원하는 솔직한 피드백을 받을 길이 없다.

## 목표

- 선정된 블로거가 공개 글 URL을 제출하면서 경제적 대가 표시를 확인한다.
- 선정된 블로거가 항목별 평가와 좋았던 점·바꿀 점을 비공개로 남긴다.
- 해당 가게 사장님만, 공개 글 URL이 제출된 뒤에 피드백을 본다. 점수는 SQL로 집계한다.

## 비목표

- LLM 리포트, 개선 기록, 반영 알림 (RPL-070)
- 피드백 신고·관리자 처리 화면 (RPL-071 약관과 함께 정리)
- 글 내용 수집·검사. 글 페이지를 읽지 않는다 (새 외부 수집 금지)
- 제출 후 수정 (오타는 다음 단계에서 정정 흐름 검토)
- 방문 처리(`visited`) 화면

## 사용자 흐름

1. 블로거: `/campaigns/{id}`에서 선정 상태면 "공개 글 주소 제출"과 "비공개 피드백" 폼이 보인다. 순서는 자유다.
2. 글 주소: 신청한 블로그의 네이버 블로그 글 주소만 받는다(PC·모바일·PostView 형식). "경제적 대가를 표시했습니다"를 체크해야 제출된다. 저장은 `https://blog.naver.com/{blogId}/{logNo}` 형태로만 한다.
3. 피드백: 맛·품질, 서비스, 가격 대비 만족, 분위기·청결 1~5점(모두 필수), 체험단 질문 답(선택), 좋았던 점·바뀌었으면 하는 점(각 10~1000자). 제출 뒤에는 고칠 수 없다.
4. 글과 피드백이 모두 들어오면 신청은 `completed`, 블로거의 "내 체험단" 기록도 완료가 된다. 글만 들어오면 `posted`.
5. 사장님: `/owner`의 체험단에서 "글·피드백 보기"로 블로거별 글 링크, 제출 상태, 항목별 평균 점수, 열린 피드백을 본다. 글이 없는 피드백은 "제출됨, 글 제출 뒤 열림"으로만 보인다.

## 요구사항

### 기능

- [x] 글 URL: 호스트는 `blog.naver.com`, `m.blog.naver.com`만. 블로그 ID가 신청한 블로그와 다르면 거부. 경제적 대가 표시 확인 필수 (DB 제약으로도 강제)
- [x] 피드백: 평가 4개 정수 1~5, 답은 체험단 질문 수 이하, 서술 2개 10~1000자
- [x] 제출 가능 상태: `selected`, `visited`, `posted`. 글·피드백 각각 1회
- [x] 피드백을 낸 뒤에는 신청 취소 불가
- [x] 상태: 글 → `posted`, 글+피드백 → `completed` (+ V2 기록 `completed`)

### 데이터 / API

- [x] DB migration: `db/migrations/20261208_v4_posts_feedback.sql` (새 테이블 `published_posts`, `private_feedback`, 추가 전용)
- [x] API (모두 `Cache-Control: private, no-store`)
  - 블로거: `POST /api/v1/me/applications/{id}/post`, `POST /api/v1/me/applications/{id}/feedback`, `GET /api/v1/me/applications`에 `post_url`, `feedback_submitted` 추가
  - 사장님: `GET /api/v1/owner/campaigns/{id}/feedback` (질문, 평가 항목, SQL 평균 점수, 참여자별 글·피드백)
- [x] 외부 API / 비용: 없음. 글 페이지를 읽지 않는다
- [x] 인증 / 권한: 본인 신청이 아니면 404. 남의 가게 피드백은 404(블로거·다른 사장님 포함). 글 URL 제출 전 피드백 열은 SQL에서 `null`. 제출 응답과 로그에 피드백 원문 없음

### UI / UX

- [x] `/campaigns/{id}`: 글 주소 폼(대가 표시 체크 전 버튼 비활성), 피드백 폼("사장님만 봅니다", 글 제출 전이면 "글 제출 뒤 열림" 안내)
- [x] `/owner`: 선정자가 있는 체험단에 "글·피드백 보기"
- [x] 문구: 긍정 작성 요구 없음, 플랫폼 지칭·성과 약속 없음

## 테스트

- `test/rpl-069-private-feedback.test.cjs` (16건): 글 URL 파싱(허용·거부 호스트), 블로그 일치·대가 표시, 피드백 검증, 상태 전이, 비로그인 401, 남의 신청 404, 미선정·중복 409, 완료 시 V2 연동, 응답에 원문 없음, 남의 가게 피드백 404, 피드백 열 SQL 게이팅, 피드백 후 취소 불가, 마이그레이션 정적 검사, 로그 없음
- `test/dom/private-feedback.test.tsx` (3건): 대가 표시 체크 전 제출 불가, 피드백 필수 항목과 요청 본문, 사장님 화면 점수·잠김 표시
- 공통 라우트 하네스를 `test/helpers/v4-route-harness.cjs`로 분리(RPL-068 테스트도 사용)
- 로컬 PostgreSQL 16 통합(CI 아님): 선정 전 글 409 → 글 없이 피드백 → 사장님 화면 잠김(열 null, 점수 0건) → 다른 사장님·블로거 404 → 남의 신청에 글 404 → 다른 블로그 400 → 대가 미확인 400 → 피드백 후 취소 409 → PostView 형식 글 제출, `completed`, 정규 URL 저장 → 중복 409 → 사장님 화면 열림, 평균 점수 → V2 기록 완료 → DB 제약이 잘못된 URL 거부

## 미검증

- 로그인 상태 실제 브라우저 화면 (인증 서버 없음, DOM 테스트로 대체)
- Production
