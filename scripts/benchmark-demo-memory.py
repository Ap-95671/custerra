#!/usr/bin/env python3
"""Measure a local demo image using synthetic traffic and disposable PostgreSQL."""

import argparse
import concurrent.futures
import http.cookiejar
import json
import os
from pathlib import Path
import secrets
import subprocess
import threading
import time
import urllib.error
import urllib.request


FOOTPRINT = {"type": "Polygon", "coordinates": [[[85.29, 27.69], [85.325, 27.69],
    [85.325, 27.72], [85.29, 27.72], [85.29, 27.69]]]}
COUNTERS = ("current", "peak", "events", "stat")
SAMPLE = r'''
for metric in current peak events stat; do
  echo "[$metric]"
  cat "/sys/fs/cgroup/memory.$metric"
done
for status in /proc/[0-9]*/status; do
  pid=${status#/proc/}; pid=${pid%/status}
  name=$(cat "/proc/$pid/comm" 2>/dev/null) || continue
  case "$name" in java|node|next-server*)
    echo "[$name.$pid]"
    grep -E '^(VmRSS|RssAnon|RssFile|Threads):' "$status" || true
    ;;
  esac
done
'''


def docker(*args, check=True):
    return subprocess.run(["docker", *args], check=check, capture_output=True, text=True).stdout.strip()


def kv(text):
    values = {}
    for line in text.splitlines():
        if line.startswith("["):
            name = line[1:-1]
            values[name] = {} if name not in COUNTERS[:2] else None
        elif name in COUNTERS[:2]:
            values[name] = int(line)
        else:
            key, number, *_ = line.split()
            values[name][key.rstrip(":")] = int(number)
    return values


def observe(container, label, start):
    sample = kv(docker("exec", container, "sh", "-ec", SAMPLE))
    sample["phase"] = label
    sample["elapsedSeconds"] = round(time.monotonic() - start, 3)
    return sample


class Traffic:
    def __init__(self, base, csrf_per_write=False):
        self.base = base
        self.csrf_per_write = csrf_per_write
        self.local = threading.local()

    def call(self, path, body=None, timeout=10):
        start = time.monotonic()
        if not hasattr(self.local, "browser"):
            self.local.browser = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
            self.local.token = None
        headers = {}
        if body is not None:
            if self.local.token is None or self.csrf_per_write:
                status, _, raw = self.call("/api/v1/auth/csrf")
                if status != 200:
                    return status, round((time.monotonic() - start) * 1000, 2), raw
                self.local.token = json.loads(raw)
            token = self.local.token
            headers.update({"Content-Type": "application/json", token["headerName"]: token["token"]})
        request = urllib.request.Request(self.base + path, data=None if body is None else json.dumps(body).encode(), headers=headers)
        try:
            with self.local.browser.open(request, timeout=timeout) as response:
                status, raw = response.status, response.read()
        except urllib.error.HTTPError as error:
            status, raw = error.code, b""
        except (OSError, ValueError):
            status, raw = 0, b""
        return status, round((time.monotonic() - start) * 1000, 2), raw

    def hit(self, index):
        path, body = [("/", None), ("/map", None), ("/satellite", None), ("/health", None),
            ("/api/v1/intelligence/exposure/population", FOOTPRINT),
            ("/api/v1/intelligence/exposure/population", None)][index % 6]
        status, elapsed, raw = self.call(path, body)
        if body is not None and status == 200 and not json.loads(raw).get("estimatedPeople"):
            # A 200 alone could hide a changed response contract or an empty geometry result.
            status = "INVALID_EXPOSURE"
        method = "GET" if body is None else "POST"
        return path, status, elapsed, method


def exercise(label, seconds, clients, rate, traffic, inspect):
    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=clients) as executor:
        started = time.monotonic()
        for second in range(seconds):
            batch = list(executor.map(traffic.hit, range(second * rate, (second + 1) * rate)))
            results.extend(batch)
            if second % 5 == 0:
                inspect(label)
            time.sleep(max(0, started + second + 1 - time.monotonic()))
    counts = {}
    by_method = {}
    for path, status, _, method in results:
        name = f"{path} [{status}]"
        counts[name] = counts.get(name, 0) + 1
        method_name = f"{method} {name}"
        by_method[method_name] = by_method.get(method_name, 0) + 1
    latencies = sorted(elapsed for _, _, elapsed, _ in results)
    return {"requests": len(results), "statuses": counts, "elapsedSeconds": round(time.monotonic() - started, 2),
        "statusesByMethod": by_method, "p50Ms": latencies[len(latencies) // 2], "p95Ms": latencies[int(len(latencies) * .95)],
        "maxMs": latencies[-1]}


def wait_for(check, seconds):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        if check():
            return True
        time.sleep(.5)
    return False


def benchmark(args):
    image_id, architecture = docker("image", "inspect", "--format", "{{.Id}} {{.Architecture}}", args.image).split()
    network = f"custerra-memory-{secrets.token_hex(4)}"
    db, app = network + "-db", network + "-app"
    password = secrets.token_hex(24)
    requested = ["-e", "DB_URL=jdbc:postgresql://" + db + ":5432/custerra_fixture?sslmode=disable",
        "-e", "DB_USERNAME=custerra_fixture", "-e", "DB_PASSWORD=" + password,
        "-e", "MONITORING_ENABLED=false", "-e", "NOTIFICATIONS_ENABLED=false",
        "-e", "PUBLIC_REQUESTS_PER_MINUTE=4000"]
    for override in args.setting:
        requested.extend(["-e", override])
    if args.zones:
        requested.extend(["-v", f"{args.zones.resolve()}:/data/nws-zones.ndjson:ro", "-e", "NWS_ZONE_BOUNDARIES_FILE=/data/nws-zones.ndjson"])
    result = {"image": image_id, "architecture": architecture, "memoryMiB": args.memory, "cpus": args.cpus,
        "zoneCatalog": bool(args.zones), "csrfPerWrite": args.csrf_per_write, "startupSeconds": None, "samples": []}
    paused = False
    docker("network", "create", network)
    try:
        docker("run", "--detach", "--rm", "--pull=never", "--network", network, "--name", db,
            "-e", "POSTGRES_DB=custerra_fixture", "-e", "POSTGRES_USER=custerra_fixture",
            "-e", "POSTGRES_PASSWORD=" + password, args.database_image)
        if not wait_for(lambda: "accepting connections" in docker("exec", db, "pg_isready", "-h", "127.0.0.1", check=False), 30):
            raise RuntimeError("Disposable database did not start")
        start = time.monotonic()
        docker("run", "--detach", "--rm", "--pull=never", "--platform", "linux/" + architecture,
            "--memory", f"{args.memory}m", "--cpus", str(args.cpus), "--network", network,
            "--name", app, "-p", "127.0.0.1::10000", *requested, args.image)
        traffic = Traffic("http://" + docker("port", app, "10000/tcp").splitlines()[0], args.csrf_per_write)

        def inspect(label):
            result["samples"].append(observe(app, label, start))

        inspect("starting")
        if not wait_for(lambda: traffic.call("/health")[0] == 200, 160):
            raise RuntimeError("Demo did not become ready within the benchmark window")
        result["startupSeconds"] = round(time.monotonic() - start, 3)
        inspect("ready")
        time.sleep(5)
        inspect("idle")
        result["sustained"] = exercise("sustained", args.sustained, 8, 8, traffic, inspect)
        result["burst"] = exercise("burst", args.burst, 16, 24, traffic, inspect)
        inspect("after-burst")
        if args.live_nearby:
            path = "/api/v1/intelligence/nearby?latitude=39.0&longitude=-76.7&radiusKm=120&days=7"
            status, elapsed, raw = traffic.call(path, timeout=45)
            payload = json.loads(raw) if status == 200 else {}
            result["nearby"] = {"status": status, "elapsedMs": elapsed, "matches": len(payload.get("items", [])),
                "sources": [{k: item.get(k) for k in ("source", "coverageStatus")} for item in payload.get("sources", [])]}
            inspect("after-nearby")
        if args.recovery:
            docker("pause", db)
            paused = True
            down, outage_ms, _ = traffic.call("/health")
            recover_start = time.monotonic()
            docker("unpause", db)
            paused = False
            ready = wait_for(lambda: traffic.call("/health")[0] == 200, 30)
            result["databaseRecovery"] = {"outageHttpStatus": down, "outageMs": outage_ms,
                "ready": ready, "recoverySeconds": round(time.monotonic() - recover_start, 3)}
            inspect("after-recovery")
    except (RuntimeError, subprocess.CalledProcessError) as failure:
        result["error"] = str(failure) if isinstance(failure, RuntimeError) else "Local container command failed"
    finally:
        if paused:
            docker("unpause", db, check=False)
        if args.logs:
            logs = subprocess.run(["docker", "logs", app], capture_output=True, text=True)
            args.logs.write_text(logs.stdout + logs.stderr)
        docker("stop", "-t", "30", app, check=False)
        docker("stop", "-t", "10", db, check=False)
        docker("network", "rm", network, check=False)
        args.output.write_text(json.dumps(result, indent=2) + "\n")
    return "error" not in result


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("image")
    cli.add_argument("--database-image", default="postgres:17-alpine")
    cli.add_argument("--memory", type=int, default=512)
    cli.add_argument("--cpus", type=float, default=1.0)
    cli.add_argument("--sustained", type=int, default=45)
    cli.add_argument("--burst", type=int, default=15)
    cli.add_argument("--zones", type=Path)
    cli.add_argument("--logs", type=Path)
    cli.add_argument("--output", required=True, type=Path)
    cli.add_argument("--setting", action="append", default=[])
    cli.add_argument("--live-nearby", action="store_true")
    cli.add_argument("--csrf-per-write", action="store_true", help="Fetch a fresh token for each write, as the web client does")
    cli.add_argument("--recovery", action="store_true")
    args = cli.parse_args()
    if min(args.sustained, args.burst, args.memory, args.cpus) <= 0:
        cli.error("workload and container limits must be positive")
    os.umask(0o077)
    return 0 if benchmark(args) else 1


if __name__ == "__main__":
    raise SystemExit(main())
