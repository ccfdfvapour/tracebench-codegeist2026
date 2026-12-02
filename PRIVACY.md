# TraceBench evaluation privacy notice

Effective December 2, 2026 for the evaluation release. This notice describes the implementation and does not claim a privacy or legal compliance certification.

## Purpose and scope

TraceBench is an experimental Jira application for reviewing declared machine-learning experiment evidence. Use public or non-sensitive experiment metadata for evaluation. Do not enter passwords, credentials, names of study participants, personal identifiers, individual-level observations, or private model/data contents in the manifests.

## Data handled by the application

When you explicitly save, the app stores both complete run manifests, the Jira issue key, the review policy, computed checks/statistics, fingerprints and limitations in Forge-hosted Key-Value Store. Manifests include experiment names, identifiers, task/dataset/evaluator/training/checkpoint metadata, artifact digests, per-seed scores, timestamps and optional free-text notes. These fields can contain personal or confidential information if a user includes it; the app does not automatically detect or remove all such content.

The app uses the current Atlassian account identity transiently to verify access. The application code does not write the account ID, user profile, email address, Jira issue description, comments or attachments into evidence packets. Storage keys include a hash of the installation identity and the canonical Jira issue ID. Current issue access is checked on every read; issue edit permission is required to save.

The native panel holds unsaved imports in its current in-memory state. The separate optional local preview uses that browser's local storage and must be cleared there separately. These two workflows have different storage behavior.

## Rovo and hosting

If you ask the TraceBench Rovo agent to explain a saved packet, its read-only action returns the issue key, fingerprint, run identifiers, origin, check levels, policy, computed statistics and fixed interpretation/limitation text to Atlassian Rovo. It does not return free-text notes or model display names. Run identifiers remain user-supplied, so they should not contain personal information. Rovo can also process the conversation/context provided by the user under the site's Atlassian settings.

TraceBench has no external network egress in its Forge manifest, no developer-operated remote database, and no additional model API. Atlassian hosts the app, storage and Rovo service. Atlassian's own processing, operational logs, data residency and retention settings are governed separately by its platform documentation and your organization's agreements. No claim is made that platform operators or authorized app administrators are technically unable to access hosted data.

## Retention and controls

Saved packets are immutable through the app's ordinary review interface. Repeated identical saves do not overwrite them. The current evaluation app has no automatic packet expiry and no in-panel individual deletion operation. Closing a panel does not delete saved evidence, and removing access to a Jira issue does not erase its stored packets.

Uninstalling is managed by the site's administrator. Forge-hosted data follows Atlassian's published lifecycle; do not assume uninstall is instant permanent erasure. For correction or erasure of mistakenly included information, start with the site administrator. Request a suitable private follow-up through the support channel without posting the underlying content publicly. For an app-caused exposure or other security/privacy incident, use the repository private vulnerability reporting channel described in SECURITY.md. No in-app immediate deletion capability is claimed.

## Contact and changes

The project maintainer is the owner of ccfdfvapour/tracebench-codegeist2026 on GitHub. Support for non-sensitive questions is available at https://github.com/ccfdfvapour/tracebench-codegeist2026/issues. Security and privacy incident reports can be submitted privately through https://github.com/ccfdfvapour/tracebench-codegeist2026/security/advisories. Do not publish personal or confidential records in public Issues.

Changes to storage behavior, scope or external processing require this notice to be updated. This notice describes the current implementation; it does not promise an availability level or a response deadline.

Platform references: [Forge storage lifecycle](https://developer.atlassian.com/platform/forge/storage-reference/hosted-storage-data-lifecycle/), [Forge user privacy guide](https://developer.atlassian.com/platform/forge/user-privacy-guidelines/), and [Atlassian privacy policy](https://www.atlassian.com/legal/privacy-policy).
