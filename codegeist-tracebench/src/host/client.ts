import { z } from 'zod';
import { compareRuns, contentHash, makePacket, runSchema } from '../core/evidence';
import type { Policy, Run } from '../core/evidence';

export type DecisionPacket = ReturnType<typeof makePacket>;
type BridgePort = { getContext(): Promise<unknown>; invoke(name: string, payload: Record<string, unknown>): Promise<unknown> };
export type JiraSession = {
  issue: { id: string; key: string };
  save(baseline: Run, candidate: Run, policy: Policy): Promise<{ fingerprint: string; created: boolean }>;
  read(fingerprint: string): Promise<DecisionPacket>;
};
const fingerprintSchema = z.string().regex(/^[a-f0-9]{64}$/);
const issueKeySchema = z.string().regex(/^[A-Z][A-Z0-9_]{0,30}-[1-9][0-9]{0,18}$/);
const hostContextSchema = z.object({ extension: z.object({ issue: z.object({ id: z.string().regex(/^[0-9]{1,24}$/), key: issueKeySchema }) }) });

export function verifyPacket(value: unknown, fingerprint: string): DecisionPacket {
  const raw = z.object({
    issueKey: issueKeySchema, baseline: runSchema, candidate: runSchema,
    review: z.object({ policy: z.unknown() }),
  }).parse(value);
  // compareRuns validates the complete policy before using any of its fields.
  const review = compareRuns(raw.baseline, raw.candidate, raw.review.policy as Policy);
  const expected = makePacket(raw.baseline, raw.candidate, review, raw.issueKey);
  if (review.fingerprint !== fingerprint || contentHash(value) !== contentHash(expected)) {
    throw new Error('The returned evidence packet failed its integrity check. No local evidence was changed.');
  }
  return expected;
}

export async function connectJira(bridge: BridgePort): Promise<JiraSession> {
  // Display/routing hint only. The backend separately authenticates the actor
  // and checks this issue as that user on every operation.
  const { extension: { issue } } = hostContextSchema.parse(await bridge.getContext());
  async function requireSameView() {
    const current = hostContextSchema.parse(await bridge.getContext()).extension.issue;
    if (current.id !== issue.id || current.key !== issue.key) throw new Error('The Jira issue changed. Reopen the panel before saving or loading evidence.');
  }
  return {
    issue,
    async save(baseline, candidate, policy) {
      const expected = compareRuns(baseline, candidate, policy).fingerprint;
      await requireSameView();
      const raw = await bridge.invoke('tracebench.save', { issueKey: issue.key, baseline, candidate, policy });
      const receipt = z.object({ fingerprint: fingerprintSchema, created: z.boolean() }).strict().parse(raw);
      if (receipt.fingerprint !== expected) throw new Error('The save response does not match this comparison. Read the expected fingerprint before retrying.');
      return receipt;
    },
    async read(fingerprint) {
      fingerprintSchema.parse(fingerprint);
      await requireSameView();
      return verifyPacket(await bridge.invoke('tracebench.read', { issueKey: issue.key, fingerprint }), fingerprint);
    },
  };
}
