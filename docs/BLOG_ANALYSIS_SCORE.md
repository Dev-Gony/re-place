# V3 블로그 분석 지표 계약

RPL-028은 V3 첫 단계다. 목적은 경쟁 서비스의 등급 이름을 복제하는 것이 아니라, **어떤 관측값이 어떤 방식으로 점수에 기여했는지 설명 가능한 분석 기반**을 만드는 것이다.

## 제품 원칙

- Re:Place 점수는 네이버 공식 지수가 아니다.
- 검색 상위 노출이나 광고 성과를 보장하지 않는다.
- 확인하지 못한 데이터는 0점으로 간주하지 않는다.
- 최종 score와 별개로 coverage와 confidence를 표시한다.
- 오래된 historical grade는 참고 정보이며 현재 score에 합산하지 않는다.
- source와 observedAt 없는 값은 live adapter에서 분석 신호로 채택하지 않는다.

## 입력 신호

| 차원 | 신호 | 현재 엔진 의미 |
|---|---|---|
| 활동성 | 최근 30일 발행 수 | 12건/30일을 100점 상한으로 정규화 |
| 활동성 | 마지막 발행 경과일 | 하루 4점씩 감소, 25일 이상이면 0점 |
| 검색 관측 | 관측 검색어 중 노출 확인 수 | visible / observed 비율 |
| 주제 일관성 | topicConcentration | 0~1 비율 |
| 독자 반응 | returningAudienceRatio | 관측 가능한 0~1 비율 |
| 콘텐츠 | recentPostCompleteness | 최근 글 구조 충실도 0~1 비율 |

초기 가중치:
- activity 24%
- visibility 24%
- consistency 18%
- audience 16%
- content 18%

가중치는 실사용 데이터와 사용자 가치 검증 전에는 제품 가설이다.

## Missing data

dimension의 필수 관측값이 없으면 해당 dimension은 `available=false`, `score=null`이다.

최종 score는 **available dimension의 가중치만 다시 정규화**해서 계산한다. 따라서 수집 실패를 저품질로 오인하지 않는다.

coverage는 전체 가중치 중 실제 계산 가능한 가중치 비율이다.

- LOW: coverage < 45%
- MEDIUM: 45% 이상 75% 미만
- HIGH: 75% 이상

## Band

내부 제품용 band:
- START: 0~34
- GROW: 35~54
- STABLE: 55~74
- STRONG: 75~100

UI에서 이를 네이버의 최적/준최/일반 같은 공식 등급처럼 표현하지 않는다.

## Identity

지원 입력:
- `blog.naver.com/{blogId}`
- `m.blog.naver.com/{blogId}`
- bare `blogId`

결과는 canonical `https://blog.naver.com/{blogId}`로 정규화한다.

## Provenance

각 signal은 다음을 가져야 한다.

- value
- available
- source
- observedAt
- 선택적 note

초기 source enum은:
- naver-blog-public
- naver-search
- naver-datalab
- user-provided
- historical-import
- fixture

## 외부 데이터 어댑터 후속

RPL-028에는 실 NAVER API credential이나 크롤러를 넣지 않는다.

2026년 기준 NAVER Search / Search Trend는 API HUB 이관 흐름을 반영해 후속 adapter를 별도 이슈로 설계한다. 이때 공식 API, 공개 페이지, 사용자 제공 데이터의 이용 조건과 freshness를 각각 기록한다.

## 금지 표현

다음 표현은 검증 전 사용하지 않는다.

- 네이버 공식 지수
- 네이버가 인정한 등급
- 상위 노출 보장
- 검색 1페이지 보장
- 최적/준최 등 네이버 내부 체계로 오인될 수 있는 명칭

## RPL-028 종료 조건

- identity normalize 테스트
- deterministic score 테스트
- missing-data 재정규화 테스트
- empty-data no-score 테스트
- extreme clamp 테스트
- historical reference 비가산 테스트
- TypeScript contract와 runtime engine의 필드 의미 일치
- 기존 CI 전체 통과


## RPL-029 RSS live adapter

첫 live adapter는 공개 RSS만 사용한다.

- RSS URL: `https://rss.blog.naver.com/{blogId}.xml`
- client가 제출한 임의 URL을 fetch하지 않는다.
- normalize된 blogId로 서버에서 RSS URL을 조립한다.
- timeout: 5초
- 최대 응답: 1 MiB
- 최근 evidence: 최대 10 posts
- DB 저장 없음
- API credential 없음

RSS에서 직접 채우는 signal:
- `postsLast30Days`
- `daysSinceLastPost`
- category evidence가 충분할 때 `topicConcentration`

RSS만으로 확정하지 않는 signal:
- `searchVisibleCount`
- `searchObservedCount`
- `returningAudienceRatio`
- `recentPostCompleteness`

category 기반 consistency는 최근 evidence 중 category가 붙은 post가 3개 이상이고 coverage가 60% 이상일 때만 계산한다.

Preview API:

`POST /api/v1/blog-analysis/preview`

이 endpoint는 분석 결과를 저장하지 않고 현재 RSS 관측값을 기존 score engine에 넣어 반환한다.


## RPL-030 공개 분석 UI

사용자 진입 경로:
- `/blog-analysis`
- 데스크톱 헤더의 `블로그 분석`
- 모바일 하단 메뉴의 `분석`

화면은 `POST /api/v1/blog-analysis/preview`를 직접 호출하고 다음을 표시한다.

- 자체 score / band
- coverage
- confidence
- 5개 dimension의 available/미관측 상태
- dimension별 reasons
- 최근 RSS post evidence
- RSS category 관측률
- 분석 시각 / source
- '네이버 공식 지수'가 아니라는 disclaimer

분석 결과는 저장하지 않는다. unavailable dimension은 0점으로 렌더링하지 않는다.


## RPL-031 공개 포스트 구조 신호

RSS로 확인할 수 없던 `recentPostCompleteness`는 최근 공개 포스트 최대 3건의 구조를 제한적으로 관측해 계산한다.

post별 구조 점수:
- 본문 텍스트 800자: 40%
- 문단 5개: 25%
- 이미지 1개: 20%
- 해시태그 2개: 15%

각 항목은 목표값까지 선형 정규화하며 그 이상은 추가 가점을 주지 않는다.

안전 경계:
- RSS link 자체를 fetch하지 않고 blogId/logNo를 검증한다.
- 실제 fetch URL은 `https://m.blog.naver.com/{blogId}/{logNo}`로 서버에서 재구성한다.
- 최대 3개 글, 글당 4초 timeout, 2 MiB 응답 상한.
- 일부 post 실패는 전체 RSS 분석 실패로 만들지 않는다.
- 최소 2개 post 구조가 성공한 경우에만 content signal을 available 처리한다.
- 조회수/공감/댓글은 콘텐츠 충실도 점수에 사용하지 않는다.


## RPL-033 NAVER API HUB 검색 관측

검색 관측(visibility)은 사용자가 직접 제공한 검색어만 사용한다. Re:Place가 검색어를 임의 생성해 높은 점수에 유리한 질의를 고르지 않는다.

공식 연결 기준:
- `https://naverapihub.apigw.ntruss.com/search/v1/blog`
- server-only API HUB credentials
- 검색어 최대 5개
- 검색어당 결과 최대 100건
- 요청당 timeout 4초
- 응답 최대 1 MiB

계산:
- `searchObservedCount`: API 응답을 정상 관측한 사용자 검색어 수
- `searchVisibleCount`: 정상 관측 중 target blogId가 결과에 포함된 검색어 수
- 최소 2개 검색어가 정상 관측된 경우에만 visibility를 available 처리한다.
- 일부 검색 실패, credential 미설정, 비로그인 상태, 관측 부족은 0점이 아니라 unavailable이다.
- 외부 API 쿼터 보호를 위해 검색 관측 호출은 로그인 세션이 있는 사용자에게만 실행한다.
- 공개 RSS/포스트 구조 분석 자체는 비로그인 상태에서도 계속 동작한다.

이 신호는 검색 결과에 포함됐는지만 관측한다. 순위 예측, 상위 노출 보장, 검색 성공 가능성 예측에 사용하지 않는다.


## RPL-036 자동 검색 후보 관측

RPL-033의 수동 검색어 입력 방식은 하위 호환 API로 유지하되, 공개 UI에서는 사용자가 검색어를 직접 작성하지 않는다.

자동 후보 생성 원칙:
- 최근 공개 RSS evidence 최대 10개에서 제목과 첫 카테고리를 사용한다.
- HTML/기호, 짧은 토큰, 일반적인 후기성 불용어를 제거한다.
- 제목 전체를 그대로 검색어로 복제하지 않는다.
- 2~3개 핵심 토큰으로 후보를 만들고 중복을 제거한다.
- 최대 5개까지만 NAVER API HUB Blog Search에 전달한다.
- LLM은 사용하지 않는다.
- 자동 후보는 실제 유입 검색어가 아니라 **검색 노출 관측을 위한 추정 후보**다.

API 계약:
- `body.searchQueries`가 명시되면 기존 수동 검색어를 그대로 사용한다.
- `body.searchQueries`가 없으면 RSS evidence에서 자동 후보를 만든다.
- search evidence에 `querySource: auto | user | none`과 `queries`를 포함한다.
- API HUB credential이 없거나 비로그인 상태면 후보만 설명하고 visibility는 계속 미관측으로 유지한다.
- 최소 2개 검색 관측 성공 전에는 visibility를 점수에 포함하지 않는다.

UI에서는 검색 후보 textarea를 제거하고 블로그 ID/URL만 입력받는다. 후보가 생성된 경우 결과 화면에서 후보를 공개하되 검색 순위, 실제 유입 검색어, 상위 노출 보장으로 표현하지 않는다.

## RPL-067 blogger verification reuse

블로거 인증은 RPL-029 RSS adapter의 `fetchNaverBlogRssXml`(5초 timeout, 1MB 제한, redirect 거부, 서버에서 조립한 `https://rss.blog.naver.com/{blogId}.xml`만 호출)을 그대로 쓴다. 인증 확인 1회당 외부 요청은 RSS 1건이며, 글 본문 구조 관측(추가 요청)은 하지 않는다. 인증에 성공하면 같은 RSS 응답으로 계산한 점수·커버리지·signal을 `blog_snapshots`에 저장해 신청자 프로필 카드(RPL-068)에서 재사용한다. 이 저장값도 미관측 signal을 0으로 바꾸지 않는다.
