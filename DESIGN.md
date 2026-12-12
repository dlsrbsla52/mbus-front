# Design

## Source of truth

- Status: Active
- Last refreshed: 2026-12-12
- Primary product surfaces: 공개 사이트, 로그인 사용자 영역, 관리자 콘솔. 이 문서의 현재 상세 범위는 관리자 계약 관리(`/manager/contract`)와 연계된 내 계약(`/contract`), 그리고 관리자 판매 정책(`/manager/sales/**`, 아래 "판매 정책" 절)이다.
- Evidence reviewed:
  - `app/globals.css`: 브랜드·상태 색상과 Noto Sans KR 토큰
  - `components/manager/ManagerShell.tsx`, `components/manager/Sidebar.tsx`, `constants/navigation.ts`: 관리자 레이아웃, 반응형 내비게이션, 거래 메뉴 구조
  - `components/common/{PageHeader,DataTable,Pagination,PageSizeSelect,EmptyState,Modal,StatCard}.tsx`: 목록·상세·상태 UI의 공통 패턴
  - `app/(manager)/manager/{reservation,stop,contract}/page.tsx`: 관리자 검색, 테이블, 상세 모달, 계약 전환 흐름
  - `app/(protected)/contract/**`: 사용자 계약 목록·상세·갱신 흐름
  - `lib/api/{contract,admin/contract,admin/reservation}.ts`: 현재 프런트 계약 모델과 서비스 경계
  - `/Users/hig/IdeaProjects/reservation/modules/reservation/build/docs/openapi/openapi-reservation.yaml`: 계약 생성·본인 목록·상세, 관리자 결합 응답의 실제 필드와 enum
  - `components/manager/sales/**`, `components/common/{Drawer,Skeleton,FormField}.tsx`, `lib/sales/{version-compare,timeline}.ts`: 판매 정책 화면, 판 타임라인·상태 배지, 드로어 등록과 등록 전 확인
  - 백엔드 정책 문서(reservation 저장소 `docs/policy/mediabus-business-policy.md` 5.5 판매 조건 판, 6.5 요율 판 규칙)
- Evidence boundary: 저장소에 별도 디자인 문서, 화면 캡처, Figma 링크, Storybook 또는 시각 회귀 기준 이미지는 확인되지 않았다. 아래 방향은 기존 코드와 OpenAPI에서 관찰한 사실을 우선하고, 제품 정책이 필요한 부분은 명시적 가정 또는 질문으로 남긴다.

## Brand

- Personality: 정확하고 절제된 B2B 운영 도구. 장식보다 계약 상태, 기간, 금액, 납부 현황의 빠른 판독을 우선한다.
- Trust signals: 일관된 한국어 용어, 원화 천 단위 표기, 날짜 범위, 상태 배지, 전체 건수와 페이지, 오류 원인, 처리 중 상태를 명확히 표시한다.
- Avoid: 새로운 색상 체계, 과도한 그라데이션·그림자·애니메이션, 영문 enum의 그대로 노출, API가 지원하지 않는 수정·취소·결제 액션의 활성화.

## Product goals

- Goals:
  - 관리자가 계약명, 정류장, 계약자, 기간, 계약 상태와 납부 상태를 한 화면에서 훑는다.
  - 계약의 핵심 금액·납부 조건을 상세 보기에서 검증한다.
  - 예약에서 계약으로 전환된 결과를 계약 관리에서 다시 확인할 수 있다.
  - 데이터 부재, 조회 실패, 일부 연계 정보 누락을 서로 다른 상태로 구분한다.
- Non-goals:
  - 현재 OpenAPI에 없는 계약 수정, 해지, 관리자 결제 처리, 전자서명, 파일 다운로드 기능을 디자인상 약속하지 않는다.
  - 프런트엔드에서 `/api/v1/internal/...` S2S API를 직접 호출하지 않는다.
  - 계약 관리 기능을 별도 대시보드·차트 중심 제품으로 확장하지 않는다.
- Success signals: 관리자가 목록에서 계약을 식별하고 상세 정보를 열 수 있으며, 모든 OpenAPI 상태와 nullable 필드가 깨지지 않고 표현되고, 작은 화면에서도 정보 손실 없이 탐색할 수 있다.

## Personas and jobs

- Primary personas: `MANAGE` 권한을 가진 운영 관리자 및 영업 담당자. 최종 접근 범위는 백엔드 권한 정책이 결정한다.
- User jobs: 담당 계약 찾기, 활성/대기/만료/취소 상태 확인, 계약 기간과 총액 확인, 납부 주기·방법·미납 여부 확인, 예약 전환 결과 검증.
- Key contexts of use: 데스크톱에서 반복적인 운영 조회가 주 사용 맥락이며, 태블릿·모바일에서는 긴급 확인과 단건 열람을 지원한다.

## Information architecture

- Primary navigation: 기존 관리자 사이드바의 `거래 > 계약 관리`를 유지한다. 계약 생성은 독립 진입점보다 `예약 관리 > 상담 완료 및 계약 생성` 흐름을 우선한다.
- Core routes/screens:
  - `/manager/contract`: 계약 목록, 검색/필터, 페이지 크기, 페이지네이션
  - `/manager/contract`의 상세 모달 또는 후속 `/manager/contract/[id]`: 계약 기본 정보와 납부 정보
  - `/contract`, `/contract/[id]`: 로그인 사용자의 본인 계약 목록과 상세
- Content hierarchy:
  1. 페이지 제목과 목적
  2. 계약 상태·납부 상태·기간 중심 필터
  3. 결과 테이블과 핵심 상태
  4. 전체 건수와 페이지 이동
  5. 선택 계약 상세
- Recommended manager list columns: 계약명/정류장, 계약 상태, 계약 기간, 계약자 식별값, 총 계약금액, 납부 상태. 생성일과 납부 조건은 상세에서 제공해 표 밀도를 제한한다.
- Recommended detail groups: `계약 정보`(계약명, 정류장, 계약자, 상태, 기간, 생성일)와 `납부 정보`(총액, 회당 납부액, 주기, 방법, 납부 상태, 납부액, 납부일)를 구분한다.

## Design principles

- Operational scan first: 목록에는 비교 빈도가 높은 정보만 두고 세부 결제 필드는 상세로 이동한다.
- State before action: 사용자가 지금 가능한 작업을 오해하지 않도록 상태와 조회 결과를 먼저 보여주며, 미지원 액션은 숨기거나 연동 대기임을 명시한다.
- Honest degradation: 정류장 서비스 장애로 `stopName`/`stopNumber`가 null이면 계약 자체를 숨기지 않고 `정류장 정보 없음`과 축약 ID를 표시한다.
- Consistency over novelty: `PageHeader`, `DataTable`, `Pagination`, `PageSizeSelect`, `EmptyState`, `Modal`을 재사용한다.
- Tradeoffs: 한 행의 정보량보다 모바일 가독성과 빠른 스캔을 우선한다. 관리자 API가 제공하는 모든 필드를 목록 열로 만들지 않는다.

## Visual language

- Color: `brand-black`을 주요 액션과 제목에, `brand-blue`를 포커스·링크·선택 강조에 쓴다. 성공/주의/위험 토큰은 의미 상태에만 사용한다.
- Typography: Noto Sans KR, 페이지 제목 `text-2xl font-black`, 본문·표 `text-sm`, 보조 정보 `text-xs`의 기존 위계를 유지한다. UUID·정류장 번호만 고정폭 글꼴을 허용한다.
- Spacing/layout rhythm: 관리자 본문 `max-w-7xl`, 섹션 간 `gap-6`, 카드·표 내부 12~20px 패턴을 따른다.
- Shape/radius/elevation: 기본 `rounded-md`/`rounded-lg`와 1px 회색 테두리를 사용한다. 상세 모달 외에는 강한 그림자를 추가하지 않는다.
- Motion: hover, focus, 모달 등장 등 기능 피드백 수준으로 제한한다. 데이터 상태 변화에 장식 애니메이션을 사용하지 않는다.
- Imagery/iconography: Lucide 아이콘을 기존 크기(16~20px)로 사용한다. 계약 상태 전달을 아이콘에만 의존하지 않는다.

## Components

- Existing components to reuse: `PageHeader`, `DataTable`, `Pagination`, `PageSizeSelect`, `EmptyState`, `Modal`; 요약 수치가 실제 API로 제공될 때만 `StatCard`.
- New/changed components:
  - `ContractStatusBadge`: `PENDING`, `ACTIVE`, `EXPIRED`, `CANCELLED`의 한국어 라벨과 고정 색상 매핑
  - `PaymentStatusBadge`: `UNPAID`, `PAID`, `OVERDUE`의 한국어 라벨과 고정 색상 매핑
  - 계약 상세 정보 행/섹션: nullable 값을 일관되게 `—`로 처리
- Variants and states:
  - 계약 상태: 대기(주의), 진행 중(성공), 만료(중립), 취소(위험 또는 낮은 강조)
  - 납부 상태: 미납(주의), 납부 완료(성공), 연체(위험)
  - 상태는 색상과 한국어 텍스트를 함께 사용한다.
- Token/component ownership: 색상 토큰은 `app/globals.css`, 공통 UI는 `components/common`, 도메인 enum 라벨과 포맷은 계약 API 모듈 또는 계약 전용 컴포넌트가 소유한다. 페이지에 중복 매핑을 흩뿌리지 않는다.

## Accessibility

- Target standard: WCAG 2.1 AA 수준을 목표로 한다.
- Keyboard/focus behavior: 모든 필터와 행 상세 진입은 키보드로 가능해야 한다. 클릭 가능한 행은 링크/버튼 의미를 제공하고, 모달은 열릴 때 포커스를 내부로 이동하며 닫을 때 원래 트리거로 복원해야 한다.
- Contrast/readability: 배지의 배경색만으로 상태를 전달하지 않으며 작은 회색 글자의 대비를 검토한다. 금액과 날짜는 줄바꿈으로 의미가 갈라지지 않게 한다.
- Screen-reader semantics: 표 헤더는 `scope="col"`, 필터에는 가시적 label, 오류에는 적절한 알림 의미, 모달에는 제목 연결을 제공한다.
- Reduced motion and sensory considerations: 필수 모션이 없으며 `prefers-reduced-motion` 환경에서 정보 손실이 없어야 한다.

## Responsive behavior

- Supported breakpoints/devices: 기존 Tailwind `sm`, `md` 패턴과 관리자 사이드바의 `md` 전환을 따른다.
- Layout adaptations:
  - 데스크톱: 필터를 한 행에 배치하고 전체 테이블을 표시한다.
  - 좁은 화면: 필터를 줄바꿈하고 페이지 크기 선택을 독립 행으로 둔다. 테이블은 가로 스크롤을 허용하되 계약명/정류장과 상태를 앞쪽에 고정된 정보 순서로 둔다.
  - 상세 모달은 작은 화면에서 화면 너비와 높이를 활용하고 내용 영역을 스크롤한다.
- Touch/hover differences: 행 hover는 보조 피드백일 뿐이며, 터치 환경에서도 명시적 상세 진입 affordance와 충분한 터치 영역을 제공한다.

## Interaction states

- Loading: 기존 `DataTable` 로딩 상태를 사용하고 필터 변경 후 결과가 확정되기 전임을 표시한다. 상세은 별도 로딩 상태를 갖는다.
- Empty: 기본 빈 상태와 필터 결과 없음 상태를 구분한다. 필터 결과 없음에는 `검색 조건을 변경하거나 초기화해보세요.`를 제공한다.
- Error: 테이블과 같은 위치에 위험 토큰 박스를 표시하고, 안전한 경우 `다시 시도`를 제공한다. 기존 데이터가 있으면 오류 때문에 즉시 지우지 않는다.
- Success: 조회 화면에는 불필요한 성공 토스트를 쓰지 않는다. 향후 변경 액션이 추가되면 완료 메시지와 최신 데이터 재조회로 확인한다.
- Disabled: OpenAPI에 없는 액션은 비활성 버튼으로 상시 노출하기보다 숨기는 것을 기본으로 한다. 로드맵 전달이 꼭 필요할 때만 `연동 대기` 설명과 함께 비활성화한다.
- Offline/slow network: 타임아웃·네트워크 오류를 빈 데이터로 오해시키지 않으며 재시도 경로를 제공한다.

## Content voice

- Tone: 짧고 직접적인 존댓말. 운영자가 다음 행동을 판단할 수 있는 사실 중심 문장을 사용한다.
- Terminology: `계약`, `정류장`, `계약 기간`, `총 계약금액`, `회당 납부금액`, `납부 주기`, `납부 방법`, `납부 상태`를 표준어로 사용한다.
- Microcopy rules: enum은 `대기`, `진행 중`, `만료`, `취소`, `미납`, `납부 완료`, `연체`, `월납`, `분기납`, `연납`, `계좌이체`, `카드`, `현금`으로 번역한다. 금액은 `원`, 날짜는 한국 로케일로 표시하며 원본 UTC 문자열을 그대로 노출하지 않는다.

## Implementation constraints

- Framework/styling system: Next.js 16.5.1 App Router, React 19, TypeScript strict, Tailwind CSS v4 `@theme inline`.
- Design-token constraints: `app/globals.css`의 기존 브랜드·상태 토큰을 우선한다. 상태별 일회성 임의 색상을 페이지마다 추가하지 않는다.
- API constraints:
  - 공개 프런트 계약 API는 `POST /api/v1/contract`, `GET /api/v1/contract/me`, `GET /api/v1/contract/{contractId}`이다.
  - OpenAPI의 관리자 결합 목록은 현재 `GET /api/v1/internal/reservation/contract/member/{memberId}`뿐이며 S2S 전용이다. 브라우저가 이를 직접 호출해서는 안 된다. 관리자 화면 구현 전 게이트웨이의 비내부 관리자 프록시 경로와 권한 정책을 확인하거나 추가해야 한다.
  - 실제 `ContractResponse`는 `contractName`, `contractStartDate`, `contractEndDate`를 사용한다. 현재 `lib/api/contract.ts`의 `startDate`, `endDate`, `ownerId`, `amount`, `signedAt` 모델은 제공된 OpenAPI와 불일치하므로 UI 구현 전에 정렬해야 한다.
  - 관리자 응답의 `totalAmount`, `payAmount`, `paymentCycle`, `paymentMethod`, `paymentStatus`, `paidAmount`, `paidAt`, `stopName`, `stopNumber`는 일부 null일 수 있다.
  - 요청 날짜는 `lib/api/date-serializer.ts`를 사용하며 `new Date().toISOString()`을 직접 쓰지 않는다.
- Performance constraints: 서버 페이지네이션을 유지하고, 클라이언트에서 전체 계약을 받아 필터링하지 않는다. 필터 입력은 명시적 검색 제출 또는 적절한 debounce를 사용한다.
- Compatibility constraints: `withCredentials`와 메모리 access token 인증 흐름, 관리자 `MANAGE` guard, 백엔드 최종 권한 강제를 유지한다.
- Test/screenshot expectations: 변경 후 lint, TypeScript, build 순으로 검증한다. 계약 상태별·nullable 필드·빈 결과·API 오류·모바일 가로 스크롤을 수동 확인한다. `next/font/google` 네트워크 실패는 코드 실패와 구분한다.

## 판매 정책 (관리자)

판매 조건·요율은 적용 시작일을 가진 판(버전)으로 쌓인다. 화면은 "지금 무엇이 적용되는가"를 먼저 보이고, 바꿀 때는 새 판을 등록하게 한다.

### 정보 구조

- 사이드바 `판매 정책` 묶음: 개요(`/manager/sales`) · 판매 조건(`/manager/sales/pricing`) · 수수료 요율(`/manager/sales/commission-rate`) · 대행사(`/manager/sales/agency`) · 판매자 유형(`/manager/sales/seller-type`). 메뉴와 화면 가드는 같은 `*_NAV` 상수와 `canAccessNavItem`(`lib/auth/nav-access.ts`)을 쓴다.
- 개요의 "적용 예정" 판은 그 판 바로 앞 판(그 시작일 전날에 적용되던 판, 같은 날이면 나중 등록)과 견준다. 등록 전 확인과 같은 기준이라 "바뀌는 값" 수가 같다(`upcomingWithPrevious`, `lib/sales/timeline.ts`).
- 개요: 기준일(기본 오늘, KST)을 고르면 그날 적용되는 판매 조건, 인센티브형·급여형 요율표, 할증 자치구, 대행사 요율 현황(요율 있는·없는 거래 중 대행사)과 영역마다 "적용 예정" 판을 보인다. 영역마다 관리 화면 링크와 등록 링크를 둔다. 영역은 따로 불러와 한 영역의 실패가 나머지를 가리지 않는다. 판매 조건 영역은 마스터 관리자에게만 보인다.
- 판매 조건·수수료 요율: 판 타임라인과 등록. 수수료 요율 화면은 요율표(유형별 두 칸)와 할증 자치구만 다루고, 등록은 묶음 드로어 하나(아래)로 한다.
- 판매자 유형: 판매자(활성 관리자) 전체 목록. 조건(기준일·유형·검색어·페이지·행 수)은 주소 검색 값에 두고, 행마다 기준일 유형 배지·적용 기간·다음 기간("07월 01일부터 급여형")과 동작(기간 추가 드로어, 지금 취소할 수 있으면 취소)을 둔다.
- 대행사: 목록(오늘 요율·다음 요율 열 포함)과 대행사 상세 드로어 하나(기본 정보 수정, 현재 요율, 요율 이력 타임라인, 새 요율 등록).
- 다른 화면의 드로어를 주소로 연다: `?register=pricing|incentive|salaried|premium-district`(요율은 그 영역을 켠 묶음 드로어), `?agency=<id>`(주소 생성은 `constants/navigation.ts`의 `salesRegisterHref`·`salesAgencyHref`). 드로어를 닫으면 값을 지운다.

### 판 상태 표시

- `VersionStatusBadge`: 적용 예정(경고 토큰), 적용 중(성공 토큰), 지난 판(회색). 같은 시작일에 나중 등록이 있어 적용되지 않는 판은 "정정됨"(회색)이다. 상태는 늘 한국어 라벨로도 알린다. 연한 배경 위 작은 글자는 `success-strong`·`warning-strong` 토큰을 쓴다(`text-amber-*` 같은 하드코딩 색을 쓰지 않는다).
- `VersionTimeline`: 시작일이 늦은 판이 위(적용 예정 → 적용 중 → 지난 판). 적용 중인 판은 테두리·배경으로 강조하고, 2번째 등록부터 "n번째 등록"을 붙인다. 판마다 값 요약, 사유·등록일시, 오른쪽 동작(자세히 등)을 둔다.
- 판이 없어 정산이 보류되거나 계약 금액을 계산할 수 없는 상황은 경고 알림으로 같은 영역 위에 둔다.

### 등록: 드로어 하나

- 모든 등록·상세는 오른쪽 `Drawer`(`components/common/Drawer.tsx`)를 쓴다. 모달과 인라인 폼을 섞지 않는다. 열리면 제목으로 포커스를 옮기고 Tab은 드로어 안에서만 돈다. Esc·바깥·닫기 버튼으로 닫고, 닫히면 연 버튼으로 포커스를 돌린다. 제목은 `aria-labelledby`로 잇는다. 좁은 화면에서는 전체 폭이다.
- 아래에 고정된 실행 줄: 입력 단계 `취소`·`다음: 확인`, 확인 단계 `이전`·`등록`. 저장 중에는 닫지 않는다.
- 되돌릴 수 없는 동작(판매 조건 삭제, 판매자 유형 기간 취소)은 앱 안의 확인 대화상자(`components/common/ConfirmDialog.tsx`, `role="alertdialog"`, 처음 포커스는 "닫기", 위험 버튼, 처리 중 잠금)로 묻는다. 브라우저 기본 확인창(`window.confirm`)은 쓰지 않는다. 드로어 위에 겹쳐 열면 Esc·Tab은 맨 위 대화상자만 받는다(`components/common/useDialogFocus.ts`).
- 동작 오류(등록·삭제·수정 실패)는 드로어 본문 맨 위에 보인다. 칸이 정해진 서버 거절(판매 조건 `C0027`)은 입력 단계로 돌아가 그 칸에 단다.

### 등록 전 확인

- 판매 조건·요율표·할증 자치구·대행사 요율은 등록 전에 확인 단계를 거친다. 새 시작일에 이미 적용되던 판(없으면 가장 최근 판)과 나란히 놓고 바뀌는 값만 강조한다(파란 연한 배경 + "바뀜" 표시, 색만으로 알리지 않는다). 할증 자치구는 더해지는·빠지는 자치구를 따로 보인다. 계산은 `lib/sales/version-compare.ts`의 순수 함수다.
- 판 규칙을 알린다. 판매 조건: "적용 시작일 전까지는 삭제할 수 있고, 시작한 뒤에는 고치거나 지울 수 없다". 요율 판: "등록한 판은 고치거나 지울 수 없고, 같은 시작일로 다시 등록하면 나중에 등록한 판이 적용된다".
- 같은 시작일 판이 있으면 판매 조건은 등록을 막고(시작일마다 판 하나), 요율 판은 몇 번째 등록이 되는지 알린다.

### 요율 판 묶음 등록

- 인센티브형 요율표·급여형 요율표·할증 자치구를 드로어 하나에서 등록한다. 시작일·사유는 공통이고, 영역마다 "이 판 등록"을 켜야 칸이 열리고 요청에 들어간다. 끈 영역에는 "지금 판이 그대로 쓰인다"를 보인다. 아무것도 켜지 않으면 다음 버튼이 막힌다.
- 확인 단계는 켠 영역마다 비교 표를 두고, "모두 함께 저장되거나 하나도 저장되지 않는다"와 요율 판 규칙을 한 번 알린다. 할증 자치구 목록을 비워 켜면 "할증 자치구 없음으로 바뀜"을 위험 토큰으로 따로 강조한다(빈 목록 = 그날부터 할증 없음).
- 서버 거절은 해당 칸·자치구 표에 달고 입력 단계로 돌아간다.

### 지역(시도·시군구) 선택과 표시

- 할증 자치구는 줄마다 시도 선택 → 그 시도의 시군구 선택이다. 기본 시도를 두지 않는다. 다른 줄이 고른 시군구는 "(다른 줄에서 고름)"으로 막는다.
- 표시는 코드 대신 "시도 시군구" 이름이다. 지역 기준 데이터에 없는 예전 값은 원문 그대로 경고 칩에 "코드 확인 필요"를 붙인다. 기준 데이터를 아직 못 읽었으면 원문 코드를 보인다.

### 숫자·날짜 표기

- 금액·비율·개수는 오른쪽 정렬과 `tabular-nums`로 자릿수를 맞추고 단위(원·%·개월·일·회·개·곳)를 붙인다(`formatWon`·`formatRate`·`formatCount`·`formatMonthRange`). 입력 칸도 오른쪽 정렬하고 단위를 칸 옆에 둔다.
- 날짜는 `YYYY-MM-DD` 하나로 쓴다. 시작은 `2027-02-01부터`, 끝이 있는 기간은 `2026-12-01 ~ 2027-01-31`이다(`formatDate`·`formatFrom`·`formatPeriod`, `lib/api/sales-model.ts`). "MM월 DD일" 같은 다른 표기를 섞지 않는다. 등록일시(시각)는 한국 로케일 날짜·시각이다.
- 날짜·비율에 고정폭 글꼴을 쓰지 않는다(고정폭은 UUID·정류장 번호만).
- 버튼 글자는 줄을 바꾸지 않는다(`whitespace-nowrap`, 판매 정책 버튼 상수와 `rowActionButton`). 표의 동작 칸은 내용 폭에 맞춘다(`width: '1%'`).
- 결과·오류 문구는 이름 뒤에 조사를 붙이지 않는 문장으로 쓴다(`을(를)` 대신 "대행사를 등록했습니다: 이름").

### 상태와 접근성

- 불러오는 중은 스켈레톤(`components/common/Skeleton.tsx`, 움직임을 줄인 환경에서는 깜빡이지 않는다) 또는 `DataTable` 로딩, 빈 상태는 `EmptyState`와 다음 행동 버튼, 오류는 같은 자리에 다시 시도를 둔다. 이미 불러온 데이터는 오류로 지우지 않는다(`QueryState`).
- `FormField` 안의 입력 칸은 안내·오류 문구와 `aria-describedby`로 이어지고 오류면 `aria-invalid`가 붙는다. 편집 표(할인 구간·할증 자치구)는 `fieldset`·`legend`로 묶고, 칸 오류는 `CellInput`이, 표 전체 오류는 묶음이 `aria-describedby`로 잇는다. 행 삭제 버튼은 몇 번째 행인지 읽힌다. `CellInput` 정렬은 `align`으로 바꾼다(className 덮어쓰기는 Tailwind v4에서 기본 정렬이 이길 수 있다).

## Open questions

- [ ] 관리자 계약 목록의 브라우저 호출용 비내부 API 경로와 인증 주체는 무엇인가? / backend·gateway owner / 구현 차단
- [ ] 관리자에게 전체 계약을 보여줄지, 로그인한 영업 담당자의 계약만 보여줄지? / product·backend owner / 조회 범위와 필터 결정
- [ ] 계약 상세는 목록 내 모달로 유지할지 별도 URL을 제공할지? / product owner / 딥링크·뒤로가기 UX
- [ ] 계약 상태 `CANCELLED`와 기존 프런트 타입의 `TERMINATED`, 납부 상태 `OVERDUE`와 기존 `REFUNDED` 중 실제 운영 enum은 무엇인가? / reservation backend owner / 타입·라벨·필터 정확성
- [ ] 관리자가 실행할 수 있는 계약 수정·취소·납부 상태 변경 API가 추가될 예정인가? / product·backend owner / 상세 액션 범위
- [ ] 사용자 계약 화면의 결제·전자서명·갱신 API는 현재 제공된 OpenAPI 범위에 없는데 유지할 로드맵 기능인가? / product owner / 미지원 버튼 노출 정책

