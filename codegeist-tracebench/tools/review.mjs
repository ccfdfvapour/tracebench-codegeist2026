import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseImport, compareRuns, makePacket, makeMarkdown, DEFAULT_POLICY } from '../src/core/evidence.ts';

const [input, baselineId, candidateId, outputDir, policyFile] = process.argv.slice(2);
if (!input || !baselineId || !candidateId || !outputDir || process.argv.length > 7) {
  console.error('Usage: node tools/review.mjs <manifests.json> <baseline-id> <candidate-id> <output-dir> [policy.json]');
  process.exitCode = 2;
} else {
  try {
    const runs = parseImport(await readFile(resolve(input), 'utf8'));
    const baseline = runs.find(r => r.id === baselineId), candidate = runs.find(r => r.id === candidateId);
    if (!baseline || !candidate) throw new Error('Both requested run IDs must exist in the validated manifest file.');
    const policy = policyFile ? JSON.parse(await readFile(resolve(policyFile), 'utf8')) : DEFAULT_POLICY;
    const review = compareRuns(baseline, candidate, policy);
    const folder = resolve(outputDir);
    await mkdir(folder, { recursive: true });
    const stem = `${baseline.id}--${candidate.id}--${review.fingerprint.slice(0, 16)}`;
    const paths = [resolve(folder, stem + '.json'), resolve(folder, stem + '.md')];
    await writeFile(paths[0], JSON.stringify(makePacket(baseline, candidate, review), null, 2) + '\n', { encoding: 'utf8', flag: 'wx' });
    await writeFile(paths[1], makeMarkdown(baseline, candidate, review) + '\n', { encoding: 'utf8', flag: 'wx' });
    console.log(JSON.stringify({ state: review.state, fingerprint: review.fingerprint, statistics: review.statistics, files: paths }, null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
