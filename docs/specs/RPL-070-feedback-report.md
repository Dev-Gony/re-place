# RPL-070: 피드백 리포트, 개선 기록, 반영 알림, eval

## 상태

- Issue: #195
- Branch: `feat/rpl-070-feedback-report`
- Base: `main@5e64eee`
- Owner: Dev-Gony
- Status: DONE (PR #196, `1b55e16`, 마이그레이션 운영 적용)
- 계획: `docs/REVAMP_PLAN.md` 7장 4단계

## 문제

사장님은 피드백 원문(RPL-069)을 받지만, 여러 블로거 의견을 정리하고 무엇을 고쳤는지 기록하고 알려 줄 방법이 없다.

## 결정

- LLM 제공사·모델은 정하지 않는다 (Gony, 2026-12-08). 제공사 중립 어댑터, fixture 기반 테스트, 30건 eval까지만 만든다. 등록된 제공사가 없으므로 운영에서는 리포트 생성이 `NOT_CONFIGURED`로 꺼져 있고, 피드백은 어디에도 보내지 않는다.

## 목표

- 마감한 체험단의 열린 피드백으로 리포트를 만든다. 모든 문장에 근거 피드백 ID가 있다.
- 사장님이 개선할 점을 개선 기록에 넣고, 반영 완료를 누르면 근거 피드백을 쓴 블로거에게 앱 안 알림이 간다.

## 비목표

- 실제 LLM 호출, API 키, 환경변수 (제공사 결정 뒤 별도 단계. env 변경은 승인 사항)
- PWA 푸시 (앱 안 알림 목록만. 유료 문자 없음)
- 모집글 초안 LLM 버튼

## 설계

- `lib/feedback-report.mjs`
  - 마스킹: 이메일, 링크, 주민번호 형태, 전화번호(+82 포함), 긴 숫자(계좌·카드), "OO씨/OO님" 이름 (사장님·직원님 같은 호칭은 유지)
  - 입력: 열린 피드백의 서술형(좋았던 점, 바꿀 점, 질문 답)만. 블로그 ID·계정 ID 없이 "블로거 A"로. 평가 점수는 보내지 않는다(SQL 집계, RPL-069)
  - 프롬프트 `rpl070-v1`: 근거 ID 필수, 피드백 밖 내용·성과 약속·실명·타 플랫폼 금지, JSON 출력
  - 출력 검사: 근거 ID가 없거나 입력에 없는 ID, 근거 피드백과 내용 단어가 겹치지 않는 문장, 개인정보, 금지 표현(방문자 수, 상위 노출, 공식 지수, 최적·준최, 보장, 매출)은 버리고 개수를 기록. 남은 문장이 없으면 실패
  - 생성 상한: 체험단당 2회, 피드백 40건, 출력 1200 토큰, 항목 8개
- `lib/report-provider.mjs`: 제공사 등록부(현재 비어 있음). `REPORT_LLM_PROVIDER`가 등록된 이름일 때만 제공사를 돌려준다
- `scripts/eval-feedback-report.mjs`: 고정 30세트(`test/fixtures/feedback-report-eval.json`)를 기록된 출력으로 재생. 제공사가 정해지면 같은 세트에 실제 모델을 넣어 같은 지표로 잰다

## 요구사항

### 데이터 / API

- [x] DB migration: `db/migrations/20261208_v4_reports_notifications.sql` (새 테이블 `feedback_reports`, `improvement_actions`, `notifications`, 추가 전용)
- [x] 사장님: `GET/POST /api/v1/owner/campaigns/{id}/report`, `POST /api/v1/owner/reports/{id}/actions`, `PATCH /api/v1/owner/actions/{id}` (`status: done`, 메모 선택)
- [x] 블로거: `GET /api/v1/me/notifications`, `POST /api/v1/me/notifications/{id}/read`
- [x] 권한: 모든 사장님 API는 `stores.owner_user_id = 세션 사용자`를 먼저 묶고, 아니면 404. 알림은 본인 것만. 알림 수신자는 개선 항목이 인용한 피드백의 작성자 중 그 체험단 신청자로 한정
- [x] 리포트 생성 순서: 소유 확인 → 마감 여부 → 제공사 설정 → 상한 → 열린 피드백 읽기 → 호출. 제공사가 없으면 피드백을 읽지도 않는다
- [x] 저장: 리포트에는 검사를 통과한 문장, 근거 ID, 익명 별칭, model, prompt_version, 버린 문장 수만. 원문은 저장하지 않는다

### UI / UX

- [x] `/owner` "글·피드백 보기" 아래 리포트: 준비 중 안내(제공사 없음), 마감 전 안내, 생성·남은 횟수, 문장별 근거 블로거, "개선 기록에 추가", "반영 완료"
- [x] `/my/notifications` 내 피드백 반영 알림 (사장님이 반영한 항목과 날짜), `/my`에 링크

## 테스트

- `test/rpl-070-feedback-report.test.cjs` (15건): 마스킹, 점수 미전송, 출력 검사 5종, model·prompt_version·별칭, 제공사 미등록, eval 30건, 비로그인 401, 남의 리포트·개선·알림 404, 마감·미설정·상한, 열린 피드백만 사용, 근거 ID 제한, 반영 알림 수신자 범위, 마이그레이션, 로그 없음
- eval (`node scripts/eval-feedback-report.mjs`): 30세트, 피드백 109건, 남은 문장 150개 중 근거 없음 0, 개인정보 0, 프롬프트 개인정보 0, 일부러 넣은 오류 33개 모두 제거
- `test/dom/feedback-report.test.tsx` (4건): 근거 블로거 표시와 개선 추가, 반영 완료 메모, 마감 전 안내, 알림 읽음
- 로컬 PostgreSQL 16 통합(CI 아님, 대체 제공사 사용): 모집 중 409 → 제공사 없음 503 → 남의 생성 404(호출 0회) → 생성(나쁜 문장 2개 제거, 프롬프트에 블로그 ID 없음) → 3번째 429 → 남의 조회·개선·완료 404 → 남의 근거 ID 400 → 개선 추가 → 반영 완료와 알림 1건 → 재완료 409 → 근거 블로거만 알림 수신 → 남의 읽음 404

## 미검증

- 실제 LLM 출력 품질 (제공사 미정). 근거 단어 겹침 검사는 휴리스틱이라, 실제 모델로 eval을 다시 돌려 기준을 조정해야 한다
- 로그인 상태 실제 브라우저 화면, Production
