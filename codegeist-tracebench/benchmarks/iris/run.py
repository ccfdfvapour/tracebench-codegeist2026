"""Reproducible integration fixture, not a novel ML result or product benchmark.

Recipe fixed before execution: UCI Iris, stratified 105/45 train/test split,
split seed 17012026, eight paired seeds, 1800 one-example SGD updates,
softmax regression, learning rate .03. Baseline: sepal length only; candidate:
all four features. Train-only standardization. Last iterate, no test tuning.
"""
import csv
import hashlib
import io
import json
import math
from pathlib import Path
import random
import sys
import zipfile
from datetime import datetime, timezone
from evaluate import macro_f1

ROOT = Path(__file__).resolve().parent
OUTPUT = ROOT / 'output'
DATA = ROOT / 'data'
SEEDS = [11, 23, 37, 41, 53, 67, 79, 83]
STEPS = 1800
RATE = 0.03
SPLIT_SEED = 17012026
URL = 'https://archive.ics.uci.edu/static/public/53/iris.zip'

def sha(raw):
    return hashlib.sha256(raw).hexdigest()

def encoded(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=True).encode()

def write_json(path, value):
    path.write_bytes(encoded(value) + b'\n')
    return sha(path.read_bytes())

def acquire():
    DATA.mkdir(exist_ok=True)
    archive = DATA / 'iris.zip'
    if not archive.exists():
        # requests is only an optional acquisition helper; the benchmark itself
        # uses Python's standard library. Offline re-runs use the saved archive.
        try:
            import requests
            r = requests.get(URL, timeout=60)
            r.raise_for_status()
            archive.write_bytes(r.content)
        except ImportError:
            from urllib.request import urlopen
            with urlopen(URL, timeout=60) as response:
                archive.write_bytes(response.read())
    with zipfile.ZipFile(archive) as z:
        raw = z.read('iris.data')
    (DATA / 'iris.data').write_bytes(raw)
    rows = [row for row in csv.reader(io.StringIO(raw.decode())) if row]
    labels = {'Iris-setosa': 0, 'Iris-versicolor': 1, 'Iris-virginica': 2}
    dataset = [(i, [float(x) for x in row[:4]], labels[row[4]]) for i, row in enumerate(rows)]
    assert len(dataset) == 150 and all(len(x[1]) == 4 for x in dataset)
    return dataset, sha(raw), sha(archive.read_bytes())

def partition(rows):
    rng = random.Random(SPLIT_SEED)
    train_ids, test_ids = [], []
    for label in range(3):
        ids = [r[0] for r in rows if r[2] == label]
        rng.shuffle(ids)
        train_ids.extend(ids[:35]); test_ids.extend(ids[35:])
    # This order is frozen once, before predictions exist; no later rematching.
    return [rows[i] for i in train_ids], [rows[i] for i in test_ids]

def train_model(train, feature_ids, seed):
    centers = [sum(x[1][j] for x in train) / len(train) for j in feature_ids]
    scales = [math.sqrt(sum((x[1][j] - m) ** 2 for x in train) / len(train)) for j, m in zip(feature_ids, centers)]
    def vector(row):
        return [(row[1][j] - m) / s for j, m, s in zip(feature_ids, centers, scales)] + [1.0]
    init = random.Random(seed)
    weights = [[init.uniform(-0.01, 0.01) for _ in range(len(feature_ids) + 1)] for _ in range(3)]
    # Separate sampling RNG guarantees the same sampled observations even when
    # the number of feature parameters differs between these two treatments.
    sampler = random.Random(seed + 100000)
    for _ in range(STEPS):
        row = train[sampler.randrange(len(train))]
        x = vector(row)
        logits = [sum(a * b for a, b in zip(w, x)) for w in weights]
        largest = max(logits)
        exps = [math.exp(a - largest) for a in logits]
        total = sum(exps)
        for k in range(3):
            error = exps[k] / total - int(row[2] == k)
            for j in range(len(x)):
                weights[k][j] -= RATE * error * x[j]
    return {'featureIds': feature_ids, 'centers': centers, 'scales': scales, 'weights': weights, 'seed': seed, 'steps': STEPS, 'learningRate': RATE}

def predict(model, rows):
    prediction = []
    for row in rows:
        x = [(row[1][j] - m) / s for j, m, s in zip(model['featureIds'], model['centers'], model['scales'])] + [1.0]
        logits = [sum(a * b for a, b in zip(w, x)) for w in model['weights']]
        prediction.append(max(range(3), key=lambda k: logits[k]))
    return prediction

def main():
    if OUTPUT.exists() and any(OUTPUT.iterdir()) and '--rerun' not in sys.argv:
        raise SystemExit('Existing output preserved. Use --rerun to reproduce this generated benchmark output.')
    OUTPUT.mkdir(exist_ok=True)
    rows, data_hash, archive_hash = acquire()
    train, test = partition(rows)
    ids_hash = write_json(OUTPUT / 'ordered-test-ids.json', [r[0] for r in test])
    train_hash = write_json(OUTPUT / 'ordered-train-ids.json', [r[0] for r in train])
    evaluation_hash = sha((ROOT / 'evaluate.py').read_bytes())
    timestamp = datetime.now(timezone.utc).isoformat()
    manifests = []
    prediction_rows = []
    for run_id, name, features in [('iris-sepal-baseline', 'Iris · sepal-only baseline', [0]), ('iris-full-candidate', 'Iris · all-feature candidate', [0, 1, 2, 3])]:
        models, replicates = [], []
        for seed in SEEDS:
            model = train_model(train, features, seed)
            prediction = predict(model, test)
            value = macro_f1([r[2] for r in test], prediction)
            models.append(model); replicates.append({'seed': seed, 'value': value})
            prediction_rows.extend({'runId': run_id, 'seed': seed, 'sampleId': row[0], 'truth': row[2], 'prediction': p} for row, p in zip(test, prediction))
            print(f'{run_id} seed={seed}: macro-F1={value:.6f}', flush=True)
        artifact_hash = write_json(OUTPUT / (run_id + '-models.json'), models)
        manifests.append({
            'schemaVersion': 1, 'id': run_id, 'name': name,
            'model': f'Softmax SGD / {len(features)} feature(s)', 'createdAt': timestamp,
            'provenance': 'user-supplied', 'task': 'Iris species classification',
            'dataset': {'name': 'UCI Iris', 'version': data_hash, 'split': 'frozen-test', 'sampleCount': len(test), 'sampleOrderHash': ids_hash},
            'evaluation': {'codeHash': evaluation_hash, 'protocol': 'macro-F1, fixed labels 0/1/2, zero division=0', 'metric': 'macro-F1', 'unit': 'score', 'direction': 'higher'},
            'training': {'steps': STEPS, 'dataVersion': train_hash, 'precision': 'Python float64'},
            'checkpoint': {'selection': 'last', 'selectionSplit': 'training', 'artifactHash': artifact_hash},
            'replicates': replicates,
            'notes': 'Real local execution on public UCI Iris, not synthetic metrics. Deliberately simple feature-ablation integration fixture; not a novel ML result. Same SGD update count is not equal FLOPs. No validation/test-based model selection. Raw dataset retains UCI iris.data values. Source and limitations: benchmarks/iris/README.md.'
        })
    write_json(OUTPUT / 'manifests.json', manifests)
    write_json(OUTPUT / 'predictions.json', prediction_rows)
    write_json(OUTPUT / 'provenance.json', {
        'executedAt': timestamp, 'sourceUrl': URL, 'sourceArchiveSha256': archive_hash, 'rawDataSha256': data_hash,
        'benchmarkScriptSha256': sha(Path(__file__).read_bytes()), 'evaluatorSha256': evaluation_hash,
        'python': sys.version, 'splitSeed': SPLIT_SEED, 'trainCount': len(train), 'testCount': len(test),
        'seedIds': SEEDS, 'steps': STEPS, 'learningRate': RATE,
        'recipe': 'One versus four train-standardized features; last-iterate softmax; paired SGD observation draws; no test-based tuning.'
    })
    print('Saved real models, ordered IDs, predictions, manifests and provenance to', OUTPUT)

if __name__ == '__main__':
    main()
