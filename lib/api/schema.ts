/**
 * 백엔드 OpenAPI 스펙에서 만든 스키마 타입(`npm run gen:api` → `lib/api/generated/bus.ts`).
 *
 * 도메인 모델 파일의 응답·요청 원형(`*Raw`, `*Body`)은 이 별칭으로 정의하고, 화면 모델로 바꾸는 `to*` 변환은
 * 모델 파일에 둔다. 백엔드 DTO가 바뀌면 타입을 다시 만들어 타입 검사로 어긋난 변환을 찾는다.
 */
import type { components } from './generated/bus';

export type ApiSchemas = components['schemas'];

/** 스펙의 스키마 하나. 예: `ApiSchema<'SalesAgencyResponse'>`. */
export type ApiSchema<Name extends keyof ApiSchemas> = ApiSchemas[Name];
