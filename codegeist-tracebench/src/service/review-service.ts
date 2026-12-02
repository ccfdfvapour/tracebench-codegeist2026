import { z } from 'zod';
import { compareRuns, contentHash, DEFAULT_POLICY, makePacket, runSchema } from '../core/evidence';

const issueKey = z.string().regex(/^[A-Z][A-Z0-9_]{0,30}-[1-9][0-9]{0,18}$/);
const fingerprint = z.string().regex(/^[a-f0-9]{64}$/);
const policySchema = z.object({ minReplicates: z.number().int().min(3).max(200), minAbsoluteGain: z.number().finite().min(0).max(1e12), requireMatchedBudget: z.boolean() }).strict();
const reviewInput = z.object({ issueKey, baseline: runSchema, candidate: runSchema, policy: policySchema.default(DEFAULT_POLICY) }).strict();
const readInput = z.object({ issueKey, fingerprint }).strict();
type Packet = ReturnType<typeof makePacket>;

/** These values MUST be constructed by the authenticated host adapter, never
 * copied from a browser, Rovo input, model output, or a supplied manifest. */
export type TrustedInvocation = { installationId: string; accountId: string };
export type AuthorizedIssue = { id: string; key: string };
export interface IssueAuthorization {
  /** Recheck current Jira permissions on every call, including packet reads.
   * Return the canonical issue identity from Jira. Throw on any failure. */
  requireAccess(context: TrustedInvocation, key: string, permission: 'read' | 'edit'): Promise<AuthorizedIssue>;
}
export interface ImmutablePackets {
  get(key: string): Promise<unknown | undefined>;
  /** Atomic insert only. Never implement this as get-then-unconditional-set.
   * Return false if key already exists; throw on all other storage failures. */
  insertIfAbsent(key: string, value: Packet): Promise<boolean>;
}
export class ReviewService {
  constructor(private readonly authorization: IssueAuthorization, private readonly storage: ImmutablePackets) {}

  private async issue(context: TrustedInvocation, key: string, permission: 'read' | 'edit') {
    z.object({ installationId: z.string().min(1).max(256), accountId: z.string().min(1).max(256) }).strict().parse(context);
    const issue = await this.authorization.requireAccess(context, key, permission);
    return z.object({ id: z.string().regex(/^[0-9]{1,24}$/), key: issueKey }).strict().parse(issue);
  }
  private key(context: TrustedInvocation, issue: AuthorizedIssue, digest: string) {
    return `tb:v1:${contentHash(context.installationId)}:${issue.id}:${digest}`;
  }

  async preview(raw: unknown, context: TrustedInvocation): Promise<Packet> {
    const input = reviewInput.parse(raw);
    const issue = await this.issue(context, input.issueKey, 'read');
    const review = compareRuns(input.baseline, input.candidate, input.policy);
    return makePacket(input.baseline, input.candidate, review, issue.key);
  }

  async save(raw: unknown, context: TrustedInvocation): Promise<{ fingerprint: string; created: boolean }> {
    const input = reviewInput.parse(raw);
    const issue = await this.issue(context, input.issueKey, 'edit');
    const review = compareRuns(input.baseline, input.candidate, input.policy);
    const packet = makePacket(input.baseline, input.candidate, review, issue.key);
    const key = this.key(context, issue, review.fingerprint);
    const created = await this.storage.insertIfAbsent(key, packet);
    if (!created) {
      const old = await this.storage.get(key);
      const historicalKey = z.object({ issueKey }).passthrough().safeParse(old);
      if (!historicalKey.success || contentHash(old) !== contentHash({ ...packet, issueKey: historicalKey.data.issueKey })) throw new Error('Stored packet integrity check failed. No existing record was overwritten.');
    }
    return { fingerprint: review.fingerprint, created };
  }

  async read(raw: unknown, context: TrustedInvocation): Promise<Packet> {
    const input = readInput.parse(raw);
    const issue = await this.issue(context, input.issueKey, 'read');
    const stored = await this.storage.get(this.key(context, issue, input.fingerprint));
    if (!stored || typeof stored !== 'object') throw new Error('No review packet is available for this issue and fingerprint.');
    // Treat stored records as untrusted: parse inputs, recompute all derived
    // values, and compare the complete packet before returning any evidence.
    const record = stored as Record<string, unknown>;
    const baseline = runSchema.parse(record.baseline), candidate = runSchema.parse(record.candidate);
    const priorReview = z.object({ policy: policySchema }).passthrough().parse(record.review);
    const review = compareRuns(baseline, candidate, priorReview.policy);
    // An issue may move to a new project/key. Canonical Jira ID authorizes
    // access; the immutable packet retains its original human-readable key.
    const historicalKey = issueKey.parse(record.issueKey);
    const expected = makePacket(baseline, candidate, review, historicalKey);
    if (review.fingerprint !== input.fingerprint || contentHash(expected) !== contentHash(stored)) throw new Error('Stored packet integrity check failed.');
    return expected;
  }

  /** Read-only Rovo action contract. No author-supplied notes or model names
   * are sent to the language model; it receives computed facts and check IDs. */
  async explain(raw: unknown, context: TrustedInvocation) {
    const packet = await this.read(raw, context);
    return {
      engine: packet.engine, issueKey: packet.issueKey, fingerprint: packet.fingerprint,
      origin: packet.provenance, state: packet.review.state,
      baselineId: packet.baseline.id, candidateId: packet.candidate.id,
      statistics: packet.review.statistics,
      // These descriptions are maintained with the deterministic engine, not
      // copied from author narrative. They keep an LLM explanation narrower
      // than the evidence that the service actually verifies.
      interpretation: {
        method: '95% percentile interval from the 2.5th and 97.5th percentiles of 5,000 deterministic bootstrap resamples of the mean paired seed difference.',
        uncertainty: 'Variation across paired replicate seeds only; not uncertainty from sampling a new evaluation dataset.',
        gainDirection: 'Positive gain means improvement in the declared metric direction; it is an absolute difference, not a percentage-point change unless the metric units justify that wording.',
        improvementRule: 'The interval lower bound must be greater than or equal to policy.minAbsoluteGain. A large mean alone does not pass this check.',
        lowerBound: packet.review.statistics?.interval[0] ?? null,
        improvementCheck: packet.review.checks.find(c => c.id === 'improvement')?.level ?? 'not-computed',
        declaredTrainingFieldsMatch: contentHash(packet.baseline.training) === contentHash(packet.candidate.training),
        trainingCheckScope: 'Compares declared training step count, training data version and numerical precision only. Does not verify equal FLOPs, wall-clock time, energy, hardware, or the original training execution. If unmatched budgets are allowed by policy, a passing budget check does not imply matching fields.',
        decisionScope: 'State ready means meets the stated review policy. It is not scientific proof, a causal claim, an independent artifact audit, or release approval. Prefer meets the review policy over significant improvement.',
      },
      checks: packet.review.checks.map(c => ({ id: c.id, level: c.level })),
      policy: packet.review.policy, limitations: packet.limitations,
      allowedAction: 'Explain the computed checks and next steps. Human review remains required. Do not change evidence or publish a decision.',
    };
  }
}
