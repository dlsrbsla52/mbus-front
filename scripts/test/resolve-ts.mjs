/**
 * 단위 테스트(`npm run test:unit`)에서 lib 모듈의 import 경로를 앱과 같게 찾는다.
 *
 * Node는 `.ts`를 타입만 지워 바로 읽지만, 앱 코드처럼 확장자 없이 쓴 상대 경로(`../api/date-serializer`)와
 * tsconfig `paths`의 `@/` 별칭은 찾지 못한다. 찾지 못한 경로에 `.ts`·`/index.ts`를 붙여 다시 찾는다.
 * 테스트 실행에만 쓰고(`node --import`), 앱 빌드(Next.js 번들러)와 타입 검사는 이 파일과 상관없다.
 */
import { registerHooks } from 'node:module';

const ROOT = new URL('../../', import.meta.url);
const SUFFIXES = ['.ts', '/index.ts'];
const RETRY_CODES = new Set(['ERR_MODULE_NOT_FOUND', 'ERR_UNSUPPORTED_DIR_IMPORT']);

const isPath = (specifier) => /^(\.{1,2}\/|\/|file:)/.test(specifier);

registerHooks({
  resolve(specifier, context, nextResolve) {
    const target = specifier.startsWith('@/') ? new URL(specifier.slice(2), ROOT).href : specifier;
    try {
      return nextResolve(target, context);
    } catch (error) {
      if (!RETRY_CODES.has(error?.code) || !isPath(target)) throw error;
      for (const suffix of SUFFIXES) {
        try {
          return nextResolve(target + suffix, context);
        } catch {
          // 다음 후보를 찾는다.
        }
      }
      throw error;
    }
  },
});
