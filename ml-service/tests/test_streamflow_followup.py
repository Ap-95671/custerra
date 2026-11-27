from datetime import date, timedelta
from pathlib import Path
import shutil

import pytest

from research.streamflow_followup import MODEL_ID, REGISTRY, open_release, predictions


def test_registry_checks_digest_and_source_linkage(tmp_path):
    files = (REGISTRY.name, "streamflow-logistic-v1.json", "streamflow-evaluation-v1.json", "streamflow-dataset-v1.json")
    for name in files:
        shutil.copyfile(REGISTRY.parent / name, tmp_path / name)
    _, model, _ = open_release(tmp_path / REGISTRY.name)
    assert model["modelVersion"] == MODEL_ID
    altered = tmp_path / "streamflow-logistic-v1.json"
    altered.write_bytes(altered.read_bytes() + b"\n")
    with pytest.raises(ValueError, match="digest did not match"):
        open_release(tmp_path / REGISTRY.name)


def test_followup_label_does_not_enter_probability_or_persistence():
    _, model, _ = open_release(Path(REGISTRY))
    gauge = "01646500"
    target = date(2025, 1, 1)
    threshold = model["referenceP95"][gauge]
    rows = {target - timedelta(days=offset): threshold * .5 for offset in range(1, 8)}
    before = predictions({**rows, target: threshold * .9}, model, gauge)
    after = predictions({**rows, target: threshold * 1.1}, model, gauge)
    assert before[0][0] == 0 and after[0][0] == 1
    assert before[0][1:] == after[0][1:]
