# re:place 프로젝트 운영 문서

기준일: 2026-09-29. 원본 제품기획은 같은 날짜의 종합 기획서이며, 이 폴더는 실행 중인 결정과 증거를 기록한다. 이전 종합 기획서 전체를 이번 변경에서 이식한 것은 아니다.

## 현재 작업

- [RPL-001 이슈 #43](https://github.com/Dev-Gony/re-place/issues/43): 운영 기준선 확인, 일부 외부 검증 미완료.
- [운영 기준선·차단 요인·점검 방법](operations/RPL-001_BASELINE.md)
- [개발 순서와 모델/추론 배정](MODEL_EXECUTION_PLAN.md)
- [개발 운영 규칙](../AGENTS.md)
- [브랜치·PR·Spec 운영 규칙](BRANCHING.md)
- [RPL Spec 템플릿](specs/TEMPLATE.md)
- [RPL-037 저장소 운영 Spec](specs/RPL-037-repository-workflow.md)
- [RPL-037 브랜치 감사](operations/RPL-037_BRANCH_AUDIT.md)
- [기존 비용 최적화 기록](COST_OPTIMIZATION.md)
- [기존 수집 플랫폼 후보](platform-candidates.md)
- [Workspace API v1 계약](WORKSPACE_API.md)
- [PWA·모바일 클라이언트 기반](PWA_CLIENT.md)
- [V2 종료 검증 체크리스트](V2_COMPLETION.md)
- [V3 블로그 분석 지표 계약](BLOG_ANALYSIS_SCORE.md)
- **[PRD: 제품 요구사항과 사용성 진단](PRD.md) (2026-12-11, 제품 기준 문서)**
- [V4 개편 계획: 사장님 피드백 체험단](REVAMP_PLAN.md) (진행 중, RPL-066부터)
- [RPL-066 V1 숨김 Spec](specs/RPL-066-hide-v1.md)
- [RPL-067 블로거 인증 Spec](specs/RPL-067-blogger-verification.md)
- [RPL-068 가게·캠페인·신청 Spec](specs/RPL-068-store-campaigns.md)
- [RPL-069 공개 글·비공개 피드백 Spec](specs/RPL-069-private-feedback.md)
- [RPL-070 피드백 리포트·개선 기록·알림 Spec](specs/RPL-070-feedback-report.md)
- [RPL-071 약관·개인정보·후원 Spec](specs/RPL-071-policy-donation.md)
- [전문가 검토 요청 항목](LEGAL_REVIEW.md)

## 제품 단계

| 단계 | 검증할 가치 | 범위 |
|---|---|---|
| V1 (숨김) | 필요한 체험단을 빠르고 정확하게 찾기 | 검증된 주요 소스, 블로그 중심, 원문 연결, 날짜/혜택/지역 품질. RPL-066에서 수집을 멈추고 화면을 기능 플래그로 숨김(`v1-aggregator` 태그) |
| V1.1 | 탐색 결과가 내 업무 기록으로 이어지기 | 인증, 관심 저장, 직접 등록, 원문 스냅샷 |
| V2 | 작성 마감과 미정산을 놓치지 않기 | 달력, 할 일, 제출, 제공 내역과 실제 현금 입금 분리, 웹/앱 동기화 |
| V3 | 운영·작성 품질 개선에 대한 지불 의사 | 이용 가능한 근거 데이터, 설명 가능한 자체 지표, 사용자 승인형 작성 보조 |
| V4 (진행 중) | 피드백을 원하는 사장님과 인증된 블로거를 무료로 연결 | 블로거 RSS 인증, 가게·캠페인·신청·선정, 공개 글과 비공개 피드백, 근거를 단 LLM 개선 리포트, 반영 알림. 결제·수수료 없음, 후원만. [REVAMP_PLAN.md](REVAMP_PLAN.md) |

## 상태 표기

`OBSERVED`는 관측 완료이지 정상 판정이 아니다. `PARTIAL/BLOCKED`는 구현/조사의 일부는 끝났지만 인수 조건이 남은 상태다. 구현, 병합, 배포, 운영 검증 완료를 구분한다.

## 다음 작업

V2는 RPL-027에서 종료 검증까지 완료했다. V3 블로그 분석은 RPL-036까지 진행되어 RSS 기반 지표와 자동 검색 후보 관측 흐름을 갖췄다. 2026-12-08부터 V4 개편을 RPL-066~071 순서로 진행한다(RPL-062~065는 PR #184 CampLedger 작업이 사용). RPL-037부터 모든 신규 작업은 `docs/specs/`의 spec을 먼저 작성하고 short-lived branch + PR + CI + merge + branch delete 흐름을 따른다.
