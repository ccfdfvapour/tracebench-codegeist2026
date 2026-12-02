import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asApp, asUser, getAppContext } from '@forge/api';
import { ForgeKvsAPIError, kvs } from '@forge/kvs';
import { compareRuns, makePacket } from '../../../src/core/evidence';
import { DEMO_RUNS } from '../../../src/data/demo';
import { ForgeImmutablePackets, ForgeIssueAuthorization, MAX_PACKET_BYTES, trustedFunctionInvocation, trustedInvocation } from './adapters';
import { explainEvidence, handler } from './index';

// Explicit mock types avoid selecting the metadata overload of kvs.get.
const storeMock = vi.hoisted(() => ({ get: vi.fn<(key: string) => Promise<unknown>>(), set: vi.fn() }));

vi.mock('@forge/api', async importOriginal => {
  const original = await importOriginal<typeof import('@forge/api')>();
  return { ...original, getAppContext: vi.fn(), asUser: vi.fn(), asApp: vi.fn() };
});
vi.mock('@forge/kvs', async importOriginal => {
  const original = await importOriginal<typeof import('@forge/kvs')>();
  return { ...original, kvs: storeMock };
});

const actor = { accountId: 'fixture-user', installationId: 'fixture-installation' };
const requestJira = vi.fn();
const input = { issueKey: 'RD-142', baseline: DEMO_RUNS[0], candidate: DEMO_RUNS[2] };
const packet = () => makePacket(input.baseline, input.candidate, compareRuns(input.baseline, input.candidate), 'RD-142');
const jsonResponse = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
const invoke = (functionKey: string, payload: unknown) => handler(
  { call: { functionKey, payload }, context: { accountId: 'untrusted-first-argument' } } as Parameters<typeof handler>[0],
  { principal: { accountId: actor.accountId } },
);
const conflict = (status = 409, httpPath = '/api/v1/set') => new ForgeKvsAPIError(
  { status, statusText: 'fixture', httpMethod: 'POST', httpPath }, { code: 'fixture-code-not-used', message: 'fixture' },
);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getAppContext).mockReturnValue({ installationAri: { toString: () => actor.installationId } } as ReturnType<typeof getAppContext>);
  vi.mocked(asUser).mockReturnValue({ requestJira } as unknown as ReturnType<typeof asUser>);
  requestJira.mockImplementation(async (path: { value?: string }) => {
    const url = path.value ?? String(path);
    return url.includes('mypermissions')
      ? jsonResponse({ permissions: { EDIT_ISSUES: { havePermission: true } } })
      : jsonResponse({ id: '10142', key: 'RD-142', fields: { status: { name: 'In progress' } } });
  });
});
afterEach(() => { expect(asApp).not.toHaveBeenCalled(); });

describe('Forge SDK adapters (transport mocked; no cloud claim)', () => {
  it('takes installation identity from the backend SDK, ignoring supplied identity', () => {
    expect(trustedInvocation({ accountId: actor.accountId, installationId: 'attacker' })).toEqual(actor);
    expect(() => trustedInvocation({ payload: { accountId: 'attacker' } })).toThrow();
    expect(() => trustedInvocation({ accountId: '' })).toThrow();
  });
  it('rejects a substituted service actor before issuing any API request', async () => {
    await expect(new ForgeIssueAuthorization(actor).requireAccess({ ...actor, accountId: 'other' }, 'RD-142', 'read')).rejects.toThrow(/access/);
    expect(requestJira).not.toHaveBeenCalled();
  });
  it('uses the runtime principal for direct actions, never an admin actor or legacy top-level field', () => {
    expect(trustedFunctionInvocation({ principal: { accountId: actor.accountId }, actorAccountId: 'admin', accountId: 'other' })).toEqual(actor);
    expect(() => trustedFunctionInvocation({ accountId: actor.accountId })).toThrow();
    expect(() => trustedFunctionInvocation({ actorAccountId: 'admin' })).toThrow();
  });
  it('returns the canonical issue identity after a move, dropping all other fields', async () => {
    requestJira.mockResolvedValueOnce(jsonResponse({ id: '10142', key: 'NEW-142', fields: { description: 'Private text' } }));
    const issue = await new ForgeIssueAuthorization(actor).requireAccess(actor, 'RD-142', 'read');
    expect(issue).toEqual({ id: '10142', key: 'NEW-142' });
    expect(asUser).toHaveBeenCalledWith();
    expect(requestJira).toHaveBeenCalledTimes(1);
  });
  it('checks edit permission on the canonical issue ID, never just project permission', async () => {
    await new ForgeIssueAuthorization(actor).requireAccess(actor, 'RD-142', 'edit');
    const path = requestJira.mock.calls[1][0];
    expect(path.value ?? String(path)).toBe('/rest/api/3/mypermissions?issueId=10142&permissions=EDIT_ISSUES');
  });
  it.each([401, 403, 404])('rejects inaccessible issue HTTP %i before consulting storage', async status => {
    requestJira.mockResolvedValueOnce(jsonResponse({ error: 'not disclosed' }, status));
    await expect(invoke('tracebench.save', input)).rejects.toThrow(/access/);
    expect(kvs.get).not.toHaveBeenCalled(); expect(kvs.set).not.toHaveBeenCalled();
  });
  it('rejects malformed or denied edit permission and propagates Jira outages', async () => {
    requestJira.mockResolvedValueOnce(jsonResponse({ id: '10142', key: 'RD-142' }))
      .mockResolvedValueOnce(jsonResponse({ permissions: { EDIT_ISSUES: { havePermission: 'true' } } }));
    await expect(new ForgeIssueAuthorization(actor).requireAccess(actor, 'RD-142', 'edit')).rejects.toThrow(/access/);
    requestJira.mockResolvedValueOnce(jsonResponse({}, 503));
    await expect(new ForgeIssueAuthorization(actor).requireAccess(actor, 'RD-142', 'read')).rejects.toThrow(/503/);
  });
  it('uses one conditional write, without a check-then-set race or a TTL', async () => {
    const value = packet();
    expect(await new ForgeImmutablePackets().insertIfAbsent('fixture-key', value)).toBe(true);
    expect(kvs.set).toHaveBeenCalledWith('fixture-key', value, { keyPolicy: 'FAIL_IF_EXISTS' });
    expect(kvs.get).not.toHaveBeenCalled();
  });
  it('recognizes a SET conflict only when an existing value is actually present', async () => {
    const store = new ForgeImmutablePackets();
    vi.mocked(kvs.set).mockRejectedValue(conflict()); storeMock.get.mockResolvedValue(packet());
    expect(await store.insertIfAbsent('fixture-key', packet())).toBe(false);
    storeMock.get.mockResolvedValue(undefined);
    await expect(store.insertIfAbsent('fixture-key', packet())).rejects.toBeInstanceOf(ForgeKvsAPIError);
  });
  it.each([429, 500, 403])('does not mask storage HTTP %i as an idempotent retry', async status => {
    const error = conflict(status); vi.mocked(kvs.set).mockRejectedValue(error);
    await expect(new ForgeImmutablePackets().insertIfAbsent('fixture-key', packet())).rejects.toBe(error);
    expect(kvs.get).not.toHaveBeenCalled();
  });
  it('rejects forged/plain error objects and conflicts from another operation', async () => {
    for (const error of [{ responseDetails: { status: 409, httpMethod: 'POST', httpPath: '/api/v1/set' } }, conflict(409, '/api/v1/transaction')]) {
      vi.mocked(kvs.set).mockRejectedValue(error);
      await expect(new ForgeImmutablePackets().insertIfAbsent('fixture-key', packet())).rejects.toBe(error);
    }
    expect(kvs.get).not.toHaveBeenCalled();
  });
  it('enforces the packet cap in UTF-8 bytes before sending data', async () => {
    const value = structuredClone(packet()); value.baseline.notes = '汉'.repeat(Math.ceil(MAX_PACKET_BYTES / 3));
    await expect(new ForgeImmutablePackets().insertIfAbsent('fixture-key', value)).rejects.toThrow(/200 KiB/);
    expect(kvs.set).not.toHaveBeenCalled();
  });
  it('runs the real resolver dispatcher, core comparison and SDK storage adapter together', async () => {
    const saved = await invoke('tracebench.save', input);
    expect(saved).toEqual({ created: true, fingerprint: packet().fingerprint });
    expect(kvs.set).toHaveBeenCalledTimes(1);
    const key = vi.mocked(kvs.set).mock.calls[0][0]; expect(key).toContain(':10142:');
    storeMock.get.mockResolvedValue(packet());
    const result = await invoke('tracebench.read', { issueKey: 'RD-142', fingerprint: packet().fingerprint });
    expect(result).toEqual(packet());
  });
  it('rejects a resolver invocation that supplies an actor only in its first argument', async () => {
    await expect(handler({ call: { functionKey: 'tracebench.preview', payload: input }, context: { accountId: actor.accountId } } as Parameters<typeof handler>[0])).rejects.toThrow();
    expect(requestJira).not.toHaveBeenCalled(); expect(kvs.get).not.toHaveBeenCalled();
  });
  it('never takes a Rovo actor from payload.context and returns only computed facts', async () => {
    const payload = { issueKey: 'RD-142', fingerprint: packet().fingerprint, context: { accountId: 'attacker', installationId: 'attacker' } };
    await expect(explainEvidence(payload, {})).rejects.toThrow();
    expect(requestJira).not.toHaveBeenCalled();
    storeMock.get.mockResolvedValue(packet());
    const facts = await explainEvidence(payload, { principal: { accountId: actor.accountId } });
    expect(facts.fingerprint).toBe(packet().fingerprint); expect(facts.origin).toBe('synthetic');
    expect(kvs.set).not.toHaveBeenCalled();
    await expect(explainEvidence({ ...payload, accountId: 'attacker' }, { principal: { accountId: actor.accountId } })).rejects.toThrow();
  });
  it('accepts real Rovo envelope metadata without trusting, storing or returning it', async () => {
    storeMock.get.mockResolvedValue(packet());
    const metadata = { orgId: 'untrusted-organization', contextToken: 'fake-test-token-never-a-credential' };
    const payload = { issueKey: 'RD-142', fingerprint: packet().fingerprint, ...metadata };
    await expect(explainEvidence(payload, {})).rejects.toThrow();
    expect(requestJira).not.toHaveBeenCalled();
    const result = await explainEvidence(payload, { principal: { accountId: actor.accountId } });
    expect(result.fingerprint).toBe(packet().fingerprint);
    expect(JSON.stringify(result)).not.toContain(metadata.orgId);
    expect(JSON.stringify(result)).not.toContain(metadata.contextToken);
    expect(kvs.set).not.toHaveBeenCalled();
    expect(String(vi.mocked(kvs.get).mock.calls[0][0])).not.toContain(metadata.orgId);
  });
});
