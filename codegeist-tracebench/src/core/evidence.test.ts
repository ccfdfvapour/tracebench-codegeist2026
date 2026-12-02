import { describe, expect, it, vi } from 'vitest';
import { DEMO_RUNS } from '../data/demo';
import { canonicalize, compareRuns, contentHash, makeMarkdown, makePacket, mergeRuns, pairedBootstrap, parseImport, runSchema } from './evidence';
const fresh = () => structuredClone(DEMO_RUNS);

describe('evidence validation and immutability', () => {
  it('validates and compares evidence when runtime code generation is prohibited', () => {
    vi.stubGlobal('Function', function () { throw new Error('Code generation prohibited by CSP'); });
    try { expect(compareRuns(DEMO_RUNS[0], DEMO_RUNS[2]).state).toBe('ready'); }
    finally { vi.unstubAllGlobals(); }
  });
  it('roundtrips honest synthetic fixtures', () => expect(parseImport(JSON.stringify(DEMO_RUNS))).toEqual(DEMO_RUNS));
  it('rejects duplicate replicate seeds', () => {
    const [b] = fresh(); b.replicates.push(b.replicates[0]);
    expect(() => runSchema.parse(b)).toThrow();
  });
  it('rejects NaN, infinity, missing provenance, extra fields and oversized imports', () => {
    const [b] = fresh(); b.replicates[0].value = NaN; expect(runSchema.safeParse(b).success).toBe(false);
    b.replicates[0].value = Infinity; expect(runSchema.safeParse(b).success).toBe(false);
    const { provenance: _p, ...missing } = DEMO_RUNS[0]; expect(runSchema.safeParse(missing).success).toBe(false);
    expect(runSchema.safeParse({ ...DEMO_RUNS[0], secret: 'unused' }).success).toBe(false);
    expect(() => parseImport(' '.repeat(1024 * 1024 + 1))).toThrow(/1 MB/);
  });
  it('never silently overwrites evidence', () => {
    const [b] = fresh(); b.replicates[0].value += 0.1;
    expect(() => mergeRuns(DEMO_RUNS, [b])).toThrow(/different evidence/);
    expect(mergeRuns(DEMO_RUNS, [DEMO_RUNS[0]])).toHaveLength(4);
    expect(() => parseImport(JSON.stringify([DEMO_RUNS[0], DEMO_RUNS[0]]))).toThrow(/Duplicate/);
  });
  it('hashes object key order deterministically, while preserving array order', () => {
    expect(contentHash({ b: 2, a: 1 })).toBe(contentHash({ a: 1, b: 2 }));
    expect(contentHash([1, 2])).not.toBe(contentHash([2, 1]));
    expect(canonicalize({ z: [{ b: 2, a: 1 }] })).toBe('{"z":[{"a":1,"b":2}]}');
  });
  it('does not silently hash undefined or nonfinite values as empty content or null', () => {
    expect(() => contentHash(undefined)).toThrow(/JSON/);
    expect(() => contentHash({ value: Infinity })).toThrow(/finite/);
  });
});

describe('comparability gate', () => {
  it('blocks the tempting gain from a mismatched sample set', () => {
    const review = compareRuns(DEMO_RUNS[0], DEMO_RUNS[1]);
    expect(review.state).toBe('blocked'); expect(review.statistics).toBeNull();
    expect(review.checks.find(c => c.id === 'samples')?.level).toBe('block');
  });
  it.each(['codeHash', 'metric', 'unit', 'direction', 'protocol'] as const)('blocks changed evaluator field %s', field => {
    const [b, , c] = fresh();
    if (field === 'codeHash') c.evaluation.codeHash = 'e'.repeat(64);
    else if (field === 'direction') c.evaluation.direction = 'lower';
    else c.evaluation[field] = 'changed';
    expect(compareRuns(b, c).statistics).toBeNull();
  });
  it('rejects test-selected checkpoints and mixed evidence origin', () => {
    const [b, , c] = fresh(); c.checkpoint.selection = 'test-best';
    expect(compareRuns(b, c).state).toBe('blocked');
    c.checkpoint.selection = 'validation-best'; c.provenance = 'user-supplied';
    expect(compareRuns(b, c).statistics).toBeNull();
  });
  it('does not silently intersect mismatched seed sets', () => {
    const [b, , c] = fresh(); c.replicates[0].seed = 99;
    expect(compareRuns(b, c).statistics).toBeNull();
  });
  it.each(['frozen-test', 'held_out', 'test_set', 'final-holdout'])('blocks checkpoint selection on %s', split => {
    const [b, , c] = fresh(); c.checkpoint.selectionSplit = split;
    expect(compareRuns(b, c).statistics).toBeNull();
  });
  it('blocks selection on the declared evaluation split even with a custom name', () => {
    const [b, , c] = fresh(); b.dataset.split = c.dataset.split = 'private-final';
    c.checkpoint.selectionSplit = 'private-final';
    expect(compareRuns(b, c).checks.find(x => x.id === 'checkpoint')?.level).toBe('block');
  });
  it('can pair seed order without ever reordering dataset samples', () => {
    const [b, , c] = fresh(); const expected = compareRuns(b, c).statistics;
    c.replicates.reverse(); expect(compareRuns(b, c).statistics).toEqual(expected);
    c.dataset.sampleOrderHash = 'f'.repeat(64); expect(compareRuns(b, c).statistics).toBeNull();
  });
  it('marks budget changes and insufficient coverage for review', () => {
    const [b, , c] = fresh(); c.training.steps *= 2;
    expect(compareRuns(b, c).state).toBe('needs-evidence');
    b.replicates = b.replicates.slice(0, 3); c.replicates = c.replicates.slice(0, 3);
    expect(compareRuns(b, c).checks.find(x => x.id === 'replicates')?.level).toBe('warning');
  });
  it('never compares a run against itself', () => expect(compareRuns(DEMO_RUNS[0], DEMO_RUNS[0]).statistics).toBeNull());
});

describe('statistics and export', () => {
  it('returns exact constant effects and deterministic resampling', () => {
    const interval = pairedBootstrap([2, 2, 2, 2, 2]); expect(interval[0]).toBeCloseTo(2); expect(interval[1]).toBeCloseTo(2);
    expect(pairedBootstrap([1, 2, 3, 4])).toEqual(pairedBootstrap([1, 2, 3, 4]));
    expect(() => pairedBootstrap([1])).toThrow();
  });
  it('uses the metric direction for lower-is-better metrics', () => {
    const [b, , c] = fresh(); b.evaluation.direction = c.evaluation.direction = 'lower';
    c.replicates = b.replicates.map(r => ({ ...r, value: r.value - 0.05 }));
    expect(compareRuns(b, c).statistics?.gain).toBeCloseTo(0.05);
  });
  it('withholds a relative percent for zero or negative baselines', () => {
    const [b, , c] = fresh(); b.replicates = b.replicates.map(r => ({ ...r, value: 0 }));
    expect(compareRuns(b, c).statistics?.relativeGain).toBeNull();
  });
  it('does not overstate an uncertain or practically small gain', () => {
    const [b, , c] = fresh(); c.replicates = b.replicates.map(r => ({ ...r, value: r.value + 0.0001 }));
    expect(compareRuns(b, c).state).toBe('needs-evidence');
  });
  it('exposes synthetic origin, method limitations, and evidence digests in exports', () => {
    const [b, , c] = fresh(); const review = compareRuns(b, c);
    expect(review.state).toBe('ready');
    expect(makeMarkdown(b, c, review)).toContain('DEMONSTRATION ONLY');
    const packet = makePacket(b, c, review);
    expect(packet.review.fingerprint).toBe(review.fingerprint);
    expect(packet.limitations.join(' ')).toContain('not dataset sampling uncertainty');
    expect(review.fingerprint).not.toBe(compareRuns(b, c, { ...review.policy, minAbsoluteGain: 0.02 }).fingerprint);
  });
});
