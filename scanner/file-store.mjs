/* Local storage for the dev server: one JSON file, replaced in one step. */
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
export function fileStore(path) {
  return {
    async read() {
      try { return { data: JSON.parse(await readFile(path, 'utf8')) }; }
      catch (e) { if (e.code === 'ENOENT') return { data: null }; throw e; }
    },
    async write(state) {
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path + '.tmp', JSON.stringify(state));
      await rename(path + '.tmp', path);
      return true;
    }
  };
}
