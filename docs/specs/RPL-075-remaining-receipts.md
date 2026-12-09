# RPL-075: 거스름돈·내 블로그·일정·가게 승인 화면 영수증 적용

## 상태

- Branch: `feat/rpl-075-remaining-receipt`
- Owner: Dev-Gony
- Status: DONE (#204)

## 범위

- [x] `/support`: "거스름돈은 여기에." 동전 세 개(500원, 커피값, 운영비 지원)와 안내 영수증을 둔다. 필수 금액은 0원이다. 기존 안내 문구는 그대로 둔다.
- [x] `/blog-analysis`: "내 블로그"로 보여 준다. 블로그 인증을 먼저 두고, 그다음에 분석을 둔다.
- [x] `/calendar`: "일정·정산" 장부 안에 기존 달력을 넣는다.
- [x] `/admin/stores`: 영수증 페이지로 바꾼다.

## 비목표

- `/admin/campaigns`(V1 숨김 관리)와 약관·개인정보 화면 재디자인
- 후원 링크 주소(`DONATION_URL`) 입력. 아직 Gony에게서 받지 않았다.

## 테스트

- `test/rpl-075-remaining-receipts.test.cjs`
- 로컬 스크린샷: `/support`, `/blog-analysis`, `/calendar`, `/admin/stores`(모바일)
