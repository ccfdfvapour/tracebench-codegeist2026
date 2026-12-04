# Cloud acceptance record

Verified on 2026-12-02, UTC+8. This record distinguishes actual Jira observations from local tests.

- Developer Space: **111**.
- App: TraceBench, `ari:cloud:ecosystem::app/a740cfda-25b7-45fd-8759-ebcdeea7aa22`.
- Environment: **development**. First deployed Forge version: **2.0.0**.
- Dedicated official demo site: https://one-atlas-yusk.atlassian.net (active through 2027-03-02).
- Product installed: Jira. Installation completed successfully.
- Scopes: `read:jira-work`, `storage:app`; no external egress.
- Test project: **TraceBench Research Review**, key **TRR**, team-managed Kanban, board179. No teammates invited.
- Test work item: [TRR-1](https://one-atlas-yusk.atlassian.net/browse/TRR-1), “Review experiment evidence: detect sample drift before a model release”.

## Observed live

1. Native issue panel appears under Jira's app actions and renders TraceBench with the actual TRR-1 context.
2. Synthetic sample-drift comparison is blocked at `samples`, displays the differing sample explanation, and suppresses comparative gain.
3. Explicit Save returned **Saved to this Jira work item.**
4. Load returned **Loaded from Forge storage. The full packet was recomputed and its integrity verified.**
5. Saving the same packet again returned **This exact packet was already saved; existing evidence was preserved.** This exercises the actual KVS conflict path as well as a real authorized save/read.

Saved fingerprint: `59f93188ae1af7bf502c0bdeefeb07f34e7a10d8c13b8c0523d76cd6feefe5f5`.

## Defect found during live acceptance

Switching to the Iris fixture blanked the panel. The old presentation replaced the run list and selected IDs with separate state updates. The native renderer can render between them. The fix keeps the run collection, IDs, policy and loaded packet in one atomic workspace state.

Targeted local regression (2026-12-02T14:26:19Z): unbatched scenario switching, distinct-ID import and asynchronous replacement by a different cloud packet pass. The test mocks only UI and Bridge boundaries; it does not count as a live cloud success.

Version **2.1.0** was then deployed and accepted in a fresh Jira page: switching to Iris renders correctly (macro-F1 means0.6218 and0.8959; gain0.2742; interval[0.2555,0.2901];8pairedseeds). Real Iris Save and Load+full integrity verification both succeeded. Saved fingerprint: `f7fbbf82e38d2bd2d23d3187e6addaa72a299d733ed72203dd1f60fb9873311f`.

Rovo discovers the TraceBench agent and invokes the configured action, but the first query returned500. Forge logs at2026-12-02T14:38:52Z show strict schema rejection of platform-added payload keys `orgId` and `contextToken`. Neither value was logged or inspected. The compatibility fix accepts and discards these fields without using them for identity, storage routing or output. All24SDKtests and the integration type-check pass at22:40UTC+8. The rebuilt backend SHA-256 is `7e529b8e7aeb6433bc21ba903bc43bb1990fad5756e5140672df6eb287445745`. Deployment and repeat Rovo acceptance follow.

## Remaining acceptance at the initial deployment

- Separate-user permission denial and cross-installation isolation (local tests exist; not yet tested with another actual user/site).
- Judge installation link, competition registration and public English demo video.

No prize submission or revenue is claimed by these checks.

## Completed live acceptance — 2026-12-02, 23:02 UTC+8

Version **2.2.0** resolved the Rovo envelope failure. Actual Rovo retrieved the saved Iris packet. Review of its natural-language explanation found imprecise wording about the bootstrap percentiles and budget matching; those observations triggered explicit interpretation fields and a narrower agent prompt.

Version **2.3.0** is now deployed to development. Its backend SHA-256 is `7b2889d8d7245cba30d64b2871b6dd5174f23c6b05571f79b24b5a37bd94bb1b`. Forge lint passes. Local tests: **43 core/service/Bridge + 24 SDK adapter/transport = 67 passing**; native React18 state regression remains separately recorded in `../codegeist-tracebench/artifacts/native-state-validation.json`.

Observed in the real native Jira panel and Rovo chat:

1. Switching from Iris to the matched synthetic rerun renders correctly (gain0.0346, interval[0.0336,0.0356]).
2. Loading the saved Iris fingerprint while the synthetic run list is active replaces the collection and selections correctly. The UI confirms complete recomputation and integrity verification; gain0.2742, interval[0.2555,0.2901].
3. Rovo re-retrieves Iris and correctly describes the 2.5th/97.5th bootstrap percentiles, the lower-bound threshold (0.2555 >= 0.01), seed variability, author-supplied artifacts, and declared training fields. It explicitly states that matching fields do not verify equal FLOPs or execution and that ready is not release approval.
4. Rovo retrieves the saved blocked fingerprint, labels it synthetic, identifies the samples block, and reports that comparative gain/interval were not computed. It suggests checking evaluation samples. The native panel supplies the more precise corrective instruction: re-evaluate in the exact baseline sample identity/order, without sorting or re-matching.
5. Custom import of the displayed Iris manifests with distinct `-import-check` IDs succeeds. Both changed display names appear with the same expected statistics. This import test stays in memory and was not saved as a new cloud record.

These observations use the developer account on one dedicated site. They are not evidence of a second user's permissions, another installation, a reviewer study, or an exhaustive evaluation of possible Rovo answers.

## Production release and installation — 2026-12-02

Production version **2.0.0** was deployed from the same source as development2.3.0 and installed on the dedicated Jira demo site. The scopes remain read:jira-work/storage:app with no external egress.

The production issue panel (without Jira's development badge) could not retrieve the blocked fingerprint initially saved only in development. It then saved that fingerprint in production and loaded it successfully with complete recomputation/integrity verification. This is an observed development/production storage separation on one site, not a separate-customer-site isolation test. Production Rovo remains to be separately checked; development Rovo passed as documented above.

Distribution is still Not sharing while the public support/privacy fields and judge installation link are prepared. Production installation by the app owner is not yet validation of the shareable judge link.

## Shareable installation entry — December 3, 2026 UTC+8

Distribution is now **Sharing with anyone**, with **Jira** as the selected product. The public support Issues and privacy notice are hosted in the user-selected ccfdfvapour/tracebench-codegeist2026 repository. The personal-data declaration is Yes because complete user-supplied manifests can contain free-text content; this does not mean the app stores Atlassian account profiles.

The generated signed distribution URL opens the official TraceBench page with the expected two scopes and the correct support/privacy links. Get app opens the administrator site selector. That dialog was cancelled after inspection because production is already installed on the test site. The exact link is in `../codegeist-tracebench/submission/INSTALLATION.md`. Independent final installation by a second account/site is still pending.

## Production capture session — December 3, 00:18–00:45 UTC+8

The production issue panel was exercised again in TRR-1. Actual JPEG captures and hash receipts are preserved in `../codegeist-tracebench/artifacts/demo-frames/`.

- Hidden sample drift blocks the gain; the exact sample identity/order correction remains visible.
- Matched synthetic rerun passes with gain0.0346 and interval[0.0336,0.0356]. Raising minAbsoluteGain to0.05 changes the outcome to More evidence needed and the fingerprint to61ea8f3b5db97f6fd6a9c8627f8de53e3600023fdee178f123e42276e5dfdba3.
- Switching to Iris resets the example policy to0.01 and shows the expected gain0.2742 and interval[0.2555,0.2901]. Its default fingerprint was saved in production, retrieved with complete recomputation/integrity verification, and saved again with the existing-evidence-preserved receipt.
- A fresh TraceBench Rovo chat retrieved the exact Iris fingerprint and correctly explained percentiles, seed-only uncertainty, declared training fields, the lower-bound policy and no release approval. Both development and production installs appear with the same agent name in this site's selector. The selected entry's environment was not independently identified; this query is evidence of working Rovo retrieval on this site, not a separate production-only acceptance claim.

The video uses edited still captures of these actual UI states, with explicit disclosure and synthetic English narration. It is not continuous screen recording. The native desktop capture path was abandoned after a wrong-window screenshot; no unrelated window content is included in the demo captures.

## Production Rovo and receipt visibility — December 4, 2026

The production-only Iris packet `1c29c4098b5151d6b7ceab1fc7ec1c18fe710f7a094cef34fd2a1ff60f2b6437` uses `minAbsoluteGain: 0.02`. It was saved only through the production panel. The first same-name agent reported unavailable evidence; the second retrieved the exact changed policy, gain and interval and explained the seed-only uncertainty and human-audit limitations. This resolves the previous environment ambiguity on this site. The [detailed record](../codegeist-tracebench/submission/PRODUCTION_ROVO_VERIFICATION.md) identifies the original browser-tab video and its SHA-256.

Actual recording exposed a usability problem: the cloud receipt appeared at the top, outside the visible region when using Save/Load farther down. The receipt now appears immediately below **Load and verify packet**. No resolver, scope, agent action or review calculation changed.

Forge lint and the existing native state regression passed. Development **2.4.0** and production **2.1.0** were successfully deployed. A fresh authenticated production page then switched to Iris, saved the existing packet and loaded it. The UI showed the duplicate-preserved receipt and complete-recomputation/integrity receipt immediately beneath the controls; their position was visually checked.

The new video uses actual browser-tab recording with edited timing, crops and holds, plus approved Andrew neural narration. The previous still-capture video remains separately preserved. Separate-user/site installation and permission checks, user research, awards and business impact remain unclaimed.
