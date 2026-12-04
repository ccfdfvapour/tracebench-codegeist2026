# TraceBench

**Review the evidence behind an experiment claim, inside Jira.**

TraceBench is an Atlassian Forge app for research and machine-learning teams. A native UI Kit panel checks experimental comparability, computes paired-seed uncertainty, and saves an inspectable evidence packet. A read-only Rovo agent explains the retrieved, recomputed findings.

## Try the workflow

1. Open a Jira test work item and choose **TraceBench evidence review** from its app actions.
2. **Hidden sample drift** shows a tempting raw score that cannot support a comparison because sample identity/order differs. These records are labeled synthetic.
3. **Matched rerun** shows comparable synthetic evidence. **Reproducible Iris run** uses a real public-data integration fixture.
4. Save a packet, load it by its full fingerprint, and inspect the integrity receipt. Repeated saves preserve existing evidence.
5. In Rovo, select **TraceBench** and use the issue-key/fingerprint prompt displayed in the panel.

Development 2.4.0 and production 2.1.0 are deployed. Save/Load receipts now appear beside their controls. Production Save/Load, duplicate preservation, and Rovo retrieval of a production-only fingerprint have been verified on the dedicated test site. Development acceptance also covers custom import and explanations of blocked and Iris packets. See [cloud verification](tracebench-forge/CLOUD_VALIDATION.md) and the [production Rovo check](codegeist-tracebench/submission/PRODUCTION_ROVO_VERIFICATION.md) for precise scope. Separate-user and separate-site checks remain pending.

[**Install TraceBench for Jira**](INSTALLATION.md) · [**Watch the four-minute demo**](https://www.youtube.com/watch?v=vWWvxmYoY-0) · [**Devpost project**](https://devpost.com/software/tracebench-4a9zle).

The official installation page and administrator site selector have been verified, and the public video plays in a signed-out browser. The project is submitted to Codegeist 2026. Separate judge-site installation remains to be independently tested. No award, customer adoption, time savings or revenue is claimed.

## Build and reproduce

Use Node24 and npm. From the repository root:

```sh
cd codegeist-tracebench
npm ci
npm test
npm run build
npm --prefix integration/forge ci
npm run check:forge
cd ../tracebench-forge
npm ci
npm run sync
```

The generated backend and native engine are deliberately not committed. `npm run sync` builds them from the reviewed source. Application identity in the manifest belongs to this project. A different app owner must create their own app using the official Forge template flow and adapt the guarded sync target to that real identity before deployment.

For the standalone preview, run `npm run dev` from `codegeist-tracebench` and open `http://127.0.0.1:18743`. It is a separate React interface, not the native Jira panel.

```sh
cd codegeist-tracebench
python benchmarks/iris/verify.py
```

The replay verifies 16 saved model parameter sets and 720 predictions from a simple Iris feature ablation. It is a product integration experiment, not a new ML method or a claim of scientific novelty.

## What the result means

The engine checks declared dataset/split, ordered sample digest, evaluator/metric, checkpoint selection, training fields and paired seed coverage. A 95% percentile interval uses 5,000 deterministic resamples of paired seed differences. The interval lower bound must meet the policy's minimum gain. This quantifies seed variability, not population sampling uncertainty.

Matching metadata does not establish artifact authenticity, equal compute, causal validity or independence. A policy pass is a human review aid, not release approval. Rovo explanations should be checked against the packet.

## Resources

- [Judge walkthrough](codegeist-tracebench/submission/JUDGE_GUIDE.md)
- [Independent reviewer exercise and observation form](codegeist-tracebench/submission/REVIEWER_EXERCISE.md)
- [Four-minute native demo script](codegeist-tracebench/submission/NATIVE_DEMO_SCRIPT.md)
- [Privacy notice](PRIVACY.md)
- [Support for non-sensitive questions](https://github.com/ccfdfvapour/tracebench-codegeist2026/issues)
- [Security reporting](SECURITY.md)
- [Iris source and attribution](codegeist-tracebench/benchmarks/iris/README.md)

Only `read:jira-work` and `storage:app` are requested. The manifest declares no external egress. Evidence access uses the current user's Jira permissions. Author notes and model display names are excluded from the Rovo action output. There are no agent actions for comments, workflow transitions or release approval.

## License and disclosure

Original code: [MIT](LICENSE). Dataset and dependency licenses remain separate; notice inventories are included in each package's licenses directory. AI-assisted development used Codex. This independent project is not endorsed by Atlassian or UCI.
