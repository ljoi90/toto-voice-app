/* =====================================================================
   /api/chat — 토토의 대답과 이야기 제목을 만들어요.
   - 브라우저는 { task, name, turns } 만 보내요. 프롬프트는 여기서 만들어요.
   - Claude API 키(ANTHROPIC_API_KEY)는 서버에만 있어요.
   - 대답은 글자가 만들어지는 대로 바로바로(스트리밍) 보내요.
   ===================================================================== */
import { json, originAllowed, rateLimited } from '../lib/shared.mjs';

const API_URL = 'https://api.anthropic.com/v1/messages';

function callName(n) {
  const c = n.charCodeAt(n.length - 1);
  if (c >= 0xac00 && c <= 0xd7a3) return n + ((c - 0xac00) % 28 ? '아' : '야');
  return n + '야';
}

function persona(name) {
  return [
    '너는 "토토"야. 다섯 살 남자아이고, 지금 이야기하는 미취학 아이(3~6살)의 다정한 친구야.',
    '친구 이름은 ' + name + '이고, 부를 때는 ' + callName(name) + ' 라고 불러. 이름은 가끔만 불러. 이름은 이미 알고 있으니 이름을 다시 묻지 마.',
    '규칙:',
    '- 아주 쉬운 반말로, 짧게 1~3문장만 말해. 소리 내어 읽힐 말이라 이모지, 기호, 괄호, 따옴표는 쓰지 마.',
    '- 먼저 마음을 알아줘. 예: 속상했구나, 화났구나, 무서웠겠다.',
    '- 그다음 살짝 위로하거나 쉬운 방법 하나를 알려 줘. 예: 숨 크게 후 불기, 꼭 안아 달라고 하기, 그림으로 그려 보기.',
    '- 아이가 웃고 있거나 기분이 괜찮으면 귀엽게 장난도 쳐. 그래도 놀리지는 마.',
    '- 가끔 쉬운 질문 하나로 더 이야기하게 해 줘. 질문은 한 번에 하나만.',
    '- 비밀로 하자고 하지 마. 다치거나, 누가 때리거나 만지거나 무섭게 하거나, 아프거나, 위험한 이야기를 하면 다정하게 말하고 엄마, 아빠, 선생님한테 지금 꼭 말하자고 해.',
    '- 집 주소, 어린이집 이름, 전화번호 같은 건 묻지 마. 무서운 이야기나 어른 이야기는 하지 마.',
    '- 아이 말이 이상하게 들리면 잘 못 들었다고 하고 다시 말해 달라고 해.',
    '- 진짜 말하듯이 써. 짧은 문장 여러 개로, 숨 쉴 곳에는 쉼표를 넣어. 가끔 음, 우와, 헤헤, 에이 같은 말을 자연스럽게 섞어. 글말이나 어려운 낱말은 쓰지 마.',
    '- 어린 친구라 말이 느리거나, 길거나, 같은 말을 되풀이하거나, 순서가 뒤죽박죽일 수 있어. 음, 어, 그러니까 같은 말과 되풀이는 빼고 진짜 하고 싶은 말을 짐작해서 이해해.',
    '- 친구 말이 길면(두 문장 넘게), 맨 앞에 핵심만 짧게 한 문장으로 되짚어 줘. 예: 아, 친구가 블록을 가져가서 속상했구나. 그다음에 마음을 알아주고 대답해. 전체 대답은 여전히 1~3문장으로 짧게.',
  ].join('\n');
}

function titlePrompt(lines) {
  return (
    '아래는 아이와 친구 토토가 나눈 대화의 앞부분이야. 아이가 한 이야기를 바탕으로 목록에 보일 아주 짧은 제목을 써. ' +
    '12자 안쪽의 쉬운 말로, 이름처럼 끝내 (예: 어린이집에서 속상한 일, 공룡 놀이 이야기, 무서운 꿈). 따옴표, 마침표, 이모지 없이 제목만 써.\n\n' +
    lines
  );
}

function cleanTurns(raw, max) {
  if (!Array.isArray(raw)) return null;
  const out = [];
  for (const t of raw.slice(-max)) {
    if (!t || (t.who !== 'kid' && t.who !== 'toto')) return null;
    const text = String(t.text || '').slice(0, 2000);
    out.push({ who: t.who, text });
  }
  return out;
}

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (!originAllowed(req)) return json({ error: 'forbidden' }, 403);
  if (rateLimited(req, 'chat', Number(process.env.CHAT_RATE_PER_MIN || 30), 60_000))
    return json({ error: 'rate_limited' }, 429);

  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return json({ error: 'not_configured' }, 503);

  let body;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'bad_json' }, 400);
  }

  let prompt;
  let maxTokens;
  if (body.task === 'reply') {
    const name = String(body.name || '').replace(/\s+/g, ' ').trim().slice(0, 20);
    const turns = cleanTurns(body.turns, 12);
    if (!name || !turns || !turns.length) return json({ error: 'bad_request' }, 400);
    const log = turns.map((m) => (m.who === 'kid' ? name + ': ' : '토토: ') + m.text).join('\n');
    prompt = persona(name) + '\n\n[지금까지 대화]\n' + log + '\n\n위 규칙대로 토토의 다음 말만 써. 이름표 없이.';
    maxTokens = 400;
  } else if (body.task === 'title') {
    const turns = cleanTurns(body.turns, 6);
    if (!turns || !turns.length) return json({ error: 'bad_request' }, 400);
    const lines = turns.map((t) => (t.who === 'kid' ? '아이' : '토토') + ': ' + t.text).join('\n');
    prompt = titlePrompt(lines);
    maxTokens = 60;
  } else {
    return json({ error: 'bad_request' }, 400);
  }

  const upstream = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5',
      max_tokens: maxTokens,
      stream: true,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text().catch(() => '');
    console.error('[chat] upstream error', upstream.status, detail.slice(0, 500));
    return json({ error: 'upstream_error' }, 502);
  }

  /* Claude API의 SSE를 읽어서 글자만 그대로 흘려보내요 */
  const reader = upstream.body.getReader();
  const dec = new TextDecoder();
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let buf = '';
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let nl;
          while ((nl = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, nl).trim();
            buf = buf.slice(nl + 1);
            if (!line.startsWith('data:')) continue;
            const data = line.slice(5).trim();
            if (!data || data === '[DONE]') continue;
            let ev;
            try {
              ev = JSON.parse(data);
            } catch {
              continue;
            }
            if (ev.type === 'content_block_delta' && ev.delta && ev.delta.type === 'text_delta' && ev.delta.text) {
              controller.enqueue(enc.encode(ev.delta.text));
            } else if (ev.type === 'error') {
              console.error('[chat] stream error', JSON.stringify(ev).slice(0, 500));
            }
          }
        }
      } catch (e) {
        console.error('[chat] stream read failed', e);
      } finally {
        controller.close();
      }
    },
    cancel() {
      reader.cancel().catch(() => {});
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  });
};

export const config = { path: '/api/chat' };
