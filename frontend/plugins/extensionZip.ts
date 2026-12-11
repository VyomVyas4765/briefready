import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import JSZip from 'jszip';
import type { Plugin } from 'vite';

/**
 * Packs the browser extension (`../extension`) into the site's build as downloads/briefready-extension.zip,
 * so the /extension page offers the extension built from the same code as the site (the GitHub release
 * carries this same file). Only what the browser loads is packed: not the tests or package.json.
 *
 * The files sit at the top of the zip: unzipping makes one "briefready-extension" folder with the manifest
 * directly inside, which is the folder "Load unpacked" asks for.
 */
const SHIPPED = [
  'manifest.json',
  'background.js',
  'lib.js',
  'config.js',
  'sidepanel.html',
  'sidepanel.css',
  'sidepanel.js',
  'icons',
  '_locales',
];
export const EXTENSION_ZIP = 'downloads/briefready-extension.zip';
// A fixed date, so the same files always make the same zip.
const DATE = new Date('2026-12-11T00:00:00Z');

export function extensionZip(): Plugin {
  let dir = '';
  return {
    name: 'briefready-extension-zip',
    apply: 'build',
    configResolved(config) {
      dir = path.resolve(config.root, '../extension');
    },
    async generateBundle() {
      const zip = new JSZip();
      for (const file of await listFiles(dir, SHIPPED)) {
        // A missing file fails the build rather than shipping a broken extension.
        zip.file(file, await readFile(path.join(dir, file)), { date: DATE, createFolders: false });
      }
      const source = await zip.generateAsync({
        type: 'uint8array',
        compression: 'DEFLATE',
        compressionOptions: { level: 9 },
      });
      this.emitFile({ type: 'asset', fileName: EXTENSION_ZIP, source });
    },
  };
}

/** The files under each entry (a file, or a folder read recursively), with "/" paths, sorted. */
async function listFiles(dir: string, entries: string[]): Promise<string[]> {
  const files: string[] = [];
  for (const entry of entries) {
    const children = await readdir(path.join(dir, entry), { withFileTypes: true }).catch(
      () => null,
    );
    if (!children) {
      files.push(entry);
      continue;
    }
    const inside = children.map((child) => `${entry}/${child.name}`);
    files.push(...(await listFiles(dir, inside)));
  }
  return files.sort();
}
