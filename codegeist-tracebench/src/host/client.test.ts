import { describe, expect, it, vi } from 'vitest';
import { compareRuns, DEFAULT_POLICY, makePacket } from '../core/evidence';
import { DEMO_RUNS } from '../data/demo';
import { connectJira } from './client';

function fixture() {
  const baseline = DEMO_RUNS[0], candidate = DEMO_RUNS[2];
  const packet = makePacket(baseline, candidate, compareRuns(baseline, candidate), 'RD-142');
  const bridge = { getContext: vi.fn(async () => ({ accountId: 'do-not-forward', installation: { id: 'do-not-forward' }, extension: { issue: { id: '10142', key: 'RD-142' } } })), invoke: vi.fn<(...args: unknown[]) => Promise<unknown>>() };
  return { baseline, candidate, packet, bridge };
}

describe('Jira browser bridge client', () => {
  it('rejects missing issue context instead of falling back to a synthetic issue', async () => {
    await expect(connectJira({ getContext: async () => ({}), invoke: vi.fn() })).rejects.toThrow();
  });
  it('sends evidence and issue key only, never browser identity or permissions', async () => {
    const f = fixture(); const host = await connectJira(f.bridge);
    f.bridge.invoke.mockResolvedValue({ fingerprint: f.packet.fingerprint, created: true });
    await host.save(f.baseline, f.candidate, DEFAULT_POLICY);
    expect(f.bridge.invoke).toHaveBeenCalledWith('tracebench.save', { issueKey: 'RD-142', baseline: f.baseline, candidate: f.candidate, policy: DEFAULT_POLICY });
    expect(JSON.stringify(f.bridge.invoke.mock.calls)).not.toContain('do-not-forward');
  });
  it('rejects a receipt for a different comparison and preserves permission errors', async () => {
    const f = fixture(); const host = await connectJira(f.bridge);
    f.bridge.invoke.mockResolvedValue({ fingerprint: 'a'.repeat(64), created: true });
    await expect(host.save(f.baseline, f.candidate, DEFAULT_POLICY)).rejects.toThrow(/does not match/);
    const error = new Error('No edit permission'); f.bridge.invoke.mockRejectedValue(error);
    await expect(host.save(f.baseline, f.candidate, DEFAULT_POLICY)).rejects.toBe(error);
  });
  it('prevents saving into an old issue after the host view changes', async () => {
    const f = fixture(); const host = await connectJira(f.bridge);
    f.bridge.getContext.mockResolvedValue({ accountId: 'ignored', installation: { id: 'ignored' }, extension: { issue: { id: '10199', key: 'RD-199' } } });
    await expect(host.save(f.baseline, f.candidate, DEFAULT_POLICY)).rejects.toThrow(/issue changed/);
    expect(f.bridge.invoke).not.toHaveBeenCalled();
  });
  it('recomputes a retrieved packet and permits its historical issue key after a move', async () => {
    const f = fixture(); f.bridge.getContext.mockResolvedValue({ accountId: 'ignored', installation: { id: 'ignored' }, extension: { issue: { id: '10142', key: 'NEW-142' } } });
    const host = await connectJira(f.bridge); f.bridge.invoke.mockResolvedValue(f.packet);
    expect(await host.read(f.packet.fingerprint)).toEqual(f.packet);
    expect(f.bridge.invoke).toHaveBeenCalledWith('tracebench.read', { issueKey: 'NEW-142', fingerprint: f.packet.fingerprint });
  });
  it('rejects tampered derived results and invalid fingerprints before importing', async () => {
    const f = fixture(); const host = await connectJira(f.bridge);
    await expect(host.read('invalid')).rejects.toThrow(); expect(f.bridge.invoke).not.toHaveBeenCalled();
    const damaged = structuredClone(f.packet); damaged.review.state = 'blocked'; f.bridge.invoke.mockResolvedValue(damaged);
    await expect(host.read(f.packet.fingerprint)).rejects.toThrow(/integrity/);
  });
});
