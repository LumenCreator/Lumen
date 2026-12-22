/* The lock. With LUMEN_PASSWORD set, nothing is served until that password is entered once per
 * device; it then stays unlocked for six months or until the password changes. Without it the
 * news is open to anyone with the address, and prices are not served at all, because their
 * licence does not allow showing them to other people. */
import { createHmac, timingSafeEqual, createHash } from 'node:crypto';

const COOKIE = 'lumen', MIN = 10, AGE = 180 * 24 * 3600;
const same = (a, b) => timingSafeEqual(createHash('sha256').update(String(a)).digest(), createHash('sha256').update(String(b)).digest());
const pass = (password) => createHmac('sha256', password).update('lumen-unlocked-v1').digest('base64url');

/* → { ok, prices, why } */
export function access(req, password) {
  if (!password) return { ok: true, locked: false, prices: false, why: 'nopassword' };
  if (password.length < MIN) return { ok: true, locked: false, prices: false, why: 'shortpassword' };
  const c = (req.headers.get('cookie') || '').split(/;\s*/).find((x) => x.startsWith(COOKIE + '='));
  return c && same(c.slice(COOKIE.length + 1), pass(password)) ? { ok: true, locked: true, prices: true } : { ok: false, locked: true, prices: false };
}
export function refuse() {
  return Response.json({ error: 'Enter your password to open Lumen.', locked: true }, { status: 401, headers: { 'cache-control': 'no-store' } });
}
export async function unlock(req, password) {
  let given = '';
  try { given = String((await req.json()).password || ''); } catch { /* treated as a wrong password */ }
  if (!password || password.length < MIN || !same(given, password)) return Response.json({ error: 'That is not the password.' }, { status: 401, headers: { 'cache-control': 'no-store' } });
  return Response.json({ ok: true }, { headers: { 'cache-control': 'no-store', 'set-cookie': `${COOKIE}=${pass(password)}; Path=/; Max-Age=${AGE}; HttpOnly; Secure; SameSite=Strict` } });
}
