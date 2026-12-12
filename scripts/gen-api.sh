#!/usr/bin/env bash
# 백엔드 OpenAPI 스펙으로 TypeScript 타입을 만든다(lib/api/generated/bus.ts).
#
# 백엔드는 앱 하나(기본 8080)이고 스펙은 /api-docs 에 있다. 출처는 OPENAPI_SOURCE 로 바꾼다.
#   npm run gen:api                                     # 실행 중인 서버(http://localhost:8080/api-docs)
#   OPENAPI_SOURCE=<openapi.yaml 경로> npm run gen:api   # 서버 없이 파일로
# 서버 없이 만들려면 reservation 저장소에서 `./gradlew generateAllOpenApiDocs` 로
# modules/app/build/docs/openapi/openapi.yaml 을 만든 뒤 그 경로를 넘긴다.
set -euo pipefail

SOURCE="${OPENAPI_SOURCE:-http://localhost:8080/api-docs}"
OUT_FILE="lib/api/generated/bus.ts"

case "$SOURCE" in
  http://* | https://*) ;;
  *)
    if [[ ! -f "$SOURCE" ]]; then
      echo "OPENAPI_SOURCE 파일이 없습니다: $SOURCE" >&2
      exit 1
    fi
    # 아래에서 저장소 루트로 옮기므로 상대 경로는 먼저 절대 경로로 바꾼다.
    SOURCE="$(cd "$(dirname "$SOURCE")" && pwd)/$(basename "$SOURCE")"
    ;;
esac

cd "$(dirname "$0")/.."

mkdir -p "$(dirname "$OUT_FILE")"
echo "→ ${SOURCE}"
# package.json 의 devDependency 버전을 쓴다(없으면 설치하지 않고 실패한다).
npx --no openapi-typescript "$SOURCE" -o "$OUT_FILE"

echo "Done. Output: ${OUT_FILE}"
