#!/usr/bin/env python3
"""Measure app-cold NWS areas and four local routes on a disposable split preview."""
import argparse
from collections import Counter
from datetime import UTC, datetime
import json
import math
from pathlib import Path
import runpy
import time
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import urlopen


REGIONS = "ME VT NH MA CT RI NY NJ PA OH MI IN IL WI MN IA MO WA OR MD".split()
SPLIT_TRAFFIC = runpy.run_path(str(Path(__file__).with_name("benchmark-split-services.py")))["SplitTraffic"]


def measure_nws(origin, output):
    with output.open("w") as stream:
        for index, region in enumerate(REGIONS):
            started = time.monotonic()
            status, bulletin = 0, {}
            try:
                with urlopen(f"{origin}/api/v1/intelligence/warnings/nws/{region}", timeout=12) as response:
                    status = response.status
                    decoded = json.load(response)
                    if isinstance(decoded, dict):
                        bulletin = decoded
            except HTTPError as failure:
                status = failure.code
            except (OSError, ValueError):
                pass
            stream.write(json.dumps({
                "region": region, "ms": round((time.monotonic() - started) * 1000, 2), "status": status,
                "coverage": bulletin.get("coverage"), "retrievedAt": bulletin.get("retrievedAt"),
                "measuredAt": datetime.now(UTC).isoformat(),
            }) + "\n")
            stream.flush()
            if index + 1 < len(REGIONS):
                time.sleep(2.5)


def local_routes(origin):
    client = SPLIT_TRAFFIC(origin, csrf_per_write=True, extended=True)
    summary = []
    for index in (4, 5, 6, 8):
        client.hit(index)
        results = [client.hit(index) for _ in range(30)]
        elapsed = sorted(duration for _, _, duration, _ in results)
        path, _, _, method = results[0]
        summary.append({"path": path, "method": method, "samples": len(results),
                        "statuses": dict(Counter(status for _, status, _, _ in results)),
                        "p95Ms": elapsed[math.ceil(len(elapsed) * .95) - 1], "maxMs": elapsed[-1]})
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origin", required=True)
    parser.add_argument("--cold-nws", type=Path, required=True)
    parser.add_argument("--local-routes", type=Path, required=True)
    args = parser.parse_args()
    origin = urlsplit(args.origin)
    if (origin.scheme != "http" or origin.hostname != "127.0.0.1" or not origin.port or origin.username
            or origin.password or origin.path or origin.query or origin.fragment):
        parser.error("use an isolated loopback preview with an explicit port")
    measure_nws(args.origin, args.cold_nws)
    args.local_routes.write_text(json.dumps(local_routes(args.origin), indent=2) + "\n")
