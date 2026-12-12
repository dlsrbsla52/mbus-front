# 관리자 판매 정책 1차 — 정류장 번호 표시, 판매 조건, 대행사·판매자 유형, 수수료 요율

백엔드(reservation 저장소) 작업 ST-2, CT-2, CM-3, CM-6에 맞춘 관리자 화면이다. 처음에는 백엔드 API가 머지되기 전이라 응답·요청 타입을 손으로 정의했고, 머지 뒤 `npm run gen:api`로 만든 타입(`lib/api/generated/bus.ts`)의 별칭으로 바꿨다.

정책 값(할인율·요율·보너스·해지 조건)과 대행사 이름은 관리자가 화면에서 입력한다. 저장소가 공개 상태이므로 코드·문서·테스트에 실제 값을 넣지 않는다. 테스트는 눈에 띄는 더미 값만 쓴다.

## 화면

| 화면 | 경로 | 조회 | 등록·수정·삭제 | 코드 |
| --- | --- | --- | --- | --- |
| 개요(기준일 적용 값·적용 예정 판) | `/manager/sales` | `ADMIN_MASTER`·`ADMIN_DEVELOPER`(판매 조건 영역은 `ADMIN_MASTER`) | 링크로 각 화면 등록 드로어 | `components/manager/sales/overview/` |
| 판매 조건 | `/manager/sales/pricing` | `ADMIN_MASTER` | `ADMIN_MASTER` | `components/manager/sales/pricing/` |
| 수수료 요율(요율표·할증 자치구, 묶음 등록 드로어) | `/manager/sales/commission-rate` | `ADMIN_MASTER`·`ADMIN_DEVELOPER` | `ADMIN_MASTER` | `components/manager/sales/commission/` |
| 대행사(목록, 상세 드로어: 정보·현재 요율·요율 이력·새 요율) | `/manager/sales/agency` | `ADMIN_MASTER`·`ADMIN_DEVELOPER` | 정보는 같음, 요율 등록은 `ADMIN_MASTER` | `components/manager/sales/agency/` |
| 판매자 유형(판매자 목록, 행에서 기간 추가·마지막 기간 취소) | `/manager/sales/seller-type` | `ADMIN_MASTER`·`ADMIN_DEVELOPER` | 같음 | `components/manager/sales/seller/` |

모두 `MANAGE` 권한이 필요하다. 메뉴·화면 가드(`components/manager/NavItemGuard.tsx`)·화면 안 판단은 `constants/navigation.ts`의 `*_NAV` 상수를 `canAccessNavItem`으로 같이 확인하고, 요율 등록 버튼은 `COMMISSION_RATE_EDIT`로 가린다.

판 등록(판매 조건·요율표·할증 자치구·대행사 요율)은 오른쪽 드로어에서 입력 → 등록 전 확인 → 등록 순으로 한다. 요율표 두 유형과 할증 자치구는 드로어 하나에서 영역마다 "이 판 등록"을 켜 같은 시작일·사유로 함께 등록한다(모두 저장되거나 하나도 저장되지 않음, 하나만 켜면 단건과 같다). 확인 단계는 새 시작일에 적용되던 판(없으면 가장 최근 판)과 견줘 바뀌는 값만 강조하고 판 규칙을 알린다. 판 목록은 타임라인(시작일이 늦은 판이 위, 적용 중 강조, 같은 시작일 앞 등록은 "정정됨")으로 보인다. 화면 규칙은 DESIGN.md "판매 정책" 절에 있다.

정류장 번호 표시(ST-2)는 정류장 관리 목록·상세·등록, 단가 관리, 계약 등록의 정류장 검색, 일반 예약의 정류장 선택에 반영했다. 사람이 보는 번호는 `arsNo`, 9자리 `stopId`는 보조 정보다(`components/common/StopNumber.tsx`). 지도 마커 응답에는 `arsNo`가 없어 지도 영역 목록은 9자리 ID만 보여 준다.

## 검증 규칙(프론트, 백엔드와 같은 범위)

- 판매 조건: 적용 시작일은 내일(KST) 이후. 납부 방식마다 할인 구간 1~20개, 첫 구간은 정류장 1개부터, 정류장 수는 엄격한 오름차순, 할인율 0~100·소수 둘째 자리까지. 보너스 0~12개월, 혜택 개월 1 ≤ 최소 ≤ 최대 ≤ 120, 단기 할증 월액은 0 이상 원 단위, 할증 상한 0~120개월, 연간 무료 시안 변경 0~100회, 해지 통보 0~365일, 해지월 이후 청구 0~12개월. 할증 월액이 0보다 크면 할증 상한 개월 < 혜택 최소 개월이어야 한다(할증 개월과 혜택 개월이 겹치지 않게, 백엔드 400 `C0027`). 서버가 `C0027`로 거절하면 그 문구를 할증 적용 개월 칸에 단다.
- 요율표·할증 자치구·대행사 요율: 적용 시작일은 이번 달 1일(KST) 이후(백엔드 400 `A0040`). 이번 달 안의 지난 날짜도 받는다(요율은 판매월이 끝난 뒤 정산 때 고정되므로 막는 것은 지난달 이전 소급이다). 비율 0~100·소수 둘째 자리까지. 급여형만 낮은 요율 개수(0~1000)·낮은 요율·할증 자치구 포함 여부를 보낸다(인센티브형은 세 칸을 보내지 않는다).
- 요율 판 묶음: 영역을 하나 이상 켜야 다음으로 간다(백엔드 400 `A0047`을 먼저 막는다). 켠 영역만 확인하고 보내며, 끈 영역은 요청에서 칸을 뺀다. 등록 실패는 칸에 단다: `A0040` 시작일, `A0041` 급여형 낮은 요율 개수, `A0042` 인센티브형 기본 요율, `A0043`·`A0048` 자치구 표, 400 `00260`의 `errors[].field`(예: `incentive.baseRate`, `premiumDistricts[0].sigunguCode`)는 해당 칸(`lib/sales/policy-errors.ts`).
- 할증 자치구: 줄마다 시도를 고른 뒤 그 시도의 시군구를 고른다(지역 기준 데이터, 기본 시도 없음). 시군구 코드 앞 2자리가 시도여야 하고(예전에 자유 문자열로 저장한 값은 다시 고르게 한다, 백엔드 `A0048`), 다른 줄이 고른 시군구는 고를 수 없다(`A0043`). 최대 100줄, 빈 목록 허용(그날부터 할증 없음, 확인 단계에서 따로 강조).
- 판매자 유형: 시작일은 이번 달 1일(KST) 이후이고 마지막 기간의 시작일(끝난 기간이면 종료일)보다 뒤. 사유 선택(500자).
- 판매자 유형 취소: 마지막 기간(시작일이 가장 늦은 기간)만, 시작일이 이번 달 1일(KST) 이후일 때만(백엔드 409 `A0045`·`A0046`). 취소할 수 있는 기간은 판매자 목록 응답의 `cancellablePeriodId`(취소 API와 같은 판정, 기준일과 무관)로 받고, 그 판매자 행에만 취소 버튼을 둔다. 취소하면 그 기간을 넣을 때 자동으로 끝난 이전 기간의 종료일이 다시 비워진다(응답 `reopened`).
- 정류장 수기 등록: `stopId`는 9자리 숫자, `arsNo`는 비우거나 5자리 숫자.

구현: `lib/sales/validation.ts`(입력 검증, 적용 시작일 하한·안내 `earliestEffectiveFrom`·`sellerTypeEarliest`·`effectiveFromHint`, 묶음 폼 `commissionPolicyFormSchema`, 자치구 `premiumDistrictIssues`), `lib/api/region-model.ts`(지역 코드 짝·이름), `lib/api/stop-model.ts`. 화면은 오늘(KST)만 넘기고 날짜·문구를 직접 만들지 않는다. 테스트: `lib/**/*.test.mjs`.

## 쓰는 API

목록 응답은 판매자 목록(페이지 봉투)을 빼면 페이지 봉투 없는 배열(`ApiResponse<T[]>`)이다. 날짜는 `yyyy-MM-dd`, 비율·금액은 BigDecimal(number, 문자열로 와도 숫자로 바꾼다). 등록·수정 뒤에는 목록을 다시 조회한다.

| 영역 | 서비스 | 경로 |
| --- | --- | --- |
| 정류장 | `lib/api/stop.ts`, `lib/api/admin/stop.ts` | `GET /api/v1/stop`, `GET /api/v1/admin/stop`, `POST /api/v1/admin/stop/simple` (`nodeId` 삭제, `arsNo` 추가) |
| 판매 조건 | `lib/api/admin/pricing-policy.ts` | `GET·POST /api/v1/admin/contract/pricing-policies`, `DELETE .../{policyId}` |
| 대행사 | `lib/api/admin/sales.ts` | `GET·POST /api/v1/admin/sales/agency`, `PUT .../{agencyId}` |
| 판매자 목록 | `lib/api/admin/sales.ts`(`AdminSellerService`) | `GET /api/v1/admin/sales/sellers?date&sellerType&keyword&page&size`(페이지 봉투) |
| 판매자 유형 | `lib/api/admin/sales.ts` | `GET·POST /api/v1/admin/sales/seller/{memberId}/type`, `DELETE .../type/{periodId}`(취소, 응답 `{cancelled, reopened?}`) |
| 요율표 | `lib/api/admin/commission-rate.ts` | `GET /api/v1/admin/commission/rate-table`, `GET .../rate-table/effective?date=` |
| 할증 자치구 | `lib/api/admin/commission-rate.ts` | `GET /api/v1/admin/commission/premium-district` |
| 요율 판 묶음 등록 | `lib/api/admin/commission-rate.ts` | `POST /api/v1/admin/commission/policy-versions`(단건 `POST .../rate-table`·`.../premium-district`는 화면에서 쓰지 않는다) |
| 지역 | `lib/api/admin/region.ts` | `GET /api/v1/admin/regions?level=SIDO`, `?level=SIGUNGU&parentCode=`, `?level=SIGUNGU`(이름 표시용 전체) |
| 대행사 요율 | `lib/api/admin/commission-rate.ts` | `GET·POST /api/v1/admin/commission/agency/{agencyId}/rate` |

응답 원형과 변환은 `lib/api/stop-model.ts`(`BusStopResponseRaw`)와 `lib/api/sales-model.ts`(`*Raw`·`*Body` 별칭, `to*`)에 있다. 화면은 `hooks/manager/sales/`의 훅으로 읽고, 저장 뒤에는 `useRevalidateSales`로 관련 키(`lib/sales/keys.ts`)를 함께 다시 불러온다. 판매 조건 응답의 `state`(`SCHEDULED`·`CURRENT`·`SUPERSEDED`)를 상태 배지와 삭제 버튼에 쓴다. 서버 상태가 하나라도 있으면 모두 서버 값을 쓰고 하나도 없을 때만 계산한다(판마다 섞지 않는다, `resolveVersionStatuses`). 삭제 버튼은 `canDeletePricingPolicy`가 정한다. 응답에서 필수 숫자·목록·납부 방식이 빠지면 0이나 빈 목록으로 채우지 않고 조회 실패로 보여 준다(`requireNumber`·`requireList`). 요율표·할증 자치구·대행사 요율 응답의 `revision`(같은 시작일 안의 등록 순번, 1부터)으로 정렬하고, 같은 시작일이면 `revision`이 가장 큰 판을 적용 중으로 본다(백엔드와 같이 등록 시각으로 정하지 않는다). 2 이상이면 목록에 "n번째 등록"으로 보여 준다.

서버는 NON_NULL이라 값이 없는 칸(끝나지 않은 기간의 `effectiveTo`, 다시 연 기간이 없는 취소 응답의 `reopened`)은 JSON에서 빠진다. 응답 원형은 이런 칸을 선택 칸으로 둔다.

판매자 목록 조건(기준일·유형·검색어·페이지·행 수)은 주소 검색 값(`date`·`type`·`q`·`page`·`size`)에 둔다(`lib/sales/seller-list.ts`). 지역 기준 데이터는 포커스·재연결로 다시 읽지 않고 페이지에 있는 동안 캐시한다(`hooks/manager/sales/useRegions.ts`). 할증 자치구는 칩·타임라인·개요에서 "시도 시군구" 이름으로 보이고, 기준 데이터에 없는 예전 값은 원문 그대로 "코드 확인 필요"를 붙인다.

## 남은 확인

- 할증 자치구는 법정동코드(시도 2자리·시군구 5자리)로 고르고 저장한다. 그 전에 자유 문자열로 저장한 판은 그대로 남고 "코드 확인 필요"로 보인다.
- 기존 `정산 관리`(`/manager/commission`)의 영업사원 기본율 화면은 CM-7에서 백엔드 API가 빠질 때 함께 정리한다.
- 지도 마커 응답(`AdminStopMarkerResponse`)에 `arsNo`가 없어 지도 모드는 9자리 ID만 보여 준다(F7, 백엔드 작업 뒤).
