/* 함수들이 같이 쓰는 도우미예요. (functions 폴더 밖에 있어서 따로 배포되지 않아요) */

export function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra },
  });
}

/* ALLOWED_ORIGINS(쉼표로 구분)가 있으면 그 주소에서 온 요청만 받아요. 비어 있으면 모두 받아요. */
export function originAllowed(req) {
  const list = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean);
  if (!list.length) return true;
  const origin = (req.headers.get('origin') || '').replace(/\/$/, '');
  if (origin) return list.includes(origin);
  const referer = req.headers.get('referer') || '';
  return list.some((o) => referer.startsWith(o + '/'));
}

/* 아주 간단한 요청 횟수 제한이에요. 함수 인스턴스마다 따로 세는 “최선 노력” 방식이에요.
   더 확실한 제한은 README의 “남용 막기”를 참고하세요. */
const buckets = new Map();
export function rateLimited(req, key, limit, windowMs) {
  const ip =
    req.headers.get('x-nf-client-connection-ip') ||
    (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
    'unknown';
  const id = key + ':' + ip;
  const now = Date.now();
  const b = buckets.get(id);
  if (!b || now - b.start > windowMs) {
    buckets.set(id, { start: now, count: 1 });
    return false;
  }
  b.count += 1;
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (now - v.start > windowMs) buckets.delete(k);
  }
  return b.count > limit;
}
