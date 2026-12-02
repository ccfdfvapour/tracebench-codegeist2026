import { contentHash, type Run } from '../core/evidence';

const baseline: Run = {
  schemaVersion: 1, id: 'fieldvision-baseline', name: 'FieldVision · baseline', model: 'ResNet-18 + late fusion', createdAt: '2026-12-01T10:00:00Z', provenance: 'synthetic', task: 'Low-light roadside object detection',
  dataset: { name: 'RoadsideLab', version: 'v3.2', split: 'frozen-test', sampleCount: 2400, sampleOrderHash: contentHash('demo ordered sample identities v3.2') },
  evaluation: { codeHash: contentHash('demo evaluator 2026-11'), protocol: 'matched-seed-v1', metric: 'mAP@0.5', unit: 'score', direction: 'higher' },
  training: { steps: 24000, dataVersion: 'roadside-train-v3.2', precision: 'bf16' },
  checkpoint: { selection: 'validation-best', selectionSplit: 'validation', artifactHash: contentHash('demo baseline artifact') },
  replicates: [0.681, 0.692, 0.677, 0.688, 0.684, 0.695, 0.680, 0.687].map((value, i) => ({ seed: [11, 23, 37, 41, 53, 67, 79, 83][i], value })),
  notes: 'Synthetic fixture for demonstrating review workflows. All metrics, models, artifacts, and issue context in this workspace are illustrative.',
};

const candidate: Run = { ...structuredClone(baseline), id: 'fieldvision-gated-fusion', name: 'Gated fusion · matched rerun', model: 'ResNet-18 + gated fusion', createdAt: '2026-12-01T14:40:00Z', checkpoint: { ...baseline.checkpoint, artifactHash: contentHash('demo matched candidate') }, replicates: baseline.replicates.map((r, i) => ({ seed: r.seed, value: [0.718, 0.724, 0.711, 0.721, 0.719, 0.730, 0.716, 0.722][i] })), notes: 'Synthetic candidate with matched evaluation conditions and repeated seeds.' };
const drifted: Run = { ...structuredClone(candidate), id: 'fieldvision-mixed-split', name: 'Gated fusion · first pass', createdAt: '2026-12-01T12:00:00Z', dataset: { ...baseline.dataset, sampleCount: 2200, sampleOrderHash: contentHash('different synthetic sample order') }, replicates: baseline.replicates.map(r => ({ seed: r.seed, value: r.value + 0.092 })), notes: 'Synthetic failure case: a headline gain conceals an altered evaluation sample set.' };
const sparse: Run = { ...structuredClone(candidate), id: 'fieldvision-single-seed', name: 'Attention fusion · pilot', model: 'ResNet-18 + attention fusion', createdAt: '2026-12-01T11:00:00Z', replicates: [candidate.replicates[0]], notes: 'Synthetic incomplete run. A single seed cannot establish a robust gain.' };
export const DEMO_RUNS: Run[] = [baseline, drifted, candidate, sparse];
export const DEMO_ISSUES = [
  { key: 'RD-142', title: 'Validate gated fusion before the field trial', status: 'In review', owner: 'Research team', runId: drifted.id, baselineId: baseline.id },
  { key: 'RD-146', title: 'Review the controlled fusion rerun', status: 'Ready for review', owner: 'Perception team', runId: candidate.id, baselineId: baseline.id },
  { key: 'RD-151', title: 'Expand attention-fusion seed coverage', status: 'In progress', owner: 'Research team', runId: sparse.id, baselineId: baseline.id },
];
