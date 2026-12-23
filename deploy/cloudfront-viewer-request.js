// CloudFront Functions (cloudfront-js-2.0), 뷰어 요청. www.mbus.co.kr·mbus.co.kr 배포의 기본 동작에 붙인다.
// 하는 일: ① 기존 카페24 주소를 새 경로로 301 ② mbus.co.kr 을 www 로 301
//          ③ Next.js trailingSlash: 확장자 없는 경로는 '/' 를 붙여 301, '/' 로 끝나면 index.html 로 바꿔 S3 에서 읽는다
// S3 REST 원본은 폴더 주소에 index.html 을 붙여 주지 않으므로 ③이 없으면 /company/ 같은 주소가 403 이 된다.
// 바꾸면 deploy/cloudfront-viewer-request.test.mjs 를 돌린다(node).
var CANONICAL = 'https://www.mbus.co.kr';
var APEX = 'mbus.co.kr';

// 기존 mbus.co.kr(cafe24) 주소 → 새 경로. 쿼리는 버린다. 목록에 없는 /default/* 는 홈으로.
var LEGACY = {
  '/default/main/home.php': '/',
  '/default/company/greeting.php': '/company/',
  '/default/company/location.php': '/company/location/',
  '/default/business/areas.php': '/media/',
  '/default/business/introduction.php': '/media/guide/',
  '/default/gallery/gallery1.php': '/portfolio/',
  '/default/cs/qa.php': '/inquiry/',
  '/default/customer/notice.php': '/support/notice/',
  '/default/customer/faq.php': '/support/faq/',
  '/default/member/policy.php': '/privacy/'
};

function redirect(location) {
  return {
    statusCode: 301,
    statusDescription: 'Moved Permanently',
    headers: { location: { value: location }, 'cache-control': { value: 'public, max-age=3600' } }
  };
}

function query(qs) {
  var parts = [];
  for (var key in qs) {
    var item = qs[key];
    var values = item.multiValue ? item.multiValue : [item];
    for (var i = 0; i < values.length; i++) {
      parts.push(values[i].value === '' ? key : key + '=' + values[i].value);
    }
  }
  return parts.length ? '?' + parts.join('&') : '';
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- CloudFront 가 이름으로 부르는 진입점이다
function handler(event) {
  var request = event.request;
  var uri = request.uri;
  var host = request.headers.host ? request.headers.host.value.toLowerCase() : '';

  if (Object.prototype.hasOwnProperty.call(LEGACY, uri)) return redirect(CANONICAL + LEGACY[uri]);
  if (uri.indexOf('/default/') === 0) return redirect(CANONICAL + '/');

  // apex 만 www 로 보낸다. CloudFront 기본 주소(*.cloudfront.net)는 그대로 두어 전환 전에 시험할 수 있게 한다.
  if (host === APEX) return redirect(CANONICAL + uri + query(request.querystring));

  var last = uri.substring(uri.lastIndexOf('/') + 1);
  if (last === '') {
    request.uri = uri + 'index.html';
    return request;
  }
  if (last.indexOf('.') === -1) return redirect('https://' + host + uri + '/' + query(request.querystring));
  return request;
}
