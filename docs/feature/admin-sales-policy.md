# 관리자 판매 정책 1차 — 정류장 번호 표시, 판매 조건, 대행사·판매자 유형, 수수료 요율

백엔드(reservation 저장소) 작업 ST-2, CT-2, CM-3, CM-6에 맞춘 관리자 화면이다. 백엔드 API가 머지되기 전에 만들어 `npm run gen:api`를 쓰지 못했고, 응답·요청 타입은 백엔드가 확정해 알려 준 계약(아래)에 맞춰 직접 정의했다. 백엔드가 머지되면 `npm run gen:api` 결과와 비교한다.

정책 값(할인율·요율·보너스·해지 조건)과 대행사 이름은 관리자가 화면에서 입력한다. 저장소가 공개 상태이므로 코드·문서·테스트에 실제 값을 넣지 않는다. 테스트는 눈에 띄는 더미 값만 쓴다.

## 화면

| 화면 | 경로 | 조회 | 등록·수정·삭제 | 코드 |
| --- | --- | --- | --- | --- |
| 판매 조건 | `/manager/sales/pricing` | `ADMIN_MASTER` | `ADMIN_MASTER` | `components/manager/sales/PricingPolicyManager.tsx` |
| 대행사 | `/manager/sales/agency` | `ADMIN_MASTER`·`ADMIN_DEVELOPER` | 같음 | `components/manager/sales/SalesAgencyManager.tsx` |
| 판매자 유형(등록·마지막 기간 취소) | `/manager/sales/seller-type` | `ADMIN_MASTER`·`ADMIN_DEVELOPER` | 같음 | `components/manager/sales/SellerTypeManager.tsx` |
| 수수료 요율(요율표·할증 자치구·대행사 요율) | `/manager/sales/commission-rate` | `ADMIN_MASTER`·`ADMIN_DEVELOPER` | `ADMIN_MASTER` | `components/manager/sales/CommissionRateManager.tsx` |

모두 `MANAGE` 권한이 필요하다. 메뉴와 화면 가드(`NavItemGuard`)는 `constants/navigation.ts`의 `*_NAV` 상수 하나를 같이 쓰고, 수수료 요율 등록 버튼은 `COMMISSION_RATE_EDITORS`로 가린다.

정류장 번호 표시(ST-2)는 정류장 관리 목록·상세·등록, 단가 관리, 계약 등록의 정류장 검색, 일반 예약의 정류장 선택에 반영했다. 사람이 보는 번호는 `arsNo`, 9자리 `stopId`는 보조 정보다(`components/common/StopNumber.tsx`). 지도 마커 응답에는 `arsNo`가 없어 지도 영역 목록은 9자리 ID만 보여 준다.

## 검증 규칙(프론트, 백엔드와 같은 범위)

- 판매 조건: 적용 시작일은 내일(KST) 이후. 납부 방식마다 할인 구간 1~20개, 첫 구간은 정류장 1개부터, 정류장 수는 엄격한 오름차순, 할인율 0~100·소수 둘째 자리까지. 보너스 0~12개월, 혜택 개월 1 ≤ 최소 ≤ 최대 ≤ 120, 단기 할증 월액은 0 이상 원 단위, 할증 상한 0~120개월, 연간 무료 시안 변경 0~100회, 해지 통보 0~365일, 해지월 이후 청구 0~12개월. 할증 월액이 0보다 크면 할증 상한 개월 < 혜택 최소 개월이어야 한다(할증 개월과 혜택 개월이 겹치지 않게, 백엔드 400 `C0027`). 서버가 `C0027`로 거절하면 그 문구를 할증 적용 개월 칸에 단다.
- 요율표·할증 자치구·대행사 요율: 적용 시작일은 이번 달 1일(KST) 이후(백엔드 400 `A0040`). 이번 달 안의 지난 날짜도 받는다(요율은 판매월이 끝난 뒤 정산 때 고정되므로 막는 것은 지난달 이전 소급이다). 비율 0~100·소수 둘째 자리까지. 급여형만 낮은 요율 개수(0~1000)·낮은 요율·할증 자치구 포함 여부를 보낸다(인센티브형은 세 칸을 null로).
- 할증 자치구: 줄마다 시/도·자치구(각 50자 이하), 같은 자치구 중복 불가, 최대 100줄, 빈 목록 허용(그날부터 할증 없음).
- 판매자 유형: 시작일은 이번 달 1일(KST) 이후이고 마지막 기간의 시작일(끝난 기간이면 종료일)보다 뒤. 사유 선택(500자).
- 판매자 유형 취소: 마지막 기간(시작일이 가장 늦은 기간)만, 시작일이 이번 달 1일(KST) 이후일 때만(백엔드 409 `A0045`·`A0046`). 화면은 마지막 기간 행에만 취소 버튼을 두고, 하한 전에 시작한 마지막 기간은 "취소 불가"로 보여 준다. 취소하면 그 기간을 넣을 때 자동으로 끝난 이전 기간의 종료일이 다시 비워진다(응답 `reopened`).
- 정류장 수기 등록: `stopId`는 9자리 숫자, `arsNo`는 비우거나 5자리 숫자.

구현: `lib/sales/validation.ts`(입력 검증, 적용 시작일 하한·안내 `earliestEffectiveFrom`·`sellerTypeEarliest`·`effectiveFromHint`, 취소 조건 `sellerTypeCancelBlock`), `lib/api/stop-model.ts`. 화면은 오늘(KST)만 넘기고 날짜·문구를 직접 만들지 않는다. 테스트: `lib/**/*.test.mjs`.

## 쓰는 API

목록 응답은 모두 페이지 봉투 없는 배열(`ApiResponse<T[]>`)이다. 날짜는 `yyyy-MM-dd`, 비율·금액은 BigDecimal(number, 문자열로 와도 숫자로 바꾼다). 등록·수정 뒤에는 목록을 다시 조회한다.

| 영역 | 서비스 | 경로 |
| --- | --- | --- |
| 정류장 | `lib/api/stop.ts`, `lib/api/admin/stop.ts` | `GET /api/v1/stop`, `GET /api/v1/admin/stop`, `POST /api/v1/admin/stop/simple` (`nodeId` 삭제, `arsNo` 추가) |
| 판매 조건 | `lib/api/admin/pricing-policy.ts` | `GET·POST /api/v1/admin/contract/pricing-policies`, `DELETE .../{policyId}` |
| 대행사 | `lib/api/admin/sales.ts` | `GET·POST /api/v1/admin/sales/agency`, `PUT .../{agencyId}` |
| 판매자 유형 | `lib/api/admin/sales.ts` | `GET·POST /api/v1/admin/sales/seller/{memberId}/type`, `DELETE .../type/{periodId}`(취소, 응답 `{cancelled, reopened?}`) |
| 요율표 | `lib/api/admin/commission-rate.ts` | `GET·POST /api/v1/admin/commission/rate-table` |
| 할증 자치구 | `lib/api/admin/commission-rate.ts` | `GET·POST /api/v1/admin/commission/premium-district` |
| 대행사 요율 | `lib/api/admin/commission-rate.ts` | `GET·POST /api/v1/admin/commission/agency/{agencyId}/rate` |

응답 원형과 변환은 `lib/api/stop-model.ts`(`BusStopResponseRaw`)와 `lib/api/sales-model.ts`(`*Raw`, `to*`)에 있다. 판매 조건 응답의 `state`(`SCHEDULED`·`CURRENT`·`SUPERSEDED`)를 상태 배지와 삭제 버튼에 쓴다. 서버 상태가 하나라도 있으면 모두 서버 값을 쓰고 하나도 없을 때만 계산한다(판마다 섞지 않는다, `resolveVersionStatuses`). 삭제 버튼은 `canDeletePricingPolicy`가 정한다. 응답에서 필수 숫자·목록·납부 방식이 빠지면 0이나 빈 목록으로 채우지 않고 조회 실패로 보여 준다(`requireNumber`·`requireList`). 요율표·할증 자치구·대행사 요율 응답의 `revision`(같은 시작일 안의 등록 순번, 1부터)으로 정렬하고, 같은 시작일이면 `revision`이 가장 큰 판을 적용 중으로 본다(백엔드와 같이 등록 시각으로 정하지 않는다). 2 이상이면 목록에 "n번째 등록"으로 보여 준다.

서버는 NON_NULL이라 값이 없는 칸(끝나지 않은 기간의 `effectiveTo`, 다시 연 기간이 없는 취소 응답의 `reopened`)은 JSON에서 빠진다. 응답 원형은 이런 칸을 선택 칸으로 둔다.

관리자 회원 검색은 기존 `GET /api/v1/admin/admins/search?status=ACTIVE`를 쓴다. `GET /api/v1/admin/commission/rate-table/effective`는 이 화면에서 쓰지 않는다.

## 남은 확인

- 할증 자치구 키(`sidoCode`·`sigunguCode`)의 값 형식은 정류장 등급표 작업에서 정한다. 그때까지 자유 문자열로 입력받는다.
- 기존 `정산 관리`(`/manager/commission`)의 영업사원 기본율 화면은 CM-7에서 백엔드 API가 빠질 때 함께 정리한다.
- 같은 시작일의 미래 판이 둘 이상이면 모두 "적용 예정"으로 보인다. `revision`으로 가장 큰 판만 적용 예정, 나머지를 "정정됨"으로 나눌 수 있다(리뷰 R6, 이번 범위 밖).
- 지도 마커 응답(`AdminStopMarkerResponse`)에 `arsNo`가 없어 지도 모드는 9자리 ID만 보여 준다(F7, 백엔드 작업 뒤).
