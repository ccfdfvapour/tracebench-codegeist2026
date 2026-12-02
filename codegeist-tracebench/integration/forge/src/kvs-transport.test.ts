import { afterEach, describe, expect, it, vi } from 'vitest';
import { ForgeKvsAPIError } from '@forge/kvs';
import { DEMO_RUNS } from '../../../src/data/demo';
import { ReviewService } from '../../../src/service/review-service';
import { ForgeImmutablePackets } from './adapters';

// Exercise the installed KVS SDK's real JSON request/response and error mapping.
// Only the Forge network transport is replaced. This is not a cloud emulator.
function fixture() {
  const rows = new Map<string, unknown>();
  const transport = vi.fn(async (_routeContext: unknown, path: string, options: { body: string; method: string }) => {
    expect(options.method).toBe('POST');
    const body = JSON.parse(options.body);
    if (path === '/api/v1/set') {
      expect(body.options).toEqual({ keyPolicy: 'FAIL_IF_EXISTS' });
      if (rows.has(body.key)) return new Response(JSON.stringify({ code: 'fixture-conflict', message: 'Existing key' }), { status: 409 });
      rows.set(body.key, body.value);
      return new Response(null, { status: 204 });
    }
    if (path === '/api/v1/get') {
      return rows.has(body.key)
        ? new Response(JSON.stringify({ key: body.key, value: rows.get(body.key) }), { status: 200 })
        : new Response(JSON.stringify({ code: 'KEY_NOT_FOUND', message: 'Missing key' }), { status: 404 });
    }
    throw new Error('Unexpected transport path');
  });
  vi.stubGlobal('__forge_fetch__', transport);
  vi.stubGlobal('__forge_runtime__', undefined);
  vi.stubEnv('FORGE_LOCAL_STORAGE', '0');
  const service = new ReviewService({ requireAccess: async () => ({ id: '10142', key: 'RD-142' }) }, new ForgeImmutablePackets());
  const context = { accountId: 'fixture-user', installationId: 'fixture-installation' };
  const input = { issueKey: 'RD-142', baseline: DEMO_RUNS[0], candidate: DEMO_RUNS[2] };
  return { rows, transport, service, context, input };
}
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('installed KVS SDK transport contract', () => {
  it('preserves one immutable record across concurrent saves through the actual SDK', async () => {
    const f = fixture();
    const result = await Promise.all([f.service.save(f.input, f.context), f.service.save(f.input, f.context)]);
    expect(result.map(x => x.created).sort()).toEqual([false, true]);
    expect(result[0].fingerprint).toBe(result[1].fingerprint); expect(f.rows.size).toBe(1);
    const restored = await f.service.read({ issueKey: 'RD-142', fingerprint: result[0].fingerprint }, f.context);
    expect(restored.review.state).toBe('ready'); expect(restored.baseline).toEqual(f.input.baseline);
  });
  it('rejects a tampered existing packet on an idempotent save', async () => {
    const f = fixture(); await f.service.save(f.input, f.context);
    const value = f.rows.values().next().value as { review: { state: string } }; value.review.state = 'blocked';
    await expect(f.service.save(f.input, f.context)).rejects.toThrow(/integrity/);
    expect(f.rows.size).toBe(1); expect(value.review.state).toBe('blocked');
  });
  it('maps a real SDK missing-key response to no packet, without disclosing other records', async () => {
    const f = fixture();
    await expect(f.service.read({ issueKey: 'RD-142', fingerprint: 'a'.repeat(64) }, f.context)).rejects.toThrow(/No review packet/);
  });
  it('preserves SDK quota errors and never attempts a fallback write', async () => {
    const f = fixture();
    f.transport.mockResolvedValueOnce(new Response(JSON.stringify({ code: 'RATE_LIMIT_EXCEEDED', message: 'Retry later' }), { status: 429 }));
    await expect(f.service.save(f.input, f.context)).rejects.toBeInstanceOf(ForgeKvsAPIError);
    expect(f.transport).toHaveBeenCalledTimes(1); expect(f.rows.size).toBe(0);
  });
});
