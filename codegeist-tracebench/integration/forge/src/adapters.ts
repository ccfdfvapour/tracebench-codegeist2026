import { asUser, getAppContext, route } from '@forge/api';
import { ForgeKvsAPIError, kvs } from '@forge/kvs';
import { z } from 'zod';
import type { ImmutablePackets, IssueAuthorization, TrustedInvocation } from '../../../src/service/review-service';

const actorSchema = z.object({ accountId: z.string().min(1).max(256) });
const issueSchema = z.object({ id: z.string().regex(/^[0-9]{1,24}$/), key: z.string().regex(/^[A-Z][A-Z0-9_]{0,30}-[1-9][0-9]{0,18}$/) });
const editSchema = z.object({ permissions: z.object({ EDIT_ISSUES: z.object({ havePermission: z.literal(true) }) }) });

/** Pass ONLY the backend resolver/action context, never bridge.getContext(),
 * payload.context, or a browser-supplied identity. */
export function trustedInvocation(backendContext: unknown): TrustedInvocation {
  const { accountId } = actorSchema.parse(backendContext);
  const installationId = z.string().min(1).max(256).parse(getAppContext().installationAri.toString());
  return { accountId, installationId };
}

/** Direct Forge functions (including Rovo actions) receive the runtime principal,
 * while @forge/resolver normalizes that principal to context.accountId. */
export function trustedFunctionInvocation(runtimeContext: unknown): TrustedInvocation {
  const { principal } = z.object({ principal: actorSchema }).parse(runtimeContext);
  return trustedInvocation(principal);
}

export class JiraAccessError extends Error {
  constructor() { super('The current user does not have the required access to this Jira issue.'); }
}

export class ForgeIssueAuthorization implements IssueAuthorization {
  constructor(private readonly invocation: TrustedInvocation) {}

  async requireAccess(context: TrustedInvocation, key: string, permission: 'read' | 'edit') {
    if (context.accountId !== this.invocation.accountId || context.installationId !== this.invocation.installationId) {
      throw new JiraAccessError();
    }
    // asUser() binds to the actual invocation; no offline impersonation or asApp fallback.
    const jira = asUser();
    const response = await jira.requestJira(route`/rest/api/3/issue/${key}?fields=status`, { headers: { Accept: 'application/json' } });
    this.requireSuccess(response.status);
    // The returned ID/key is authoritative even if the issue has moved projects.
    const issue = issueSchema.parse(await response.json());
    if (permission === 'edit') {
      const permissions = await jira.requestJira(route`/rest/api/3/mypermissions?issueId=${issue.id}&permissions=EDIT_ISSUES`, { headers: { Accept: 'application/json' } });
      this.requireSuccess(permissions.status);
      if (!editSchema.safeParse(await permissions.json()).success) throw new JiraAccessError();
    }
    return issue;
  }

  private requireSuccess(status: number) {
    if ([401, 403, 404].includes(status)) throw new JiraAccessError();
    if (status !== 200) throw new Error(`Jira access could not be verified (HTTP ${status}). Try again later.`);
  }
}

export const MAX_PACKET_BYTES = 200 * 1024;

export class ForgeImmutablePackets implements ImmutablePackets {
  async get(key: string) { return kvs.get(key); }

  async insertIfAbsent(key: string, packet: Parameters<ImmutablePackets['insertIfAbsent']>[1]) {
    if (new TextEncoder().encode(JSON.stringify(packet)).byteLength > MAX_PACKET_BYTES) {
      throw new Error('The decision packet exceeds the 200 KiB cloud storage limit for this app.');
    }
    try {
      await kvs.set(key, packet, { keyPolicy: 'FAIL_IF_EXISTS' });
      return true;
    } catch (error) {
      // The official KVS Set REST endpoint documents 409 Conflict. Do not guess
      // an undocumented string error code or swallow quota/network failures.
      // Require the SDK error type, the exact SET operation and an existing
      // value. ReviewService then verifies the entire existing packet.
      if (error instanceof ForgeKvsAPIError && error.responseDetails.status === 409 &&
          error.responseDetails.httpMethod === 'POST' && error.responseDetails.httpPath === '/api/v1/set' &&
          await kvs.get(key) !== undefined) return false;
      throw error;
    }
  }
}
