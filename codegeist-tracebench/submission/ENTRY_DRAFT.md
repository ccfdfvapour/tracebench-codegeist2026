# TraceBench entry — deployed app, public installation and English demonstration

Selected category: **Apps for Specialized Industries**, focused on research and ML development teams. Rules: https://codegeist2026.devpost.com/rules. Resources: https://codegeist2026.devpost.com/resources.

## Project name

TraceBench

## One-line description

Turn experiment results into reviewable decisions—with comparability checks, paired evidence, and a traceable handoff to your team.

## Inspiration

A model's headline score can improve for the wrong reason: a different evaluation split, a changed evaluator, a test-selected checkpoint, or fewer repeated runs. These details often disappear when experimental results become work items and release discussions. TraceBench makes the conditions behind a claim visible at the point of review.

## What it does

TraceBench accepts structured experiment manifests and checks whether a baseline and candidate describe a comparable experiment. It verifies declared dataset versions, ordered sample digests, evaluation protocols, metric units, checkpoint selection, training budgets, and seed coverage. A mismatch blocks the comparative gain; the interface explains the missing evidence.

For comparable paired runs, TraceBench reports the mean gain and a deterministic bootstrap interval across seed differences. An explicit review policy defines the minimum number of repeats and a practical effect threshold. Changing the policy changes the decision fingerprint.

Reviewers can inspect records, import their own JSON, and export a decision packet that includes the complete inputs, checks, policy, content hashes and limitations. The local product includes both clearly labeled synthetic failure scenarios and a real, reproducible experiment on public UCI Iris data. The latter includes saved parameters for 16 models and all 720 predictions, with an independent replay verifier.

## Atlassian experience — verified in a real Jira site

TraceBench runs as a native Forge UI Kit panel inside a Jira work item. A reviewer can select an example or import manifests, inspect the comparability checks, and save the exact packet to Forge storage. Each save requires the current user's issue edit permission. Each retrieval rechecks read access and recomputes the complete packet before returning it. Repeated saves preserve the existing evidence. The workflow has been exercised on the real development site, including a blocked sample-drift packet and the reproducible Iris packet.

The installed TraceBench Rovo agent retrieves a saved packet using the work item key and its full fingerprint. Its GET action exposes computed findings and explicit interpretation limits; it does not expose author notes or model display names. Real Rovo retrieval and explanation have been verified. The agent has no action for writing evidence, commenting, transitioning issues, or approving a release. Production distribution is enabled, and the official judge installation entry has been verified up to the administrator site selector. A second account/site has not yet completed installation. The English demonstration is public; the project is submitted to Codegeist 2026. No MCP bonus is claimed.

Production 2.1.0 and development 2.4.0 keep cloud receipts next to Save/Load, where reviewers can see the result without scrolling to the top. Live production checks confirm the duplicate-save and full-recomputation receipts in this position. The unchanged review engine already passed blocked-comparison, matched-comparison, policy-change and Iris checks.

Production Rovo is now independently identified on this site: a new Iris packet with a 0.02 minimum gain was saved only in production. One identically named agent correctly reported unavailable evidence; the other retrieved the exact fingerprint, gain, interval and changed policy, while preserving the seed-only uncertainty and human-audit limitations. This is one-site production verification, not a separate-account installation test.

## How it is built

The local frontend uses React and TypeScript. A shared deterministic engine validates manifests with Zod, produces SHA-256 content digests, and computes paired-seed bootstrap intervals without a model API. The backend service contract has explicit authorization and immutable-storage interfaces, with tests for denial, tenant separation, idempotency, tampering, and untrusted Rovo narratives. The public-data integration experiment is implemented in standard-library Python and verified from saved artifacts.

The registered app was created with the official rovo-agent-rovo template and uses native UI Kit, Forge Bridge, the official Jira API adapter, and conditional Forge Key-Value Store writes. Its only scopes are read:jira-work and storage:app, with no external egress. The independent local React interface remains useful for offline review and artifact reproduction; it is not the deployed Jira presentation.

## What makes it different

The central interaction is a falsifiable claim check: a tempting score is visibly rejected when the evidence does not match, then reconsidered when comparable results arrive. Statistical claims are computed by code with explicit assumptions. The Rovo explanation is grounded in retrieved, recomputed findings. The output is a reproducible evidence packet that another reviewer can inspect. A rule pass describes the supplied evidence under a stated policy; it does not establish independent artifact authenticity or scientific validity.

## Challenges and lessons

The most important distinction is between a manifest assertion and independently verified evidence. Equal hashes in two manifests do not establish artifact authenticity. TraceBench therefore states that limitation, preserves raw inputs, and demonstrates a separate artifact verifier. It also distinguishes seed variability from dataset uncertainty and does not treat a policy pass as scientific proof or release approval.

## Impact — hypothesis, not measured outcome

The target users are research engineers, ML leads, and technical reviewers who hand experiment results into team decisions. The hypothesis is that explicit checks and attributable packets reduce time spent reconstructing experimental conditions and prevent unsupported performance claims. No user-study results, time savings, customers, or revenue have been measured yet.

## Next validation

The repository includes a self-contained reviewer exercise with expected outputs and a blank observation form. Next, recruit three consenting reviewers to compare a normal issue description against a TraceBench packet for blinded failure scenarios. Measure correct defect identification and time to a review decision; report every condition and failure. Obtain permission before using any private work-item content. This study is planned, not completed.

## Ready-to-use submission links

- Public source: https://github.com/ccfdfvapour/tracebench-codegeist2026
- Judge installation guide and official installation link: https://github.com/ccfdfvapour/tracebench-codegeist2026/blob/main/INSTALLATION.md
- Testing instructions: https://github.com/ccfdfvapour/tracebench-codegeist2026/blob/main/codegeist-tracebench/submission/JUDGE_GUIDE.md
- Privacy: https://github.com/ccfdfvapour/tracebench-codegeist2026/blob/main/PRIVACY.md
- Support: https://github.com/ccfdfvapour/tracebench-codegeist2026/issues
- Suggested bonus: Best Agents. The app has a working rovo:agent and read-only action. No Marketplace, MCP or Teamwork Graph bonus is asserted.

## Submission status and remaining validation

- [Public English demonstration](https://www.youtube.com/watch?v=vWWvxmYoY-0) — signed-out playback verified, four minutes.
- [Devpost project](https://devpost.com/software/tracebench-4a9zle) — submitted to Codegeist 2026.
- Personal eligibility declarations were confirmed by the entrant in the actual submission workflow.
- Independent installation, permission denial and isolation checks with another user/site remain to be repeated live.
- No award, placement or revenue is claimed.

Development disclosure: AI-assisted with Codex. Do not label this work as TRAE-only or Kiro-only development.
