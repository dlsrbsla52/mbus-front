# AGENTS.md

## AI 작업 지침

이 프로젝트는 최신 Next.js/React/Tailwind 조합을 사용한다. 일반적인 과거 Next.js 지식으로 단정하지 말고, 현재 설치된 패키지 버전과 로컬 코드를 기준으로 판단한다.

- Next.js 16.5.1 App Router
- React 19
- Tailwind CSS v4
- TypeScript strict mode

코드를 수정하기 전에는 관련 파일, 타입, 설정을 먼저 확인한다. Next.js API나 동작이 불확실하면 현재 설치된 패키지의 타입, 소스, 로컬 문서를 확인한다.

## 기술 스택

- **Next.js 16.5.1** App Router, React 19, TypeScript strict mode
- **Tailwind CSS v4**: `tailwind.config.js` 없이 `app/globals.css`의 `@theme inline`으로 토큰 정의
- **Zustand v5**: auth 전역 상태. `persist` 사용 안 함. 로그인은 백엔드의 HttpOnly 세션 쿠키로 유지하고, 부팅 시 내 정보 조회로 확인
- **axios**: `lib/api/client.ts`에 `X-Site` 헤더 interceptor와 로그인 만료 처리
- **SWR v2**: `lib/api/swr.ts`의 `apiFetcher` / `apiKeyFetcher`
- **react-hook-form v7 + zod v4**: form validation
- **@sentry/nextjs**: DSN이 비어 있으면 no-op
- **openapi-typescript**: `npm run gen:api`로 backend spec에서 타입 생성

## 명령어

```bash
npm run dev      # 개발 서버 (localhost:3000)
npm run build    # 프로덕션 빌드
npm run check    # 경고 0개 lint + lint 규칙 테스트 + 단위 테스트 + 라우트 타입 생성 및 타입 검사
npm run lint     # ESLint만 실행
npm run gen:api  # OpenAPI 타입 재생성 → lib/api/generated/bus.ts (기본 출처 http://localhost:8080/api-docs)
```

`npm run gen:api`는 백엔드 앱 하나의 스펙으로 `lib/api/generated/bus.ts`를 만든다. 출처는 `OPENAPI_SOURCE`(URL 또는 파일 경로)로 바꾼다. 서버 없이 만들려면 reservation 저장소에서 `./gradlew generateAllOpenApiDocs`로 `modules/app/build/docs/openapi/openapi.yaml`을 만든 뒤 `OPENAPI_SOURCE=<그 경로> npm run gen:api`를 실행한다. 생성 파일은 직접 고치지 않고 커밋한다(빌드와 CI는 백엔드 없이 이 파일로 타입 검사를 한다). 응답·요청 원형은 `lib/api/schema.ts`의 `ApiSchema<'이름'>` 별칭으로 모델 파일에 두고, 화면 모델로 바꾸는 `to*` 변환과 분리한다. 백엔드 DTO가 바뀌면 다시 생성하고 타입 검사가 가리키는 변환만 고친다.

프로젝트 lint의 허용·차단 사례와 단위 테스트(`lib/**/*.test.mjs`)는 Node 내장 테스트 러너로 실행한다. 테스트는 `.ts` 파일을 직접 import하고(Node가 타입만 지워 읽는다), 그 모듈 안의 확장자 없는 상대 경로와 `@/` 별칭은 `test:unit`이 미리 불러오는 `scripts/test/resolve-ts.mjs`가 찾는다. 그래서 lib 모듈은 앱 코드와 같은 방식으로 import하면 된다. `.tsx`와 브라우저 전용 코드는 Node에서 읽지 못하므로 테스트할 규칙은 lib의 순수 함수로 둔다.

```bash
npm run test:lint
npm run test:unit
```

## 코드 작성 전 참조할 구현

| 작업 | 먼저 확인할 코드 | 적용 기준 |
| --- | --- | --- |
| 로그인·복원 | `store/useAuthStore.ts`, `components/auth/AuthGate.tsx` | 로그인에 성공하면 `startSession`으로 사이트를 기록하고, 부팅 시 내 정보 조회로 로그인 여부를 확인한다. |
| 일반 예약의 정류소 선택 | `lib/api/stop.ts`, `app/(protected)/reservation/new/page.tsx` | `StopService.list()`로 공개 목록을 조회한다. |
| 관리자 정류소 관리 | `lib/api/admin/stop.ts`, `app/(manager)/manager/stop/page.tsx` | `AdminStopService.list()`와 `.detail()`을 사용한다. 지도와 단가도 같은 admin 폴더의 서비스를 사용한다. |
| 정류소 표시와 응답 변환 | `lib/api/stop-model.ts`, `components/common/StopNumber.tsx` | 양쪽 화면은 `Stop` 타입과 라벨을 공유하고, 서비스는 `toStop`으로 좌표와 단가를 변환한다. 사람이 보는 번호는 정류장 번호 `arsNo`(없으면 "번호 없음")이고 9자리 표준 정류소 ID `stopId`는 보조 정보로 보여 준다. |
| 판매 정책 설정(판매 조건·대행사·판매자 유형·수수료 요율) | `lib/api/sales-model.ts`, `lib/sales/validation.ts`, `lib/sales/keys.ts`, `hooks/manager/sales/`, `lib/api/admin/{pricing-policy,sales,commission-rate}.ts` | 적용 시작일을 가진 판으로 쌓는다. 폼 값은 문자열로 받아 `lib/sales/validation.ts`에서 검증한다. 적용 시작일 하한·안내 문구·판매자 유형 취소 조건도 이 파일의 함수(`earliestEffectiveFrom` 등)가 정하고, 화면은 오늘(`kstToday`)만 넘겨 돌려받은 값을 날짜 칸 `min`·안내에 그대로 쓴다. 판 상태·삭제 가능 판단과 응답 변환은 `lib/api/sales-model.ts`에 두고, 응답에서 필수 값이 빠지면 0이나 빈 목록으로 바꾸지 않고 실패시킨다(`requireNumber`·`requireList`). 화면은 `hooks/manager/sales/`의 훅으로 읽는다: 판 목록은 `useVersionList`(정렬·상태·적용 중 판·가장 최근 판), 기준일 적용 값은 `useEffectivePolicy`, 대행사 정보와 요율은 `useAgencyDetail`, 대행사별 기준일 요율은 `useAgencyRateStatuses`, 판매자 목록은 `useSellers`(조건은 주소 검색 값, `useSellerListQuery`), 시도·시군구는 `hooks/manager/sales/useRegions.ts`(기준 데이터라 길게 캐시, 코드 → 이름은 `lib/api/region-model.ts`). 요율표·할증 자치구 등록은 묶음 API 하나(`createPolicyVersions`, 영역별 비교는 `policyVersionComparisons`, 서버 오류 → 칸은 `lib/sales/policy-errors.ts`)로 한다. 폼 스키마는 `.transform()`으로 요청 입력을 만들고 화면은 `useForm<z.input, unknown, z.output>`로 받는다(요율표는 `sellerType` 판별 유니온). 판 등록은 `components/manager/sales/version/`의 `RegisterDrawer`(입력 → 등록 전 확인 → 등록)와 `VersionCompare`를 쓰고, 비교 줄·기준 판·같은 시작일 안내는 `lib/sales/version-compare.ts`, 타임라인 줄·적용 예정 판은 `lib/sales/timeline.ts`가 정한다. 화면 패턴은 DESIGN.md "판매 정책" 절을 따른다. 화면 문구는 설계 용어(판·요율·할증 자치구·판매자) 대신 같은 절 "화면 표시 이름" 표의 말을 쓴다. SWR 키는 `lib/sales/keys.ts`의 `salesKeys`로만 만들고, 저장에 성공하면 `useRevalidateSales()`에 바꾼 일(`SalesChange`)을 넘겨 관련 키를 함께 다시 불러온다. 다시 부를 키를 더하거나 새 조합 훅을 만들면 `salesRevalidationTargets`와 그 테스트를 함께 고친다. 실제 할인율·요율·단가·대행사 이름은 코드·테스트에 넣지 않는다. |
| 파트너 부킹(파트너 화면·부킹 관리·계약 대상) | `lib/api/{partner,partner-model,booking-approval-model,booking-confirm-model,contract-target-model}.ts`, `app/(partner)/manager/partner/`, `components/manager/partner-booking/` | 파트너는 관리자 사이트로 로그인하지만 `(partner)` 화면만 본다. 상태는 가부킹 신청 → 가부킹 완료 → 확정이다. 확정은 미리 확인한 값 그대로 보내고, 자동 단가를 고치지 않았으면 단가를 보내지 않는다. |
| 정류장 등급·등급별 단가·기존 판매분 올리기 | `lib/stop-grade/parse.ts`, `components/manager/stop-grade/` | 시트 글자를 `parse.ts`가 읽고 서버가 정한 묶음으로 나눠 보낸다. 다른 줄을 삼킨 칸이 있으면 올리기를 막는다. |
| 인증 후 목록 조회 | `app/(protected)/reservation/new/page.tsx`, `components/auth/ProtectedShell.tsx` | SWR 키에 조회 조건을 포함하고 fetcher는 도메인 서비스를 호출한다. 인증 셸에서 계정별 캐시를 제공한다. |
| 요청 날짜 조립 | `lib/api/date-serializer.ts`, `app/(manager)/manager/reservation/page.tsx` | 백엔드 필드가 LocalDate이면 `toApiLocalDate`, OffsetDateTime이면 `toApiOffsetDateTime`을 사용한다. |
| 목록 응답 변환 | `lib/api/admin/contract.ts`의 `listByMember` | 도메인 서비스에서 `toPageResult`로 변환하고 화면에는 변환된 값을 전달한다. |

### ESLint로 검사하는 프로젝트 규칙

`npm run lint`는 Next.js·TypeScript 기본 규칙과 아래 프로젝트 규칙을 함께 실행한다.

- `mbus/ui-api-boundary`는 화면과 훅의 axios·공용 client·SWR fetcher 직접 import, 코드에 직접 쓴 백엔드 경로를 검사한다. 도메인 서비스에서 요청을 정의하고 화면이나 훅은 그 서비스를 호출한다.
- 관리자 route group, `components/manager`, `hooks/manager`에서는 공개 정류소·예약·계약·회원·콘텐츠(`ContentService`) 서비스 사용을 제한한다. 콘텐츠 타입과 라벨은 `lib/api/content-model.ts`에서 가져오고(`stop-model.ts`와 같은 방식), 요청은 `lib/api/admin/content.ts`의 `AdminContentService`를 쓴다. 일반 화면과 공용 훅에서는 `lib/api/admin/`의 실행 코드 import를 제한한다. 타입 전용 import는 허용한다. 서버 Route Handler는 이 UI 규칙의 범위 밖이다.
- `mbus/no-stored-access-token`은 앱 코드에서 Web Storage의 `setItem`과 속성 대입으로 고정된 토큰 키(`accessToken`, `access_token`, `access-token`)에 쓰는 코드를 검사한다.
- `mbus/no-internal-api-path`는 앱 코드의 문자열과 템플릿에 직접 쓴 `/api/v1/internal` 경로를 검사한다. 동적으로 조립한 경로는 리뷰에서 호출 대상을 확인한다.
- `store/useAuthStore.ts`에서는 `no-restricted-imports`로 `zustand/middleware`의 `persist` import를 제한한다.

규칙을 추가할 때는 여기에 적용 범위와 참조 파일을 기록한다. ESLint 기본 규칙은 `eslint.config.mjs`에 설정하고, 코드 구조를 직접 판별해야 하는 규칙은 `scripts/eslint/mbus.mjs`에 작성한다. 오류 메시지에는 고치는 방법과 참고할 구현을 적는다.

## 프로젝트 핵심 규칙

- `@/*`는 프로젝트 루트를 가리킨다.
- 로그인은 백엔드의 HttpOnly 세션 쿠키로만 유지한다. 프론트는 토큰을 다루지 않고, `localStorage`나 `sessionStorage`에 로그인 정보를 저장하지 않는다.
- 모든 요청에 `X-Site: user|admin` 헤더를 보낸다(`lib/api/client.ts`가 붙인다). 백엔드가 어느 로그인 쿠키를 쓸지 정하고 CSRF도 막는다. 없으면 403(`A0032`)이다.
- **에러 코드가 `A0031`일 때만 로그아웃한다**(`isLoginRequired`). 비밀번호 불일치(401)나 서버 장애(503)로 로그아웃시키지 않는다.
- 에러 코드가 `A0034`이면 비밀번호를 바꾸기 전까지 다른 API를 쓸 수 없는 계정이다(관리자가 만든 계정, 비밀번호를 초기화한 회원). 로그아웃시키지 않고 비밀번호 변경 화면(관리자 사이트 `/manager/password`, 일반 사이트 `/mypage/password`)으로 보낸다(`hooks/usePasswordChangeRedirect.ts`).
- 로그인 뒤 돌아갈 주소(`?next=`)는 `lib/auth/next-path.ts`의 `safeNextPath`로만 확인한다. 문자열 앞부분만 비교하지 않는다.
- 아이디·비밀번호·이메일의 길이와 형식은 `lib/auth/validation.ts`에서 관리하고 백엔드 한도와 맞춘다.
- 인증 API는 사이트별로 나뉜다(`lib/auth/site.ts`의 `AUTH_PATHS`). 일반 사이트는 `/api/v1/auth/{login,logout}`, 관리자 사이트(`/manager` 경로 또는 `NEXT_PUBLIC_ADMIN_HOST`)는 `/api/v1/auth/admin/{login,logout}`이다. 관리자 계정은 일반 로그인을 할 수 없고, `/api/v1/admin/**`는 관리자 사이트 로그인으로만 호출된다.
- 관리자 화면에서 서비스 공개 API(`/api/v1/stop/**` 등)를 직접 호출하지 않는다. 필요한 기능은 백엔드 iam의 `/api/v1/admin/**` API를 쓴다.
- axios client는 cookie 전송을 위해 `withCredentials: true`를 사용한다.
- API 응답은 `ApiResponse<T> = { code, message, data }` 형태다.
- 성공 코드는 `"00000"`이다.
- `/api/v1/internal/...` 경로는 S2S 전용이므로 프론트엔드에서 호출하지 않는다.
- backend page 응답 `{ items, totalCnt, pageRows, pageNum }`은 `toPageResult()`로 변환한다.
- API 요청 날짜값은 `lib/api/date-serializer.ts`를 거친다.
- `new Date().toISOString()`을 요청값으로 직접 사용하지 않는다. UTC 변환으로 한국 시간 의미가 틀어질 수 있다.
- nav link와 service card 데이터는 `constants/navigation.ts`에서 관리한다. 컴포넌트 내부에 인라인으로 흩뿌리지 않는다.

## 라우팅 구조

App Router route group 이름은 URL에 포함되지 않는다.

- `app/(auth)/{login,join}`: 공개 페이지 (`/login`, `/join`)
- `app/(protected)/...`: 로그인 사용자 영역. `(protected)/layout.tsx`가 `ProtectedShell`로 감싼다.
- `app/(manager)/manager/...`: 관리자 영역. `(manager)/layout.tsx`가 `ManagerShell`로 감싼다.
- `app/(manager-auth)/manager/{login,password}`: 관리자 로그인(`/manager/login`)과 새 관리자의 비밀번호 변경(`/manager/password`). `ManagerShell` 가드와 메뉴를 피하려고 별도 route group에 둔다.
- `app/verify-email`, `app/403`: auth guard redirect target

## 인증 흐름

1. `components/auth/AuthGate.tsx`가 root layout에서 mount된다.
2. `MemberService.getMe()`를 호출한다. 성공하면 현재 사이트(`currentAuthSite()`)에 로그인한 상태로 기록하고, `A0031`이면 로그인하지 않은 상태로 둔다.
3. 서버 장애처럼 로그인 여부를 알 수 없으면 `userFetchError`를 남긴다. 보호 화면은 로그인 화면으로 보내지 않고 다시 시도 화면을 보여준다.
4. bootstrap이 끝나면 `isBootstrapped=true`가 된다. route guard는 이 값을 기다린다.
5. `lib/api/client.ts` request interceptor가 로그인한 사이트를 `X-Site` 헤더로 붙인다. 쿠키는 브라우저가 보낸다.
6. response interceptor는 `A0031`을 받으면 로그아웃 상태로 바꾼다. route guard가 로그인 화면으로 보낸다. `A0034`를 받으면 로그인은 유지한 채 비밀번호 변경 화면으로 보낸다.

## 권한 모델

- 현재 `Member.memberType`과 `Member.permissions[]`가 분리되어 있다.
- 권한 체크는 `useAuthStore((s) => s.hasPermission('WRITE'))` 또는 `<ProtectedShell requirePermission="WRITE">` 패턴을 사용한다.
- 관리자 라우트와 메뉴 노출 정책은 서로 어긋나지 않아야 한다. 메뉴에서 숨긴 기능도 직접 URL 접근이 가능하면 안 된다. 메뉴(`Sidebar`)·화면 가드(`components/manager/NavItemGuard.tsx`)·화면 안 판단은 같은 `*_NAV` 상수를 `canAccessNavItem`(`lib/auth/nav-access.ts`, 훅은 `hooks/useNavItemAccess.ts`)으로 확인한다.
- 실제 운영 권한은 backend가 최종 강제해야 한다. frontend guard는 UX와 화면 노출 제어 용도다.

## API 모듈 규칙

`lib/api/<domain>.ts` 파일은 도메인별 service 객체를 export한다.

예:

```ts
AuthService
MemberService
StopService
ContractService
ReservationService
```

응답 봉투 처리는 공통 helper나 `lib/api/swr.ts` fetcher를 우선 사용한다. 새 코드에서 `res.data.data`를 직접 반복해서 풀지 않는다.

## 스타일 규칙

브랜드 토큰은 `app/globals.css`의 `@theme inline`에 정의되어 Tailwind utility로 노출된다.

- `bg-brand-black` / `text-brand-black`: `#111111`
- `text-brand-blue` / `border-brand-blue`: `#0056b3`
- `font-noto`: Noto Sans KR (`app/layout.tsx`의 `next/font/google`)

전체 너비 페이지 섹션에는 `components/common/Section.tsx`를 우선 사용한다. 어두운 배경은 `isDark` prop을 사용한다.

## Sentry

`instrumentation.ts`가 runtime(`nodejs` / `edge`)에 맞춰 설정을 dynamic import한다. `sentry.client.config.ts`, `sentry.server.config.ts`, `sentry.edge.config.ts`는 DSN이 없으면 `Sentry.init`을 호출하지 않는다.

## 검증 기준

코드 변경 후 가능한 범위에서 아래 순서로 검증한다.

```bash
npm run check
npm run build
```

GitHub Actions의 PR 검사 이름은 `mbus-check`이다. 기본 브랜치의 필수 상태 검사에 이 이름을 등록하면 검사 실패 시 병합이 차단된다.

`next/font/google`은 build 중 Google Fonts를 fetch한다. 네트워크가 막힌 환경에서는 코드 문제가 없어도 build가 실패할 수 있다.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
