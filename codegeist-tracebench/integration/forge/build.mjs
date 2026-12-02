import { build } from 'esbuild';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const result = await build({
  absWorkingDir: root, entryPoints: ['src/index.ts'], outfile: 'dist/tracebench.cjs',
  bundle: true, platform: 'node', target: 'node22', format: 'cjs',
  external: ['@forge/api', '@forge/kvs', '@forge/resolver'],
  minify: false, sourcemap: false, metafile: true, legalComments: 'eof',
});
await mkdir(new URL('dist/', import.meta.url), { recursive: true });
const bytes = await readFile(new URL('dist/tracebench.cjs', import.meta.url));
// Verify the real external SDK modules can load the emitted CommonJS bundle.
// No invocation, credentials or remote request is performed by this check.
const backend = createRequire(import.meta.url)('./dist/tracebench.cjs');
if (typeof backend.handler !== 'function' || typeof backend.explainEvidence !== 'function') {
  throw new Error('Backend bundle did not expose its documented handlers.');
}
const report = {
  status: 'unregistered-backend-library', entry: 'tracebench.cjs',
  loadCheck: 'Node loaded the emitted bundle with real external SDK modules',
  exports: ['handler', 'explainEvidence'], bytes: bytes.length,
  sha256: createHash('sha256').update(bytes).digest('hex'),
  externalDependencies: JSON.parse(await readFile(new URL('package.json', import.meta.url), 'utf8')).dependencies,
  bundledDependencies: [...new Set(Object.values(result.metafile.outputs)
    .flatMap(output => Object.entries(output.inputs))
    .filter(([, input]) => input.bytesInOutput > 0)
    .map(([path]) => path.match(/node_modules\/(\@[^/]+\/[^/]+|[^/]+)/)?.[1])
    .filter(Boolean))].sort(),
  sourceInputs: Object.keys(result.metafile.inputs).filter(p => !p.includes('node_modules')),
};
await writeFile(new URL('dist/build.json', import.meta.url), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
