"""Verify the frozen high-flow release and evaluate its later, untouched 2025 samples."""

import argparse
from datetime import date
import hashlib
import json
from pathlib import Path

from sklearn.metrics import average_precision_score, brier_score_loss

from .streamflow_benchmark import GAUGES, ONE_DAY, approved_rows, features, fetch, logistic_probability

FIRST = date(2024, 12, 25)
LAST = date(2025, 12, 31)
MODEL_ID = "high-flow-logistic-v1"
REGISTRY = Path(__file__).resolve().parents[2] / "research" / "model-registry-v1.json"
ARCHIVE_VERSION = "usgs-daily-mean-flow-2025-followup-v1"


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def open_release(registry=REGISTRY):
    manifest_bytes = registry.read_bytes()
    manifest = json.loads(manifest_bytes)
    release = manifest["models"][MODEL_ID]
    if manifest["schemaVersion"] != 1 or release["status"] != "RESEARCH_ONLY":
        raise ValueError("The registry must identify a supported research release.")
    verified = {}
    root = registry.resolve().parent
    for role in ("model", "evaluation", "dataset"):
        reference = release["artifacts"][role]
        artifact = (root / reference["path"]).resolve()
        if artifact.parent != root:
            raise ValueError("Artifact must reside beside its registry.")
        content = artifact.read_bytes()
        if sha256(content) != reference["sha256"]:
            raise ValueError(f"Registry digest did not match {role}.")
        verified[role] = json.loads(content)
    model, evaluation, dataset = (verified[key] for key in ("model", "evaluation", "dataset"))
    source_digest = release["artifacts"]["dataset"]["sha256"]
    if (model["modelVersion"] != MODEL_ID or model["dataset"] != dataset["version"]
            or model["archiveManifestSha256"] != source_digest or evaluation["archiveManifestSha256"] != source_digest):
        raise ValueError("Model and evaluation do not identify the registered training archive.")
    return sha256(manifest_bytes), model, evaluation


def acquire(out):
    out.mkdir(parents=True, exist_ok=False)
    manifest = {"version": ARCHIVE_VERSION, "firstInputDate": str(FIRST), "lastTargetDate": str(LAST), "gauges": {}}
    for gauge, group in GAUGES.items():
        payload, uri = fetch(gauge, FIRST, LAST, limit=500)
        approved = approved_rows(payload, gauge, FIRST, LAST, minimum=1)
        (out / f"{gauge}.geojson").write_bytes(payload)
        manifest["gauges"][gauge] = {"group": group, "url": uri, "sha256": sha256(payload), "approvedDays": len(approved)}
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")


def predictions(values, model, gauge):
    threshold = model["referenceP95"][gauge]
    samples = []
    for target, observed in sorted(values.items()):
        if target.year != 2025:
            continue
        cutoff = target - ONE_DAY
        predictors = features(values, cutoff, threshold)
        if predictors is not None:
            samples.append((int(observed > threshold), logistic_probability(model, predictors), int(values[cutoff] > threshold)))
    return samples


def summary(rows):
    if not rows:
        return {"rows": 0, "events": 0, "brier": None, "averagePrecision": None, "observedRate": None,
                "meanProbability": None, "deterministicPersistenceBrier": None}
    actual, probabilities, persistence = zip(*rows)
    return {"rows": len(rows), "events": sum(actual), "brier": brier_score_loss(actual, probabilities),
            "averagePrecision": average_precision_score(actual, probabilities) if any(actual) else None,
            "observedRate": sum(actual) / len(actual), "meanProbability": sum(probabilities) / len(probabilities),
            "deterministicPersistenceBrier": brier_score_loss(actual, persistence)}


def evaluate(archive, registry=REGISTRY):
    registry_digest, model, reference = open_release(registry)
    manifest_bytes = (archive / "manifest.json").read_bytes()
    manifest = json.loads(manifest_bytes)
    if manifest["version"] != ARCHIVE_VERSION or set(manifest["gauges"]) != set(GAUGES):
        raise ValueError("Expected the registered six-gauge follow-up sample.")
    metrics = {}
    groups = {"development": [], "spatial_holdout": []}
    for gauge, group in GAUGES.items():
        payload = (archive / f"{gauge}.geojson").read_bytes()
        if sha256(payload) != manifest["gauges"][gauge]["sha256"]:
            raise ValueError("Follow-up data digest mismatch.")
        rows = predictions(approved_rows(payload, gauge, FIRST, LAST, minimum=1), model, gauge)
        metrics[gauge] = {**summary(rows), "unscoredDays": 365 - len(rows)}
        groups[group].extend(rows)
    comparisons = {}
    for group, holdout in (("development", "holdout_time"), ("spatial_holdout", "holdout_sites")):
        recent = summary(groups[group])
        earlier = reference["holdouts"][holdout]["logistic"]
        comparisons[group] = {**recent, "historicalBrier": earlier["brier"],
                              "historicalObservedRate": earlier["events"] / earlier["rows"],
                              "brierChange": None if recent["brier"] is None else recent["brier"] - earlier["brier"]}
    return {"model": MODEL_ID, "classification": "Retrospective out-of-time discharge-proxy evaluation",
            "registrySha256": registry_digest, "followUpManifestSha256": sha256(manifest_bytes),
            "gauges": metrics, "groups": comparisons,
            "limitations": "One later year at registered gauges. Uses approved daily discharge; independent flood labels and live prospective evidence are pending."}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="operation", required=True)
    commands.add_parser("verify")
    commands.add_parser("acquire").add_argument("archive", type=Path)
    commands.add_parser("evaluate").add_argument("archive", type=Path)
    args = parser.parse_args()
    if args.operation == "verify":
        digest, _, _ = open_release()
        print(json.dumps({"model": MODEL_ID, "status": "VERIFIED_RESEARCH_RELEASE", "registrySha256": digest}))
    elif args.operation == "acquire":
        acquire(args.archive)
    else:
        print(json.dumps(evaluate(args.archive), indent=2))
