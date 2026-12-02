import { makeResolver } from '@forge/resolver';
import { z } from 'zod';
import { ReviewService } from '../../../src/service/review-service';
import { ForgeImmutablePackets, ForgeIssueAuthorization, trustedFunctionInvocation, trustedInvocation } from './adapters';

function serviceFor(backendContext: unknown, directFunction = false) {
  const context = directFunction ? trustedFunctionInvocation(backendContext) : trustedInvocation(backendContext);
  return { context, service: new ReviewService(new ForgeIssueAuthorization(context), new ForgeImmutablePackets()) };
}

export const handler = makeResolver({
  'tracebench.preview': async ({ payload, context: backendContext }) => {
    const { context, service } = serviceFor(backendContext);
    return service.preview(payload, context);
  },
  'tracebench.save': async ({ payload, context: backendContext }) => {
    const { context, service } = serviceFor(backendContext);
    return service.save(payload, context);
  },
  'tracebench.read': async ({ payload, context: backendContext }) => {
    const { context, service } = serviceFor(backendContext);
    return service.read(payload, context);
  },
});

const actionInput = z.object({
  issueKey: z.string(), fingerprint: z.string(),
  // Rovo may add product context to the payload. It is deliberately discarded.
  context: z.unknown().optional(),
  // Observed in real Rovo invocations on 2026-12-02. These platform envelope
  // fields are neither authorization sources nor application inputs. Never
  // log, store or return them; especially do not expose contextToken.
  orgId: z.unknown().optional(),
  contextToken: z.unknown().optional(),
}).strict();

/** GET action only. Identity comes exclusively from the runtime context. */
export async function explainEvidence(payload: unknown, backendContext: unknown) {
  const { issueKey, fingerprint } = actionInput.parse(payload);
  const { context, service } = serviceFor(backendContext, true);
  return service.explain({ issueKey, fingerprint }, context);
}
