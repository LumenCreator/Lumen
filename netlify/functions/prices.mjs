/* GET /api/prices?t=EWJ — a year of saved closing prices, for a chart. Never asks EODHD. */
import { history } from '../../scanner/prices.mjs';
import { access, refuse } from '../../scanner/access.mjs';
import { blobStore } from '../../scanner/blob-store.mjs';

export default async (req) => {
  const a = access(req, process.env.LUMEN_PASSWORD);
  if (!a.ok) return refuse();
  const { data } = a.prices ? await blobStore('prices').read() : {};
  const h = history(data, new URL(req.url).searchParams.get('t') || '');
  return Response.json(h || { error: 'No prices saved for this one.' }, { status: h ? 200 : 404, headers: { 'cache-control': 'private, no-store' } });
};
export const config = { path: '/api/prices', method: 'GET' };
