/* Runs by itself every 15 minutes on the published site. Nothing has to be open. */
import { runScan } from '../../scanner/scan.mjs';
import { blobStore } from '../../scanner/blob-store.mjs';

export default async () => {
  const r = await runScan(blobStore());
  if (!r.saved) console.warn('not saved: another scan finished while this one was running');
  console.log(`scan: ${r.added} new, ${r.total} kept, ${r.ok}/${r.of} feeds` + (r.failed.length ? ' | failed: ' + r.failed.join('; ') : ''));
};

export const config = { schedule: '*/15 * * * *' };
