/* =====================================================================
   /api/tts — 네이버 CLOVA Voice로 토토 목소리(mp3)를 만들어요.
   - Client ID / Secret은 Netlify 환경 변수에만 있어요. 브라우저로 보내지 않아요.
   - 키가 없으면 503을 돌려주고, 앱은 기기 목소리로 말해요.
   문서: https://api.ncloud-docs.com/docs/ai-naver-clovavoice-ttspremium
   ===================================================================== */
import { json, originAllowed, rateLimited } from '../lib/shared.mjs';

const DEFAULT_URL = 'https://naveropenapi.apigw.ntruss.com/tts-premium/v1/tts';

function clampInt(v, min, max, def) {
  const n = Number.parseInt(v, 10);
  if (Number.isNaN(n)) return def;
  return Math.min(max, Math.max(min, n));
}

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (!originAllowed(req)) return json({ error: 'forbidden' }, 403);
  if (rateLimited(req, 'tts', Number(process.env.TTS_RATE_PER_MIN || 60), 60_000))
    return json({ error: 'rate_limited' }, 429);

  const id = process.env.CLOVA_CLIENT_ID;
  const secret = process.env.CLOVA_CLIENT_SECRET;
  if (!id || !secret) return json({ error: 'not_configured' }, 503);

  let body;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'bad_json' }, 400);
  }

  const text = String(body.text || '').replace(/\s+/g, ' ').trim();
  /* CLOVA는 한 문장 200자, 한국어 전체 2,000자까지예요. 토토는 문장 단위로 보내요. */
  if (!text || text.length > 500) return json({ error: 'bad_request' }, 400);

  const params = new URLSearchParams({
    speaker: process.env.CLOVA_SPEAKER || 'nhajun',
    text,
    volume: '0',
    speed: String(clampInt(body.speed, -5, 10, 0)),
    pitch: String(clampInt(process.env.CLOVA_PITCH, -5, 5, 0)),
    format: 'mp3',
  });
  if (process.env.CLOVA_ALPHA) params.set('alpha', String(clampInt(process.env.CLOVA_ALPHA, -5, 5, 0)));

  const upstream = await fetch(process.env.CLOVA_TTS_URL || DEFAULT_URL, {
    method: 'POST',
    headers: {
      'X-NCP-APIGW-API-KEY-ID': id,
      'X-NCP-APIGW-API-KEY': secret,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
  });

  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text().catch(() => '');
    console.error('[tts] upstream error', upstream.status, detail.slice(0, 500));
    return json({ error: 'upstream_error', status: upstream.status }, 502);
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      'content-type': upstream.headers.get('content-type') || 'audio/mpeg',
      'cache-control': 'no-store',
    },
  });
};

export const config = { path: '/api/tts' };
