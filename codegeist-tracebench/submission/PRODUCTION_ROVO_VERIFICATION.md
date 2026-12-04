# Production Rovo verification — 2026-12-04

Verified through the authenticated Jira UI on the submitted app's existing test site. This closes the previous uncertainty caused by two identically named development and production agents.

- Site: `one-atlas-yusk.atlassian.net`; work item: `TRR-1`.
- Selected the **production** panel, `TraceBench evidence review`, not the panel suffixed `开发`.
- Loaded the actual reproducible Iris preset and changed only `minAbsoluteGain` to `0.02` (five minimum replicates, matched budget required).
- New decision fingerprint: `1c29c4098b5151d6b7ceab1fc7ec1c18fe710f7a094cef34fd2a1ff60f2b6437`.
- Save returned **Saved to this Jira work item.** This packet was not saved through the development panel.
- First identically named Rovo agent returned **Evidence unavailable**, without inventing values.
- Second agent retrieved the production-only packet and reported mean paired gain `0.274`, interval `[0.256, 0.290]`, and the exact minimum gain `0.02`. It explained the eight-seed uncertainty, author-supplied manifests, and need for human artifact audit, and explicitly said that a policy pass is not scientific proof or release approval.

The production-only fingerprint and matching changed policy identify the successful agent's environment. This is an actual single-user, existing-site production retrieval check. It is **not** an independent installation, second-user permission test, user study, or endorsement.

Source video: `artifacts/demo-v2/raw/jira-20261204T031239Z.webm`; SHA-256 `c4af9bf12ea3e814d30d3a5b0765e2483cb44573a00f268d0ffa6dacb20ab9cb`. Capture started `2026-12-04T03:06:13.205Z`; successful reply visible about 331 seconds into the capture. The accompanying JSON records the browser-tab-only capture method and no audio.
