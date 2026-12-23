#!/usr/bin/env bash
# 맥에서 실행한다. 프론트 정적 빌드(out/)를 S3 웹 버킷에 올리고 CloudFront 캐시를 갱신한다.
#
#   AWS_PROFILE=mbus-prod-admin scripts/deploy-web.sh            지금 커밋(HEAD)을 배포
#   AWS_PROFILE=mbus-prod-admin scripts/deploy-web.sh <커밋>     그 커밋을 배포한다(롤백도 이전 커밋으로 이렇게 한다)
#
# 커밋을 임시 작업 트리에 꺼내 빌드하므로 작업 중인 파일은 섞이지 않는다. 원격(origin)에 올린 커밋만 배포한다.
# 설정은 deploy/web.env(deploy/web.env.example 참고). 이전에 올린 파일은 지우지 않는다(전환 중 옛 HTML 이 옛 자산을 찾을 수 있게).
# 카카오맵 JavaScript 키는 Parameter Store 에서 읽는다. 이 키는 빌드 결과(브라우저)에 공개되는 값이라 비밀이 아니다.
#   보호는 카카오 개발자 콘솔의 도메인 등록(https://www.mbus.co.kr)으로 한다. REST API·Admin 키는 프론트에 넣지 않는다.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT=$PWD

log() { printf '[web %s] %s\n' "$(date '+%T')" "$*"; }
die() { log "중단: $*"; exit 1; }

: "${AWS_PROFILE:?AWS_PROFILE=<웹 버킷 쓰기·CloudFront 무효화 권한이 있는 프로필> 을 지정한다}"
[ -f deploy/web.env ] || die "deploy/web.env 가 없다(deploy/web.env.example 을 복사해 채운다)"
set -a; . deploy/web.env; set +a
export AWS_REGION=${AWS_REGION:-ap-northeast-2}
: "${WEB_BUCKET:?deploy/web.env 에 WEB_BUCKET}"; : "${WEB_DISTRIBUTION_ID:?deploy/web.env 에 WEB_DISTRIBUTION_ID}"
export NEXT_PUBLIC_API_BASE_URL=${NEXT_PUBLIC_API_BASE_URL:-https://api.mbus.co.kr}
unset NEXT_PUBLIC_ADMIN_HOST   # v1 은 관리자 화면을 www 의 /manager 로 쓴다
WEB_CHECK_URL=${WEB_CHECK_URL:-https://www.mbus.co.kr}
KAKAO_KEY_PARAMETER=${KAKAO_KEY_PARAMETER:-/mbus/web/kakao-map-app-key}
NEXT_PUBLIC_KAKAO_MAP_APP_KEY=$(aws ssm get-parameter --name "$KAKAO_KEY_PARAMETER" --query Parameter.Value --output text) \
  || die "Parameter Store $KAKAO_KEY_PARAMETER 를 읽지 못했다(파라미터 생성·ssm:GetParameter 권한 확인)"
[ -n "$NEXT_PUBLIC_KAKAO_MAP_APP_KEY" ] && [ "$NEXT_PUBLIC_KAKAO_MAP_APP_KEY" != None ] || die "$KAKAO_KEY_PARAMETER 값이 비어 있다"
export NEXT_PUBLIC_KAKAO_MAP_APP_KEY

git fetch -q origin
SHA=$(git rev-parse --short=12 "${1:-HEAD}^{commit}") || die "커밋을 찾지 못했다: ${1:-HEAD}"
[ -n "$(git branch -r --contains "$SHA")" ] || die "원격에 없는 커밋이다($SHA). git push 뒤에 한다"

log "배포 대상 확인: $WEB_DISTRIBUTION_ID"
origin=$(aws cloudfront get-distribution --id "$WEB_DISTRIBUTION_ID" \
  --query 'Distribution.DistributionConfig.Origins.Items[0].DomainName' --output text)
[[ $origin == "$WEB_BUCKET".* ]] || die "배포 $WEB_DISTRIBUTION_ID 의 원본($origin)이 버킷 $WEB_BUCKET 이 아니다"

WORK=$(mktemp -d)
cleanup() { git -C "$ROOT" worktree remove --force "$WORK/src" >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT
git worktree add -q --detach "$WORK/src" "$SHA"
cd "$WORK/src"

log "빌드: $SHA (API $NEXT_PUBLIC_API_BASE_URL)"
npm ci --no-audit --no-fund
npm run check
npm run build
for f in index.html 404.html contract/detail/index.html contract/renew/index.html manager/stop/detail/index.html; do
  [ -s "out/$f" ] || die "빌드 결과에 out/$f 가 없다"
done
grep -rqF "$NEXT_PUBLIC_API_BASE_URL" out/_next/static || die "빌드 결과에 API 주소($NEXT_PUBLIC_API_BASE_URL)가 들어가지 않았다"
printf '{"commit":"%s","builtAt":"%s"}\n' "$SHA" "$(date -u +%FT%TZ)" > out/_release.json

# 해시가 붙은 자산을 먼저 올리고, 그 밖의 파일(라우팅 데이터 등), 마지막으로 HTML 을 올린다.
# 거꾸로 하면 새 HTML 이 아직 없는 자산을 가리키는 순간이 생긴다. _redirects 는 Cloudflare 전용이라 올리지 않는다(301 은 CloudFront 함수).
log "업로드: s3://$WEB_BUCKET"
aws s3 sync out/_next/static/ "s3://$WEB_BUCKET/_next/static/" \
  --cache-control 'public,max-age=31536000,immutable' --only-show-errors
aws s3 cp out/ "s3://$WEB_BUCKET/" --recursive \
  --exclude '_next/static/*' --exclude '_redirects' --exclude '*.html' \
  --cache-control 'public,max-age=0,must-revalidate' --only-show-errors
aws s3 cp out/ "s3://$WEB_BUCKET/" --recursive \
  --exclude '*' --include '*.html' \
  --cache-control 'public,max-age=0,must-revalidate' --only-show-errors

log "CloudFront 캐시 갱신"
inv=$(aws cloudfront create-invalidation --distribution-id "$WEB_DISTRIBUTION_ID" --paths '/*' --query 'Invalidation.Id' --output text)
aws cloudfront wait invalidation-completed --distribution-id "$WEB_DISTRIBUTION_ID" --id "$inv"

# 여기부터는 새 화면이 이미 나가고 있다. 아래 확인이 실패해도 무엇이 올라갔는지 알 수 있게 이력을 먼저 남긴다
printf '%s %s %s\n' "$(date '+%F %T')" "$SHA" "$WEB_DISTRIBUTION_ID" >> "$ROOT/deploy/web-history.log"

log "확인: $WEB_CHECK_URL"
check_failed() { die "$* — 업로드는 끝나 $SHA 가 이미 나가고 있다. 문제가 있으면 이전 커밋으로 다시 배포한다"; }
http_code() { curl -s --max-time 20 -o /dev/null -w '%{http_code}' "$1" || true; }   # 접속하지 못하면 000
for path in / /company/ /manager/login/ '/contract/detail/?id=1' '/manager/stop/detail/?id=1'; do
  code=$(http_code "$WEB_CHECK_URL$path")
  [ "$code" != 000 ] || check_failed "$WEB_CHECK_URL$path 에 접속하지 못했다(DNS·인증서·WEB_CHECK_URL 확인)"
  [ "$code" = 200 ] || check_failed "$path 가 $code 를 돌려줬다"
done
release=$(curl -s --max-time 20 "$WEB_CHECK_URL/_release.json" || true)
[ "$release" = "$(cat out/_release.json)" ] || check_failed "_release.json 이 이번 배포와 다르다(캐시 확인)"
code=$(http_code "$WEB_CHECK_URL/default/main/home.php")
[ "$code" = 301 ] || check_failed "레거시 주소가 301 이 아니다($code). CloudFront 함수 연결 확인"

log "완료: $SHA. 브라우저에서 로그인(서비스·관리자), 계약 상세·갱신, 새로고침, 지도를 확인한다"
