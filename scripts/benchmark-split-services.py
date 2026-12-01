#!/usr/bin/env python3
"""Run bounded loopback traffic against isolated split Custerra service images."""

import argparse
from collections import Counter
import json
from pathlib import Path
import runpy
import secrets
import subprocess
import threading
import time

base = runpy.run_path(str(Path(__file__).with_name("benchmark-demo-memory.py")))
docker, observe, exercise, wait_for = (base[key] for key in ("docker", "observe", "exercise", "wait_for"))
DELHI = {"type": "Polygon", "coordinates": [[[77.174, 28.59], [77.25, 28.59], [77.226, 28.658],
                                            [77.187, 28.645], [77.174, 28.59]]]}


AIRPORTS = {"type": "Polygon", "coordinates": [[[77, 28.45], [77.35, 28.45], [77.35, 28.75],
                                               [77, 28.75], [77, 28.45]]]}


class SplitTraffic(base["Traffic"]):
    def __init__(self, origin, csrf_per_write=False, extended=False):
        super().__init__(origin, csrf_per_write)
        self.extended = extended
        self.official = Counter()
        self._official_lock = threading.Lock()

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
        if self.extended:
            requests.extend([
                ("/api/v1/intelligence/exposure/infrastructure/airports", AIRPORTS),
                ("/api/v1/intelligence/cyclones/active", None),
            ])
        path, body = requests[index % len(requests)]
        status, elapsed, raw = self.call(path, body)
        if body is not None and status == 200:
            data = json.loads(raw)
            if body == AIRPORTS:
                if data.get("matchedRecords") != 2 or data.get("coverage") != "PARTIAL_INVENTORY":
                    status = "INVALID_AIRPORT_EXPOSURE"
            else:
                reports = data.get("reports", [])
                if len(reports) != 1 or reports[0]["dataset"]["geography"] != "India" or reports[0]["estimatedPeople"] < 800000:
                    status = "INVALID_EXPOSURE"
        if path.endswith("/cyclones/active") and status == 200:
            finding = json.loads(raw).get("status", "INVALID_SOURCE_SNAPSHOT")
            with self._official_lock:
                self.official[finding] += 1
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

    def diagnostics(service, event):
        logs = subprocess.run(["docker", "logs", containers[service]], stdout=subprocess.PIPE,
                              stderr=subprocess.STDOUT, text=True, check=False).stdout
        return [line for line in logs.splitlines() if event in line][-20:]

    def sql(statement):
        return docker("exec", containers["database"], "psql", "-X", "-tA", "-v", "ON_ERROR_STOP=1",
                      "-U", "custerra_fixture", "-d", "custerra_fixture", "-c", statement)

    def seed_travel(count):
        sql(f"""
            insert into user_account(id,username,password_hash) values
                ('aaaaaaaa-0000-4000-8000-000000000001','split_travel_fixture','synthetic-only')
                on conflict do nothing;
            insert into workspace_organization values
                ('aaaaaaaa-0000-4000-8000-000000000002','aaaaaaaa-0000-4000-8000-000000000001','Synthetic portfolio fixture',now())
                on conflict do nothing;
            insert into monitored_journey(id,name,status,route,created_at,owner_id)
            values ('aaaaaaaa-0000-4000-8000-000000000003','Synthetic drive','PAUSED',
              '{{"points":[{{"latitude":38.89,"longitude":-77.03}},{{"latitude":38.92,"longitude":-77.00}}],
                 "corridorKm":10,"days":7,"minMagnitude":4}}',now(),'aaaaaaaa-0000-4000-8000-000000000001')
               on conflict do nothing;
            with inserted as (
                insert into organization_travel_portfolio(organization_id,id,name,created_at,next_run_at)
                select 'aaaaaaaa-0000-4000-8000-000000000002',gen_random_uuid(),'Synthetic travel portfolio',now(),now()
                from generate_series(1,{count}) returning organization_id,id
            )
            insert into organization_travel_share(organization_id,portfolio_id,journey_id,owner_id,consented_at,expires_at)
            select organization_id,id,'aaaaaaaa-0000-4000-8000-000000000003','aaaaaaaa-0000-4000-8000-000000000001',
                now(),now()+interval '1 hour' from inserted
            """)

    def completed_travel():
        return int(sql("select count(*) from organization_travel_portfolio where assessment is not null"))

    def travel_state():
        return json.loads(sql("""
            select json_build_object(
                'submitted', count(*),
                'completed', count(*) filter (where assessment is not null),
                'failed', count(*) filter (where last_error is not null),
                'due', count(*) filter (where next_run_at<=now() and lease_until is null),
                'workerRecorded', exists(select 1 from worker_execution_status where job='organization_travel')
            ) from organization_travel_portfolio
            """))

    try:
        start("database", ["-e", "POSTGRES_DB=custerra_fixture", "-e", "POSTGRES_USER=custerra_fixture",
                           "-e", f"POSTGRES_PASSWORD={password}"])
        if not wait_for(lambda: "accepting connections" in docker(
                "exec", containers["database"], "pg_isready", "-h", "127.0.0.1", check=False), 40):
            raise RuntimeError("Fixture database did not start")
        start("api", ["-p", "127.0.0.1::8080", "-e", "DB_URL=jdbc:postgresql://database:5432/custerra_fixture",
                      "-e", "DB_USERNAME=custerra_fixture", "-e", f"DB_PASSWORD={password}",
                      "-e", "PUBLIC_REQUESTS_PER_MINUTE=4000", "-e", f"CUSTERRA_NHC_ENABLED={str(args.extended).lower()}"])
        start("web", ["-p", "127.0.0.1::3000", "-e", "BACKEND_INTERNAL_URL=http://api:8080"])
        start("research", ["-p", "127.0.0.1::8001"])
        traffic = SplitTraffic("http://" + docker("port", containers["web"], "3000/tcp"), csrf_per_write=True, extended=args.extended)
        api = SplitTraffic("http://" + docker("port", containers["api"], "8080/tcp"))
        research = SplitTraffic("http://" + docker("port", containers["research"], "8001/tcp"))
        if not wait_for(lambda: api.call("/actuator/health/readiness", timeout=2)[0] == 200, 140):
            raise RuntimeError("Split API did not become ready")
        if not wait_for(lambda: traffic.call("/", timeout=2)[0] == 200, 40):
            raise RuntimeError("Split web service did not become ready")
        result["researchHealth"] = research.call("/health", timeout=5)[0]
        if args.extended:
            seed_travel(3)
        started = time.monotonic()
        next_travel_fixture = 300

        def sample(phase):
            nonlocal next_travel_fixture
            elapsed = time.monotonic() - started
            if args.extended and phase == "sustained" and elapsed >= next_travel_fixture:
                seed_travel(1)
                next_travel_fixture += 300
            if phase not in ("sustained", "burst") or not result["samples"] or (
                    time.monotonic() - started - result["samples"][-1]["elapsedSeconds"] >= 25):
                samples = {service: observe(name, phase, started) for service, name in containers.items()}
                elapsed = round(time.monotonic() - started, 3)
                result["samples"].append({"elapsedSeconds": elapsed, "services": samples})
                print(f"{phase} {elapsed}s", flush=True)

        sample("startup")
        result["sustained"] = exercise("sustained", args.seconds, 8, 8, traffic, sample)
        result["burst"] = exercise("burst", args.burst, 12, 24, traffic, sample)
        sample("traffic_complete")
        result["nhcCatalogueResponses"] = dict(traffic.official)
        if args.extended:
            result["completedTravelPortfolios"] = completed_travel()
            result["travelBeforeRestart"] = travel_state()

        docker("pause", containers["database"])
        paused = True
        result["dbUnavailableStatus"] = api.call("/actuator/health/readiness", timeout=14)[0]
        docker("unpause", containers["database"])
        paused = False
        point = time.monotonic()
        result["dbRecovered"] = wait_for(lambda: api.call("/actuator/health/readiness", timeout=3)[0] == 200, 45)
        result["dbRecoverySeconds"] = round(time.monotonic() - point, 3)
        sample("db_recovered")

        if args.extended:
            seed_travel(1)
        point = time.monotonic()
        docker("restart", "--time", "10", containers["api"])
        result["apiRestartRecovered"] = wait_for(lambda: traffic.call("/health", timeout=3)[0] == 200, 90)
        result["apiRestartSeconds"] = round(time.monotonic() - point, 3)
        result["postRestartExposureStatus"] = traffic.hit(4)[1]
        if args.extended:
            result["travelQueueRecoveredAfterRestart"] = wait_for(
                lambda: completed_travel() > result["completedTravelPortfolios"], 65)
            result["travelAfterRestart"] = travel_state()
            result["apiDiagnostics"] = diagnostics("api", "api_request_failed requestId=")
            result["proxyDiagnostics"] = diagnostics("web", '"event":"api_proxy_unavailable"')
        sample("restarted")
        for service, name in containers.items():
            result.setdefault("oomKilled", {})[service] = docker("inspect", "--format", "{{.State.OOMKilled}}", name) == "true"
        if args.extended:
            for state in (result["travelBeforeRestart"], result["travelAfterRestart"]):
                if state["submitted"] != state["completed"] or not state["workerRecorded"]:
                    raise RuntimeError("Travel fixtures did not produce all required assessments")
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
    parser.add_argument("--extended", action="store_true", help="Include airports, NHC ingestion and synthetic travel leases")
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    if min(args.seconds, args.burst) <= 0:
        parser.error("Traffic phases must be positive")
    run(args)
