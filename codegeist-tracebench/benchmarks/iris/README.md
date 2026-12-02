# Reproducible integration experiment

This is a small, real local training run to exercise TraceBench end to end. It is **not a novel machine-learning result**, an evaluation of TraceBench's business impact, or evidence that this feature choice generalizes to other datasets.

## Source and license

Fisher, R. (1936). Iris [Dataset]. UCI Machine Learning Repository. DOI: https://doi.org/10.24432/C56C76. Source: https://archive.ics.uci.edu/dataset/53/iris. License: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Dataset attribution must accompany redistributions. We retain `iris.data` exactly, including the historical discrepancies documented by UCI; we do not silently correct rows.

## Fixed recipe

- Stratified 105-training / 45-test split, seed 17012026, with ordered sample IDs saved before training.
- Eight paired seeds: 11, 23, 37, 41, 53, 67, 79, 83.
- Softmax regression, 1,800 single-example SGD updates, learning rate 0.03, last iterate. No test-based checkpoint choice.
- Baseline: sepal length only. Candidate: all four input features. Feature scaling uses training observations only.
- Both treatments see the same sequence of sampled training observations for a given seed. Training-update counts match; parameter counts and FLOPs do not.
- Fixed-label macro F1. All metrics are recomputed from saved predictions.
- This is a single small held-out split. Seed variability is not uncertainty about the underlying population. Iris is an easy classic dataset and is unsuitable for claims about modern ML systems.

## Reproduce

```powershell
python benchmarks/iris/run.py
python benchmarks/iris/verify.py
```

The first execution downloads the small official archive. Later executions work offline from the saved copy. Use `--rerun` explicitly to replace generated benchmark outputs. The computation uses Python's standard library, avoiding changes to the user's scientific Python environment.

Import `output/manifests.json` in TraceBench, select `Iris · sepal-only baseline` as baseline and `Iris · all-feature candidate` as candidate. These manifests are marked `user-supplied` because their artifacts are produced locally; the app itself still treats supplied assertions as unverified until an artifact verifier is run.
