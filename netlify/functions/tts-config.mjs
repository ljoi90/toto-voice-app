/* =====================================================================
   /api/tts-config — CLOVA 목소리를 쓸 수 있는지만 알려 줘요.
   키 값은 절대 돌려주지 않아요.
   ===================================================================== */
import { json } from '../lib/shared.mjs';

export default async () => {
  const clova = Boolean(process.env.CLOVA_CLIENT_ID && process.env.CLOVA_CLIENT_SECRET);
  return json({ clova });
};

export const config = { path: '/api/tts-config' };
