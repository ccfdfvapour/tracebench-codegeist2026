import { z } from 'zod';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';

// Forge and the local preview prohibit eval. Use Zod's interpreted validators.
z.config({ jitless: true });

const text = z.string().trim().min(1).max(160);
const digest = z.string().regex(/^[a-f0-9]{64}$/, 'Use a 64-character SHA-256 digest.');
export const runSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{1,63}$/),
  name: text,
  model: text,
  createdAt: z.iso.datetime({ offset: true }),
  provenance: z.enum(['synthetic', 'user-supplied']),
  task: text,
  dataset: z.object({ name: text, version: text, split: text, sampleCount: z.number().int().positive().max(1e9), sampleOrderHash: digest }).strict(),
  evaluation: z.object({ codeHash: digest, protocol: text, metric: text, unit: text, direction: z.enum(['higher', 'lower']) }).strict(),
  training: z.object({ steps: z.number().int().positive().max(1e12), dataVersion: text, precision: text }).strict(),
  checkpoint: z.object({ selection: z.enum(['validation-best', 'last', 'test-best']), selectionSplit: text, artifactHash: digest }).strict(),
  replicates: z.array(z.object({ seed: z.number().int().nonnegative().max(2147483647), value: z.number().finite().min(-1e15).max(1e15) }).strict()).min(1).max(200),
  notes: z.string().max(2000).default(''),
}).strict().superRefine((run, ctx) => {
  if (new Set(run.replicates.map(x => x.seed)).size !== run.replicates.length) {
    ctx.addIssue({ code: 'custom', path: ['replicates'], message: 'Each replicate seed must be unique; repeated seeds cannot increase evidence.' });
  }
});
export type Run = z.infer<typeof runSchema>;
export type Level = 'pass' | 'warning' | 'block';
export type Check = { id: string; title: string; level: Level; detail: string; action?: string };
export type Policy = { minReplicates: number; minAbsoluteGain: number; requireMatchedBudget: boolean };
export const DEFAULT_POLICY: Policy = { minReplicates: 5, minAbsoluteGain: 0.01, requireMatchedBudget: true };
export type Comparison = {
  baselineId: string; candidateId: string; state: 'ready' | 'needs-evidence' | 'blocked';
  checks: Check[]; baselineMean: number; candidateMean: number;
  statistics: null | { n: number; gain: number; relativeGain: number | null; interval: [number, number]; deltas: {seed: number; gain: number}[] };
  headline: string; policy: Policy; fingerprint: string;
};

export function canonicalize(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'number' && !Number.isFinite(value)) throw new Error('Content hashes require finite JSON values.');
    const encoded = JSON.stringify(value);
    if (encoded === undefined) throw new Error('Content hashes require JSON values.');
    return encoded;
  }
  if (Array.isArray(value)) return '[' + value.map(canonicalize).join(',') + ']';
  return '{' + Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([k, v]) => JSON.stringify(k) + ':' + canonicalize(v)).join(',') + '}';
}
export function contentHash(value: unknown): string { return bytesToHex(sha256(new TextEncoder().encode(canonicalize(value)))); }
export function mean(values: number[]): number { return values.reduce((a, b) => a + b / values.length, 0); }
export function formatValue(value: number, digits = 4): string { return Number.isFinite(value) ? value.toFixed(digits) : 'Unavailable'; }

/** Percentile paired bootstrap across independent replicate seeds, NOT dataset samples. */
export function pairedBootstrap(deltas: number[], resamples = 5000): [number, number] {
  if (deltas.length < 2 || deltas.some(x => !Number.isFinite(x))) throw new Error('At least two finite replicate differences are required.');
  if (!Number.isInteger(resamples) || resamples < 1000 || resamples > 20000) throw new Error('Use 1,000–20,000 bootstrap resamples.');
  let state = 17012026;
  const random = () => { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; return (state >>> 0) / 4294967296; };
  const estimates = Array.from({ length: resamples }, () => {
    let estimate = 0;
    for (let i = 0; i < deltas.length; i++) estimate += deltas[Math.floor(random() * deltas.length)] / deltas.length;
    return estimate;
  }).sort((a, b) => a - b);
  const quantile = (q: number) => {
    const i = (estimates.length - 1) * q;
    const lower = Math.floor(i), upper = Math.ceil(i);
    return estimates[lower] + (estimates[upper] - estimates[lower]) * (i - lower);
  };
  return [quantile(0.025), quantile(0.975)];
}

export function compareRuns(baseInput: Run, candidateInput: Run, policyInput: Policy = DEFAULT_POLICY): Comparison {
  const base = runSchema.parse(baseInput), candidate = runSchema.parse(candidateInput);
  const policy = z.object({ minReplicates: z.number().int().min(3).max(200), minAbsoluteGain: z.number().finite().min(0).max(1e12), requireMatchedBudget: z.boolean() }).strict().parse(policyInput);
  const checks: Check[] = [];
  const check = (id: string, title: string, ok: boolean, pass: string, fail: string, action: string, level: Level = 'block') =>
    checks.push({ id, title, level: ok ? 'pass' : level, detail: ok ? pass : fail, ...(ok ? {} : { action }) });
  check('different-run', 'Independent run records', base.id !== candidate.id && contentHash(base) !== contentHash(candidate), 'Two distinct run records selected.', 'A run cannot be its own baseline.', 'Choose a different baseline.');
  check('task', 'Same prediction task', base.task === candidate.task, base.task, 'These runs describe different prediction tasks.', 'Use a baseline for the same task.');
  check('dataset', 'Dataset & evaluation split', base.dataset.name === candidate.dataset.name && base.dataset.version === candidate.dataset.version && base.dataset.split === candidate.dataset.split, `${base.dataset.name} · ${base.dataset.version} · ${base.dataset.split}`, 'Dataset name, version, or evaluation split differs.', 'Re-evaluate the candidate on the baseline dataset and split.');
  check('samples', 'Sample identity & order', base.dataset.sampleCount === candidate.dataset.sampleCount && base.dataset.sampleOrderHash === candidate.dataset.sampleOrderHash,
    `${base.dataset.sampleCount.toLocaleString('en-US')} samples; ordered sample digest matches.`, 'Sample count or ordered sample digest differs. Metrics may refer to different observations.', 'Re-evaluate with the exact baseline sample IDs and order. Do not sort or re-match samples.');
  check('metric', 'Metric definition', canonicalize(base.evaluation) === canonicalize(candidate.evaluation), `${base.evaluation.metric} · ${base.evaluation.direction} is better; evaluator digest matches.`, 'Evaluator code, protocol, metric, units, or direction differs.', 'Use the same evaluator, protocol, metric units, and direction.');
  const testPicked = [base, candidate].some(r => r.checkpoint.selection === 'test-best' ||
    /(^|[^a-z])(test|holdout|held[\s_-]*out)([^a-z]|$)/i.test(r.checkpoint.selectionSplit) ||
    r.checkpoint.selectionSplit.toLowerCase() === r.dataset.split.toLowerCase());
  check('checkpoint', 'Checkpoint selection', !testPicked, 'Neither run declares selection on a test or held-out split.', 'A checkpoint was selected using held-out evaluation results.', 'Select the checkpoint using training/validation data and evaluate an untouched test set.');
  check('selection-policy', 'Matched checkpoint policy', base.checkpoint.selection === candidate.checkpoint.selection && base.checkpoint.selectionSplit === candidate.checkpoint.selectionSplit,
    `Both use ${base.checkpoint.selection} on ${base.checkpoint.selectionSplit}.`, 'Checkpoint selection policies differ.', 'Use a matched checkpoint-selection policy or document why this comparison is appropriate.', 'warning');
  const budgetsMatch = canonicalize(base.training) === canonicalize(candidate.training);
  check('budget', 'Training budget & precision', budgetsMatch || !policy.requireMatchedBudget,
    budgetsMatch ? `${base.training.steps.toLocaleString('en-US')} steps · ${base.training.precision} · same training data version.` : 'Unmatched training budgets explicitly allowed by review policy.',
    'Training steps, data version, or numerical precision differs.', 'Match training budget, training data, and precision for this controlled comparison.', 'warning');
  const baseSeeds = new Set(base.replicates.map(r => r.seed));
  const sameSeeds = base.replicates.length === candidate.replicates.length && candidate.replicates.every(r => baseSeeds.has(r.seed));
  check('pairing', 'Paired replicate seeds', sameSeeds, `${base.replicates.length} matching seed identifiers.`, 'Replicate seed sets differ. No partial intersection or unpaired estimate is reported.', 'Run the full matching seed set; preserve replicate identifiers.');
  check('replicates', 'Replicate coverage', Math.min(base.replicates.length, candidate.replicates.length) >= policy.minReplicates,
    `At least ${policy.minReplicates} replicates per run.`, `Review policy requires ${policy.minReplicates} independent replicates per run.`, 'Add independent repeated runs before drawing a robust conclusion.', 'warning');
  check('provenance', 'Evidence origin', base.provenance === candidate.provenance,
    base.provenance === 'synthetic' ? 'Synthetic example data. Not evidence of a real model improvement.' : 'User-supplied manifests. Artifact contents have not been independently verified.',
    'Synthetic and user-supplied evidence cannot support one comparison.', 'Compare evidence with the same origin.');

  const baselineMean = mean(base.replicates.map(r => r.value));
  const candidateMean = mean(candidate.replicates.map(r => r.value));
  let statistics: Comparison['statistics'] = null;
  if (!checks.some(c => c.level === 'block') && sameSeeds && base.replicates.length >= 2) {
    const bySeed = new Map(candidate.replicates.map(r => [r.seed, r.value]));
    const sign = base.evaluation.direction === 'higher' ? 1 : -1;
    const deltas = [...base.replicates].sort((a, b) => a.seed - b.seed).map(r => ({ seed: r.seed, gain: sign * (bySeed.get(r.seed)! - r.value) }));
    const gain = mean(deltas.map(r => r.gain));
    const interval = pairedBootstrap(deltas.map(r => r.gain));
    statistics = { n: deltas.length, gain, relativeGain: baselineMean > 0 ? gain / baselineMean : null, interval, deltas };
    check('improvement', 'Practical improvement', interval[0] >= policy.minAbsoluteGain,
      `95% seed-bootstrap interval clears the ${formatValue(policy.minAbsoluteGain)} ${base.evaluation.unit} minimum gain.`,
      `The 95% seed-bootstrap interval does not clear the ${formatValue(policy.minAbsoluteGain)} ${base.evaluation.unit} minimum gain.`,
      'Collect more evidence or revise the candidate; do not describe the result as an established gain.', 'warning');
  }
  const state = checks.some(c => c.level === 'block') ? 'blocked' : checks.some(c => c.level === 'warning') ? 'needs-evidence' : 'ready';
  const headline = state === 'blocked' ? 'This comparison is not valid yet.' : state === 'needs-evidence' ? 'More evidence is needed for this claim.' : base.provenance === 'synthetic' ? 'Example comparison passes the review policy.' : 'Evidence meets the stated review policy.';
  return { baselineId: base.id, candidateId: candidate.id, state, checks, baselineMean, candidateMean, statistics, headline, policy,
    fingerprint: contentHash({ engine: 'tracebench-v1', baseline: contentHash(base), candidate: contentHash(candidate), policy }) };
}

export function parseImport(raw: string): Run[] {
  if (new TextEncoder().encode(raw).length > 1024 * 1024) throw new Error('Evidence imports are limited to 1 MB.');
  let value: unknown;
  try { value = JSON.parse(raw); } catch { throw new Error('This file is not valid JSON. Download an example manifest to see the format.'); }
  const result = z.array(runSchema).min(1).max(50).safeParse(Array.isArray(value) ? value : [value]);
  if (!result.success) {
    const first = result.error.issues[0];
    throw new Error(`Invalid evidence at ${first.path.join('.')}: ${first.message}`);
  }
  if (new Set(result.data.map(r => r.id)).size !== result.data.length) throw new Error('Duplicate run IDs in the same import. Each run must have a unique ID.');
  return result.data;
}

export function mergeRuns(existing: Run[], incoming: Run[]): Run[] {
  const byId = new Map(existing.map(r => [r.id, r]));
  for (const input of incoming) {
    const run = runSchema.parse(input);
    const old = byId.get(run.id);
    if (old && contentHash(old) !== contentHash(run)) throw new Error(`Run ${run.id} already exists with different evidence. Use a new ID; saved evidence cannot be silently replaced.`);
    byId.set(run.id, run);
  }
  if (byId.size > 50) throw new Error('This review workspace supports at most 50 runs. Export evidence before creating a new workspace.');
  return [...byId.values()];
}

export function makePacket(base: Run, candidate: Run, comparison: Comparison, issueKey?: string) {
  return {
    schemaVersion: 1, kind: 'tracebench-decision-packet', engine: 'tracebench-v1',
    fingerprint: comparison.fingerprint, issueKey: issueKey ?? null,
    provenance: base.provenance, baseline: base, candidate, review: comparison,
    limitations: [
      'Metrics and artifact digests are supplied by the manifest author; original datasets and model files are not independently inspected.',
      'The 95% percentile bootstrap uses 5,000 deterministic resamples of paired seed differences. It quantifies seed variability, not dataset sampling uncertainty.',
      'Seed identifiers must describe genuinely paired, independent repeated experiments; matching IDs alone cannot prove the experimental design.',
      'A passed policy is a review aid, not proof of scientific validity or permission to release a model.',
      ...(base.provenance === 'synthetic' ? ['These manifests are synthetic demonstration data and do not establish a real performance improvement.'] : []),
    ],
  };
}

export function makeMarkdown(base: Run, candidate: Run, comparison: Comparison, issueKey?: string): string {
  const safe = (s: string) => s.replace(/[\r\n|<>]/g, ' ').replace(/[`*_[\]#!]/g, '');
  const stats = comparison.statistics;
  return [`# TraceBench evidence review${issueKey ? ` · ${safe(issueKey)}` : ''}`, '',
    `**${comparison.state.toUpperCase()}** — ${comparison.headline}`, '',
    `Baseline: ${safe(base.name)} (${base.id})`, `Candidate: ${safe(candidate.name)} (${candidate.id})`,
    `Evidence origin: ${base.provenance}. ${base.provenance === 'synthetic' ? 'DEMONSTRATION ONLY; no real performance claim.' : 'Author-supplied, not independently verified.'}`, '',
    `Metric: ${safe(base.evaluation.metric)} (${safe(base.evaluation.unit)}, ${base.evaluation.direction} is better).`,
    `Run means: ${formatValue(comparison.baselineMean)} → ${formatValue(comparison.candidateMean)}.`,
    stats ? `Paired gain: ${formatValue(stats.gain)}; 95% seed-bootstrap interval [${stats.interval.map(v => formatValue(v)).join(', ')}]; ${stats.n} paired seeds.` : 'No comparative gain is reported because comparability or replicate coverage is insufficient.', '',
    '## Review checks', ...comparison.checks.map(c => `- [${c.level.toUpperCase()}] ${c.title}: ${safe(c.detail)}${c.action ? ` Next: ${safe(c.action)}` : ''}`), '',
    '## Method and limits', ...makePacket(base, candidate, comparison).limitations.map(l => `- ${l}`), '',
    `Policy: minimum ${comparison.policy.minReplicates} replicates; absolute gain threshold ${comparison.policy.minAbsoluteGain}; matched budget ${comparison.policy.requireMatchedBudget}.`,
    `Decision fingerprint: ${comparison.fingerprint}`, `Baseline content SHA-256: ${contentHash(base)}`, `Candidate content SHA-256: ${contentHash(candidate)}`, '',
    'Prepared for human review. No Jira comment or transition is performed by this export.',
  ].join('\n');
}
