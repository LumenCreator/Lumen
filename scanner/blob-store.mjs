/* Netlify storage. A scan only saves if nobody else saved since it read, so two scans that
 * overlap cannot wipe out each other's stories. */
import { getStore } from '@netlify/blobs';
const KEY = 'state';
export function blobStore() {
  const store = getStore({ name: 'news', consistency: 'strong' });
  return {
    async read() {
      const r = await store.getWithMetadata(KEY, { type: 'json' });
      return r ? { data: r.data, etag: r.etag || null } : { data: null };
    },
    async write(state, etag) {
      /* undefined: nothing was saved before. null: saved, but storage gave no version tag, so
         save unconditionally. Insisting on a tag here would refuse every save after the first
         and quietly freeze the news. */
      const r = await store.setJSON(KEY, state, etag ? { onlyIfMatch: etag } : etag === undefined ? { onlyIfNew: true } : {});
      return r ? r.modified !== false : true;
    }
  };
}
