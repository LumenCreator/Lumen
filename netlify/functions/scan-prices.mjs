/* Closing prices, collected between news scans. Does nothing until both the EODHD key and the
 * site password are set. */
import { scanPrices } from '../../scanner/scan.mjs';
import { access } from '../../scanner/access.mjs';
import { blobStore } from '../../scanner/blob-store.mjs';

export default async () => {
  const key = process.env.EODHD_KEY, a = access(new Request('https://x/'), process.env.LUMEN_PASSWORD);
  if (!key || a.why) { console.log('prices are off: ' + (!key ? 'EODHD_KEY is not set' : 'LUMEN_PASSWORD is missing or shorter than 10 characters')); return; }
  const r = await scanPrices(blobStore(), blobStore('prices'), { key });
  console.log(`prices: ${r.got} updated of ${r.asked} asked` + (r.error ? ' | ' + r.error.text : ''));
};
export const config = { schedule: '7,22,37,52 * * * *' };
