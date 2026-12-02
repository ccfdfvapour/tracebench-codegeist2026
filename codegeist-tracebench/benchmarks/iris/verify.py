"""Verify generated benchmark artifacts and replay inference without training."""
import json
from pathlib import Path
from run import ROOT, OUTPUT, SEEDS, STEPS, acquire, sha, predict
from evaluate import macro_f1

def read(name):
    return json.loads((OUTPUT / name).read_text(encoding='utf-8'))

def main():
    rows, data_hash, archive_hash = acquire()
    source = read('provenance.json')
    assert source['sourceArchiveSha256'] == archive_hash, 'Archive hash changed'
    assert source['rawDataSha256'] == data_hash, 'Dataset hash changed'
    assert source['benchmarkScriptSha256'] == sha((ROOT/'run.py').read_bytes()), 'Training script changed'
    assert source['evaluatorSha256'] == sha((ROOT/'evaluate.py').read_bytes()), 'Evaluator changed'
    test_ids, train_ids = read('ordered-test-ids.json'), read('ordered-train-ids.json')
    assert len(test_ids) == len(set(test_ids)) == 45
    assert len(train_ids) == len(set(train_ids)) == 105
    assert not set(test_ids).intersection(train_ids), 'Train/test leakage'
    assert set(test_ids + train_ids) == set(range(150))
    test_rows = [rows[i] for i in test_ids]
    manifests, predictions = read('manifests.json'), read('predictions.json')
    assert len(manifests) == 2
    assert len(predictions) == 2 * len(SEEDS) * len(test_rows)
    for run in manifests:
        assert run['dataset']['version'] == data_hash
        assert run['dataset']['sampleCount'] == len(test_ids)
        assert run['dataset']['sampleOrderHash'] == sha((OUTPUT/'ordered-test-ids.json').read_bytes())
        assert run['training']['dataVersion'] == sha((OUTPUT/'ordered-train-ids.json').read_bytes())
        assert run['training']['steps'] == STEPS
        assert run['evaluation']['codeHash'] == source['evaluatorSha256']
        model_file = run['id'] + '-models.json'
        assert run['checkpoint']['artifactHash'] == sha((OUTPUT/model_file).read_bytes())
        assert run['checkpoint']['selection'] == 'last' and run['checkpoint']['selectionSplit'] == 'training'
        models = read(model_file)
        assert [m['seed'] for m in models] == SEEDS
        assert [r['seed'] for r in run['replicates']] == SEEDS
        for model, replicate in zip(models, run['replicates']):
            saved = [p for p in predictions if p['runId'] == run['id'] and p['seed'] == model['seed']]
            assert [p['sampleId'] for p in saved] == test_ids, 'Prediction ordering changed'
            assert [p['truth'] for p in saved] == [r[2] for r in test_rows]
            replay = predict(model, test_rows)
            assert replay == [p['prediction'] for p in saved], 'Saved predictions differ from model replay'
            measured = macro_f1([r[2] for r in test_rows], replay)
            assert abs(measured - replicate['value']) < 1e-12, 'Manifest metric differs from predictions'
        average = sum(r['value'] for r in run['replicates']) / len(SEEDS)
        print(f'VERIFIED {run["id"]}: 8 models, 360 predictions, macro-F1 mean={average:.6f}')
    print('PASS: source hashes, evaluator, disjoint splits, exact ordering, all models, predictions and metrics.')

if __name__ == '__main__':
    main()
