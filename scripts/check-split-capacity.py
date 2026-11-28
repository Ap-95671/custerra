#!/usr/bin/env python3
"""Check the Cycle 6 local split-service measurements against release gates."""
import argparse
import json
import math
from pathlib import Path


def check(traffic, cold, local):
    failures = []

    def require(condition, label):
        if not condition:
            failures.append(label)

    require(not traffic.get("failure"), "traffic harness completed")
    sides = ("sustained", "burst")
    for phase in sides:
        evidence = traffic[phase]
        statuses = evidence["statuses"]
        require(evidence["requests"] > 0 and sum(statuses.values()) == evidence["requests"],
                f"{phase} request count")
        require(all(key.endswith(" [200]") for key in statuses), f"{phase} workload responses")
        require(evidence["p95Ms"] < 500, f"{phase} mixed workload p95 below 500 ms")
    require(traffic["sustained"]["elapsedSeconds"] >= 1800, "at least 30 minutes of sustained traffic")

    headroom = {}
    for service, limit in traffic["limitsMiB"].items():
        samples = [row["services"][service] for row in traffic["samples"]]
        peak_mib = max(row["peak"] for row in samples) / (1024 * 1024)
        headroom[service] = round(100 * (1 - peak_mib / limit), 2)
        require(peak_mib > 0 and peak_mib <= limit * .85, f"{service} peak memory headroom")
        require(not traffic["oomKilled"][service] and all(
            row["events"].get(key, 0) == 0 for row in samples for key in ("max", "oom", "oom_kill")),
            f"{service} cgroup memory and OOM events")

    require(traffic["researchHealth"] == 200, "research startup")
    nhc = traffic.get("nhcCatalogueResponses", {})
    require(nhc.get("NO_ACTIVE_STORMS_LISTED", 0) + nhc.get("SOURCE_SNAPSHOT", 0) > 0,
            "official NHC catalogue retrieved in the mixed workload")
    require(traffic["dbUnavailableStatus"] == 503 and traffic["dbRecovered"], "intentional database outage and recovery")
    require(traffic["apiRestartRecovered"] and traffic["postRestartExposureStatus"] == 200, "API and exposure restart")
    for phase in ("travelBeforeRestart", "travelAfterRestart"):
        state = traffic.get(phase, {})
        require(state.get("workerRecorded") and state.get("submitted", 0) > 0
                and state["submitted"] == state["completed"] and state["failed"] == 0,
                f"{phase} synthetic worker assessments")
    require(traffic.get("travelQueueRecoveredAfterRestart"), "synthetic travel queue restart")

    cold_ms = sorted(row["ms"] for row in cold)
    p95_cold = cold_ms[math.ceil(len(cold_ms) * .95) - 1] if cold_ms else None
    require(len(set(row["region"] for row in cold)) == len(cold) >= 20, "at least 20 distinct cold NWS areas")
    require(all(row["status"] == 200 and row["coverage"] in ("COMPLETE", "PARTIAL")
                and row.get("retrievedAt") for row in cold)
            and len({row.get("retrievedAt") for row in cold}) == len(cold),
            "independent cold NWS source retrieval and explicit response coverage")
    require(p95_cold is not None and p95_cold < 10000, "cold NWS p95 below 10 seconds")
    required = {
        "/api/v1/intelligence/exposure/population/compare",
        "/api/v1/intelligence/historical-floods/2182/exposure",
        "/api/v1/intelligence/cyclones/archive/al022024/007",
        "/api/v1/intelligence/exposure/infrastructure/airports",
    }
    require({row["path"] for row in local} == required, "representative local-data routes")
    for row in local:
        require(row["samples"] >= 30 and row["statuses"] == {"200": row["samples"]},
                row["path"] + " timed local responses")
        require(row["p95Ms"] < 500, row["path"] + " local p95 below 500 ms")
    return {"scope": "LOCAL_SPLIT_SERVICE_FIXTURES", "passed": not failures,
            "unmetGates": failures, "headroomPercent": headroom, "coldNwsP95Ms": p95_cold}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for label in ("traffic", "cold-nws", "local-routes"):
        parser.add_argument("--" + label, type=Path, required=True)
    args = parser.parse_args()
    verdict = check(json.loads(args.traffic.read_text()),
                    [json.loads(line) for line in args.cold_nws.read_text().splitlines()],
                    json.loads(args.local_routes.read_text()))
    print(json.dumps(verdict, indent=2))
    raise SystemExit(0 if verdict["passed"] else 1)
