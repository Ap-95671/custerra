#!/usr/bin/env python3
"""Run bounded loopback traffic against isolated split Custerra service images."""

import argparse
import json
from pathlib import Path
import runpy
import secrets
import time

base = runpy.run_path(str(Path(__file__).with_name("benchmark-demo-memory.py")))
docker, observe, exercise, wait_for = (base[key] for key in ("docker", "observe", "exercise", "wait_for"))
DELHI = {"type": "Polygon", "coordinates": [[[77.174, 28.59], [77.25, 28.59], [77.226, 28.658],
                                            [77.187, 28.645], [77.174, 28.59]]]}


class SplitTraffic(base["Traffic"]):
    def hit(self, index):
        requests = [
            ("/", None),
            ("/map", None),
            ("/history/floods", None),
            ("/insights/cyclones", None),
            ("/api/v1/intelligence/exposure/population/compare", {"footprint": DELHI, "datasets": []}),
            ("/api/v1/intelligence/historical-floods/2182/exposure", None),
            ("/api/v1/intelligence/cyclones/archive/al022024/007", None),
            ("/api/v1/intelligence/exposure/population/datasets?bbox=77.17,28.59,77.25,28.66", None),
        ]
        path, body = requests[index % len(requests)]
        status, elapsed, raw = self.call(path, body)
        if body is not None and status == 200:
            reports = json.loads(raw).get("reports", [])
            if len(reports) != 1 or reports[0]["dataset"]["geography"] != "India" or reports[0]["estimatedPeople"] < 800000:
                status = "INVALID_EXPOSURE"
        return path, status, elapsed, "GET" if body is None else "POST"


def run(args):
    network = "custerra-split-" + secrets.token_hex(5)
    containers = {service: network + "-" + service for service in ("database", "api", "web", "research")}
    limits = {"database": 384, "api": 1280, "web": 512, "research": 384}
    images = dict(database=args.database, api=args.api, web=args.web, research=args.research)
    password = secrets.token_urlsafe(30)
    result = {"images": {service: docker("image", "inspect", "--format",
                                         "{{.Id}} {{.Architecture}}", image)
                         for service, image in images.items()},
              "limitsMiB": limits, "cpusPerService": 1, "samples": []}
    docker("network", "create", network)
    paused = False

    def start(service, arguments):
        docker("run", "--detach", "--pull=never", "--network", network, "--network-alias", service,
               "--name", containers[service], "--memory", f"{limits[service]}m", "--cpus", "1",
               *arguments, images[service])

    try:
        start("database", ["-e", "POSTGRES_DB=custerra_fixture", "-e", "POSTGRES_USER=custerra_fixture",
                           "-e", f"POSTGRES_PASSWORD={password}"])
        if not wait_for(lambda: "accepting connections" in docker(
                "exec", containers["database"], "pg_isready", "-h", "127.0.0.1", check=False), 40):
            raise RuntimeError("Fixture database did not start")
        start("api", ["-p", "127.0.0.1::8080", "-e", "DB_URL=jdbc:postgresql://database:5432/custerra_fixture",
                      "-e", "DB_USERNAME=custerra_fixture", "-e", f"DB_PASSWORD={password}",
                      "-e", "PUBLIC_REQUESTS_PER_MINUTE=4000", "-e", "CUSTERRA_NHC_ENABLED=false"])
        start("web", ["-p", "127.0.0.1::3000", "-e", "BACKEND_INTERNAL_URL=http://api:8080"])
        start("research", ["-p", "127.0.0.1::8001"])
        traffic = SplitTraffic("http://" + docker("port", containers["web"], "3000/tcp"), csrf_per_write=True)
        api = SplitTraffic("http://" + docker("port", containers["api"], "8080/tcp"))
        research = SplitTraffic("http://" + docker("port", containers["research"], "8001/tcp"))
        if not wait_for(lambda: api.call("/actuator/health/readiness", timeout=2)[0] == 200, 140):
            raise RuntimeError("Split API did not become ready")
        if not wait_for(lambda: traffic.call("/", timeout=2)[0] == 200, 40):
            raise RuntimeError("Split web service did not become ready")
        result["researchHealth"] = research.call("/health", timeout=5)[0]
        started = time.monotonic()

        def sample(phase):
            if phase not in ("sustained", "burst") or not result["samples"] or (
                    time.monotonic() - started - result["samples"][-1]["elapsedSeconds"] >= 25):
                samples = {service: observe(name, phase, started) for service, name in containers.items()}
                result["samples"].append({"elapsedSeconds": round(time.monotonic() - started, 3), "services": samples})

        sample("startup")
        result["sustained"] = exercise("sustained", args.seconds, 8, 8, traffic, sample)
        result["burst"] = exercise("burst", args.burst, 12, 24, traffic, sample)
        sample("traffic_complete")

        docker("pause", containers["database"])
        paused = True
        result["dbUnavailableStatus"] = api.call("/actuator/health/readiness", timeout=14)[0]
        docker("unpause", containers["database"])
        paused = False
        point = time.monotonic()
        result["dbRecovered"] = wait_for(lambda: api.call("/actuator/health/readiness", timeout=3)[0] == 200, 45)
        result["dbRecoverySeconds"] = round(time.monotonic() - point, 3)
        sample("db_recovered")

        point = time.monotonic()
        docker("restart", "--time", "10", containers["api"])
        result["apiRestartRecovered"] = wait_for(lambda: api.call("/actuator/health/readiness", timeout=3)[0] == 200, 90)
        result["apiRestartSeconds"] = round(time.monotonic() - point, 3)
        result["postRestartExposureStatus"] = traffic.hit(4)[1]
        sample("restarted")
        for service, name in containers.items():
            result.setdefault("oomKilled", {})[service] = docker("inspect", "--format", "{{.State.OOMKilled}}", name) == "true"
    except Exception as error:
        result["failure"] = type(error).__name__
        raise
    finally:
        args.output.write_text(json.dumps(result, indent=2) + "\n")
        if paused:
            docker("unpause", containers["database"], check=False)
        for name in containers.values():
            docker("rm", "-f", name, check=False)
        docker("network", "rm", network, check=False)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("api", "web", "research", "database"):
        parser.add_argument("--" + name, required=True)
    parser.add_argument("--seconds", type=int, default=1800)
    parser.add_argument("--burst", type=int, default=40)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    if min(args.seconds, args.burst) <= 0:
        parser.error("Traffic phases must be positive")
    run(args)
