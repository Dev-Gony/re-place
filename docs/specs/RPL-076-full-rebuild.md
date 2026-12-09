# RPL-076: 랜딩을 뺀 모든 화면 구조·UX 새로 만들기

## 상태

- Branch: `claude/project-thread-pc7hhw`
- Owner: Dev-Gony
- Status: IN PROGRESS (블로거 묶음 먼저, 사장님·관리자 묶음은 다음 PR)

## 왜

Gony(2026-12-09): 랜딩만 새 디자인이고 나머지는 옛 틀(흰 로딩 카드, V2 표·필터 칩·서랍)을 영수증 색만 입혀 둔 상태였다.
"다 갈아엎으라고." 색을 바꾸는 것이 아니라 화면 구조와 흐름을 새로 짠다.

## 공통 뼈대 (`app/screens.css`, `app/ui/receipt-ui.tsx`)

- 화면 제목(ScreenHead) → 요약 띠(Counts) → 주소에 남는 탭(LinkTabs) → 일하는 종이(rc-sheet)
- 종이 안은 줄(rc-line)과 입력칸(rc-field)만 쓴다. 옛 `v4-card`, `v4-form`, `verification-button`, `state-page`를 쓰지 않는다.
- 페이지가 넘어갈 때는 영수증이 뽑히는 로딩(ReceiptLoading). 404·오류·오프라인도 같은 종이.
- 브라우저 확인창(window.confirm) 대신 같은 자리에서 두 번 누르는 확인.

## 블로거 묶음 (이번 PR)

- [x] `/my`: 지금 할 일(내 차례인 신청 + 7일 안 내 일정) · 반영 소식 · 신청 카드(진행 막대, 다음 할 일 한 줄). 진행 중/끝난 것/전체 탭.
- [x] `/calendar`: 일정 탭(밀린 일·오늘·내일·이번 주·그 뒤, 선정된 체험단 방문 마감 자동 포함, 일정 적기) + 받은 것 기록 탭(제공 가치·현금·합계, 공개 캠페인 금액은 참고로만).
- [x] `/my/notifications`: 서버에서 그린 소식 줄, 읽음 버튼만 클라이언트.
- [x] `/campaigns/[id]`: 체험단 영수증 + "내 진행"(신청→선정→글 제출→의견 전달) 한 장. 지금 단계의 입력만 보인다. 점수는 1~5 누르는 칸.
- [x] `/blog-analysis`: 블로그 인증 / 블로그 점검 탭. 인증 코드를 크게, 복사 버튼, 3단계 안내, 인증 영수증.
- [x] 옛 V2 화면 삭제: my-workspace, my-campaign-board, content-deadline-board, settlement-section, month-calendar, favorite-list, my-overview, calendar-workspace. API·DB·lib은 그대로 둔다.

## 다음 PR

- `/owner` 콘솔: 오늘 / 체험단(신청자·진행·리포트) / 새 체험단(단계별) / 가게
- `/admin/stores`, `/admin/campaigns`, `/terms`, `/privacy`

## 테스트

- `test/rpl-076-blogger-rebuild.test.cjs`, `test/dom/schedule-book.test.tsx`
- 옛 화면을 검사하던 소스 테스트는 같은 보장을 새 화면 기준으로 다시 썼다(잠금, 실패 시 상태 유지, 공용 클라이언트, 공개 금액은 참고값).
  삭제한 기능(찜 목록, 월 달력 격자, 대시보드 요약, 서랍)만 검사하던 파일은 지웠다: content-deadline-board, month-calendar, my-overview, my-workspace-ui, dom/favorite-list, dom/my-workspace-record-create.
- 로컬 스크린샷: `/my`(데스크톱·모바일), `/calendar`, `/calendar?tab=money`, `/campaigns/1`, `/blog-analysis`, `/my/notifications`, 404
