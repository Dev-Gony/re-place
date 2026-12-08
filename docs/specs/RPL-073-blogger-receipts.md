# RPL-073: 블로거 화면 영수증 적용

## 상태

- Branch: `feat/rpl-073-blogger-receipt`
- Base: `main@104d2b5`
- Owner: Dev-Gony
- Status: DONE (#201)
- 앞 단계: RPL-072 (#200)

## 문제

`/my`가 V2 장부(찜, 참여 기록, 일정, 정산)만 보여 주고, 블로거가 실제로 신청한 V4 체험단과 다음 할 일이 보이지 않는다. 찜과 직접 등록이 여전히 화면에 있다.

## 결정

- 찜은 화면에서 빼고, 수동 기록(직접 등록)은 숨긴다. 코드와 데이터는 남긴다 (Gony, 2026-12-08).
- 일정은 남기고, 정산은 일정 옆에 가볍게 둔다 (같은 결정).

## 범위

- [x] `/my`: 내 신청을 영수증으로 보여 준다. 단계는 신청, 선정, 글 제출, 의견 전달, 반영이다. 지금 할 일은 한 줄로 보여 주고, 반영되면 "반영 완료" 도장을 찍는다.
- [x] `/my` 아래 "일정·정산 장부": 기존 장부를 그대로 쓴다. `SHOW_FAVORITES`, `SHOW_MANUAL_RECORDS` 두 값은 false로 둔다.
- [x] `lib/my-application-data.ts`: 내 신청 목록을 읽는다. 항상 본인 id로 거르고, 반영된 개선 건수도 함께 센다.
- [x] `/campaigns/[id]`: 영수증 상세 화면. 신청, 글 제출, 의견 양식은 그대로 둔다.
- [x] `/my/notifications`: "반영 소식"
- [x] `.rc-page` 안의 공용 V4 카드, 양식, 버튼에 영수증 모양을 입힌다. 사장님 화면(RPL-074)도 이 모양을 함께 쓴다.

## 비목표

- 내 블로그(`/blog-analysis`) 화면 재디자인: RPL-075
- 장부 내부 표의 재디자인

## 테스트

- `test/rpl-073-blogger-receipts.test.cjs`
- 로컬 스크린샷: `/my`(데스크톱, 모바일), `/campaigns/2`, `/my/notifications`
