import { build } from 'esbuild';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

// Only sync into the app the user registered. Refuse another app's identity.
const root = new URL('../../', import.meta.url);
const app = new URL('../tracebench-forge/', root);
const manifest = await readFile(new URL('manifest.yml', app), 'utf8');
if (!manifest.includes('ari:cloud:ecosystem::app/a740cfda-25b7-45fd-8759-ebcdeea7aa22')) {
  throw new Error('Registered app identity does not match; no files were copied.');
}
await mkdir(new URL('src/generated/', app), { recursive: true });
await copyFile(new URL('integration/forge/dist/tracebench.cjs', root), new URL('src/tracebench.js', app));
await copyFile(new URL('benchmarks/iris/output/manifests.json', root), new URL('src/generated/iris.json', app));
await build({
  entryPoints: [fileURLToPath(new URL('tooling/forge/native-entry.ts', root))],
  outfile: fileURLToPath(new URL('src/generated/review.js', app)),
  bundle: true, platform: 'browser', format: 'esm', target: 'es2022',
  minify: false, legalComments: 'eof',
});
const files = ['src/tracebench.js', 'src/generated/review.js', 'src/generated/iris.json'];
const hashes = {};
for (const name of files) hashes[name] = createHash('sha256').update(await readFile(new URL(name, app))).digest('hex');
await writeFile(new URL('SYNC_REPORT.json', app), JSON.stringify({ generatedAt: new Date().toISOString(), source: '../codegeist-tracebench', hashes }, null, 2) + '\n');
console.log('Synced backend, native UI review engine, and reproducible Iris fixture.');
