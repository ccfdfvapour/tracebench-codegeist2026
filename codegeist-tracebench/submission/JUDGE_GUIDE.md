# TraceBench judge walkthrough

Install from the [official TraceBench installation link](https://github.com/ccfdfvapour/tracebench-codegeist2026/blob/main/INSTALLATION.md). Distribution is enabled for Jira. The official installation page and administrator site selector have been verified; the owner also verified production Save/Load on the demo site. Installation by a different judge account/site remains to be independently tested.

## Setup

1. Open the provided Forge installation link as an administrator of your Jira Cloud test site. Select Jira. Review the requested `read:jira-work` and `storage:app` permissions.
2. Create or open a test Jira work item you can edit. Open its app actions and select **TraceBench evidence review**. No API key, model provider account, external dataset upload or paid inference account is required.
3. For the Rovo portion, use a site with Rovo Chat available. Select the **TraceBench** agent. Jira evidence review works independently of whether Rovo Chat is enabled.

## Review a misleading result

Choose **1. Hidden sample drift**. These are explicitly labeled synthetic records. The candidate raw mean looks stronger, but **Sample identity & order** blocks the comparison. No comparative gain is reported. The action is to re-evaluate on the exact baseline observations and order, not sort or re-match the samples.

Click **Save evidence to this issue**. Copy the full decision fingerprint. Click **Load and verify packet** after entering it in the load field. Expect a receipt saying the packet was recomputed and its integrity verified. Save again to see that the existing record is preserved.

## Compare reproducible evidence

Choose **2. Matched rerun** to see the synthetic comparison pass the default policy. Then choose **3. Reproducible Iris run**. Expected macro-F1 means are approximately 0.6218 and 0.8959, paired gain 0.2742, and seed-bootstrap interval [0.2555, 0.2901] across 8 seeds.

The Iris result is a simple feature-ablation integration fixture. The app checks supplied manifests. A separate Python verifier in the source package replays 16 saved models and 720 predictions; the Jira app does not independently inspect those files.

In **Review policy**, increase `minAbsoluteGain` from 0.01 to 0.3 and apply it. The comparison should need more evidence and the fingerprint must change. Restore 0.01 before saving the standard Iris packet.

**Show packet JSON**, **Show review Markdown** and **Show input manifests** expose inspectable records. For custom data, paste a JSON array with at least two manifests into **Bring your experiment** and choose **Validate and import manifests**. Imports stay in the panel until you explicitly save a packet.

## Ask Rovo

Save the packet first on your own issue, then use the prompt shown in the panel:

> Explain evidence for YOUR-ISSUE-KEY, fingerprint THE_FULL_64_CHARACTER_FINGERPRINT.

Use your site's issue key. Our developer-site TRR-1 packets are not shared across installations. Rovo should retrieve the exact saved record and explain its check state and limitations. It cannot write evidence, post comments, transition issues, or approve releases. If there is no saved packet or read permission is unavailable, it must not fabricate a result.

## Interpretation

The 95% interval uses the 2.5th and 97.5th percentiles of 5,000 deterministic bootstrap resamples of paired seed differences. It describes seed variability, not dataset sampling uncertainty. The improvement check compares the interval lower bound against the policy threshold. Matching training fields means declared steps, data version and precision agree; it does not establish equal compute. A policy pass is a review aid requiring human judgment.

For a structured evaluation, use the [reviewer exercise](REVIEWER_EXERCISE.md), which lists expected outputs and provides a blank observation form. No independent reviewer study has been completed or claimed.

## Reproduce from source

The source package contains sibling directories `codegeist-tracebench` and `tracebench-forge`. Use the registered app README for build commands. The public-data replay runs with `python benchmarks/iris/verify.py` from `codegeist-tracebench`. No private experiment files or credentials are required for this replay.
