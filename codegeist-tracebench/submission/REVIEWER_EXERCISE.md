# TraceBench independent reviewer exercise

This is a test protocol, not completed user research. No completion rate, time saving, customer adoption or reviewer testimonial is claimed. Allow roughly 10–15 minutes as a planning estimate; record actual time separately.

## Review question

Can a reviewer detect an invalid comparison, inspect a valid result, and retrieve the exact evidence behind the decision without the developer's help?

Use your own Jira test work item after [installation](../../../INSTALLATION.md). Do not use private or sensitive experiments for this exercise. The included records are sufficient.

| Task | Expected observable result | What to record |
|---|---|---|
| Choose **Hidden sample drift** and explain why the higher score is insufficient. | **Comparison blocked**; sample identity/order check fails; no comparative gain. | Correct explanation; any help required. |
| Choose **Matched rerun** and identify both the gain and its uncertainty. | Gain approximately `0.0346`, interval `[0.0336, 0.0356]`, eight paired seeds; synthetic label remains visible. | Values identified; whether the seed-only limitation is understood. |
| Change `minAbsoluteGain` from `0.01` to `0.05`, then apply. | **More evidence needed**, changed fingerprint, unchanged run means. | Whether the reviewer can explain why a positive mean does not meet this policy. |
| Choose **Reproducible Iris run**, save and load the displayed fingerprint. | Gain `0.2742`, interval `[0.2555, 0.2901]`; cloud receipt confirms complete recomputation and integrity verification. | First-attempt success; any missing permissions or unclear UI. |
| Save the same packet again. | Existing evidence is preserved. | Whether the result is understandable. |
| With Rovo available, ask the selected **TraceBench** agent about that exact issue and fingerprint. | Retrieved verdict, matching policy/statistics, and limitations; no issue transition or approval. | Any disagreement with the packet; keep the exact prompt and non-sensitive response. |
| Explain what still needs human review. | Artifact authenticity, experimental design, dataset uncertainty and release decision are not established by a policy pass. | Misunderstandings or unclear wording. |

If the site also has a development install, two agents can share the same name. Prefer testing a site with only the released production app. On the developer site, a production-only packet was used to identify the successful agent; see [verification record](PRODUCTION_ROVO_VERIFICATION.md).

## Optional independent checks

- Installation: record whether a separate administrator completed the public installation flow on a different test site.
- Permissions: with two consenting test users and a disposable restricted issue, confirm that a user without issue access cannot retrieve its packet. Do not infer this result from a same-user check or a mock test.
- Isolation: save a packet in test site A and confirm that site B cannot retrieve A's stored record. Use test data and authorized sites only.

## Observation form

Copy this section once per actual participant. Leave unobserved items blank.

| Field | Observation |
|---|---|
| Date, app version, participant alias | |
| Independent installation completed? | |
| Tasks completed without help / attempted | |
| Actual elapsed time and interruptions | |
| Most confusing step, in participant's own words | |
| Incorrect conclusion or agent mismatch | |
| Proposed improvement and evidence for it | |

Do not publish names, account details, private issue content or quotes without permission. If reporting a study later, include the number of participants, recruitment, task wording and raw observation method. A small convenience sample is usability evidence, not a measured business impact claim.
