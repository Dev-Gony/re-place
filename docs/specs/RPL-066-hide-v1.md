# RPL-066: V1 숨김 (수집 정지, 기능 플래그)

## 상태

- Issue: #186
- Branch: `chore/rpl-066-hide-v1`
- Base: `main@073993d`
- Owner: Dev-Gony
- Status: IN REVIEW
- 계획: `docs/REVAMP_PLAN.md` 7장 0단계

## 문제

V4 개편(사장님 피드백 체험단)으로 방향을 바꿨지만, 서비스는 아직 외부 체험단 정보를 6시간마다 수집해 메인 화면에 보여준다. 새 방향과 맞지 않는 수집 비용과 노출이 계속된다.

## 목표

- 새 외부 수집이 자동으로 일어나지 않는다.
- V1 탐색 화면과 V1 전용 관리자 화면이 기본으로 노출되지 않는다.
- V1 코드와 데이터는 남겨 두고, 필요하면 설정 하나로 다시 켤 수 있다.

## 비목표

- `crawlers/`, `campaigns` 테이블, V1 관련 코드 삭제
- 운영 DB 변경, 운영 환경변수 변경
- V2 찜·내 체험단·일정·정산, V3 블로그 분석 변경
- 약관·개인정보처리방침 개정 (RPL-071)

## 사용자 흐름

1. 사용자가 `/`에 들어오면 V4 소개와 "준비 중" 안내, 지금 쓸 수 있는 기능(내 체험단·일정·블로그 분석) 링크를 본다.
2. 상단·하단 메뉴의 첫 항목은 "탐색" 대신 "홈"이다.
3. 관리자 권한이 있어도 V1 캠페인 노출 관리자(`/admin/campaigns`)는 V1이 켜져 있을 때만 열린다.

## 요구사항

### 기능

- [x] `collect-campaigns.yml`의 schedule·push 트리거 제거 (수동 실행만 남김, 실행은 별도 승인)
- [x] `assaview-live-probe.yml`이 PR에서 외부 사이트를 호출하지 않도록 수동 실행만 남김
- [x] `lib/site-config.ts`의 `isV1DiscoveryEnabled()`: `V1_DISCOVERY_ENABLED === "true"`일 때만 V1 표시 (미설정이면 숨김)
- [x] `/`는 V1이 숨겨져 있으면 DB 조회 없이 V4 안내 화면을 반환
- [x] V1 캠페인 노출 관리자는 기존 플래그와 V1 플래그가 모두 켜져야 열림 (페이지·API·메뉴 진입점 공통)
- [x] 서비스 이름을 `SERVICE_NAME` 상수 한곳으로 모음 (layout 메타데이터, manifest, OG 이미지, 헤더, 안내 화면)
- [x] 사이트 공통 메타데이터에서 다른 플랫폼 이름 제거
- [x] 숨기기 전 커밋(`073993d`)에 `v1-aggregator` 태그 (이 환경에서 태그 push가 막혀 Gony가 직접 생성)
- [x] README, `docs/README.md`, `AGENTS.md` 제품 방향 갱신

### 데이터 / API

- [x] 기존 데이터 계약 영향 없음 (`campaigns`, `platform_sources` 그대로)
- [x] DB migration 없음
- [x] 외부 API / 비용: 자동 수집이 멈춰 GitHub Actions 실행과 외부 요청이 줄어듦
- [x] 인증 / 권한: V1 관리자 진입 조건이 더 엄격해짐 (기본 닫힘)

### UI / UX

- [x] V4 안내 화면은 DB를 읽지 않아 loading / error 상태가 없음
- [x] desktop / mobile 반응형 확인 (로컬 production 빌드 스크린샷)
- [x] 문구 원칙: 다른 회사·플랫폼 지칭 없음, 방문자 수·상위 노출 약속 없음
- [x] 실제 확인 불가능한 데이터 생성 없음

## 구현 계획

1. 워크플로 트리거 정리
2. 기능 플래그와 서비스 이름 상수 추가
3. 메인 화면 분기, V1 관리자 조건 강화, 메뉴 이름 변경
4. 메타데이터·README·docs 갱신
5. 테스트 추가 (`test/rpl-066-hide-v1.test.cjs`)

## 테스트

- `test/rpl-066-hide-v1.test.cjs`: 수집 워크플로에 자동 트리거 없음, 플래그 기본 닫힘, DB 조회 전 분기, V1 관리자 조건, V1 코드 보존, 서비스 이름 상수 사용, 금지 문구 없음
- `test/admin-campaign-visibility.test.cjs`: V1이 꺼져 있으면 관리자 플래그가 켜져도 닫힘
- `test/launch-readiness.test.cjs`: 공통 메타데이터에 플랫폼 이름 없음

## 위험 / 롤백

- 운영에서 V1을 다시 보여야 하면 `V1_DISCOVERY_ENABLED=true`를 설정한다 (환경변수 변경이므로 승인 필요).
- 수집 재개는 `collect-campaigns.yml`에 schedule을 되돌리는 PR로 한다 (수집 대상 확대가 아니어도 별도 승인).
- `campaigns` 데이터는 갱신되지 않으므로 시간이 지나면 모두 마감 상태가 된다. 다시 켤 때 수집을 먼저 돌려야 한다.
- 찜 목록에 남은 V1 캠페인은 그대로 보인다 (V2 기능 유지).

## 완료 조건

- [x] 새 수집 없음 (자동 트리거 제거)
- [x] V1 경로가 노출되지 않음 (`/` 분기, V1 관리자 닫힘)
- [ ] 기존 CI 통과 (PR에서 확인)
- [ ] `v1-aggregator` 태그 생성 (Gony)
