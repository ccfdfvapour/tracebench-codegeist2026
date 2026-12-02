"""Fixed-label macro F1. Standard library only; no model selection here."""
def macro_f1(truth, prediction):
    if not truth or len(truth) != len(prediction):
        raise ValueError('Prediction and label counts must match and be nonzero.')
    if any(x not in (0, 1, 2) for x in truth + prediction):
        raise ValueError('Expected class IDs 0, 1, 2.')
    scores = []
    for label in range(3):
        tp = sum(y == label and p == label for y, p in zip(truth, prediction))
        fp = sum(y != label and p == label for y, p in zip(truth, prediction))
        fn = sum(y == label and p != label for y, p in zip(truth, prediction))
        scores.append(2 * tp / (2 * tp + fp + fn) if 2 * tp + fp + fn else 0.0)
    return sum(scores) / 3
