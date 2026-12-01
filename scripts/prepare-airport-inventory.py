#!/usr/bin/env python3
"""Normalize the checksum-pinned OurAirports snapshot to public airport points."""
import argparse
import csv
import gzip
from hashlib import file_digest
import json
import math
from pathlib import Path

VERSION = "1e084138da34cf3497ced75ab0077dab8bed531b"
SOURCE_SHA = "fe8548a0c8c63e868ab9575614d7ebc14c625119c1e4d2b065432ed930ce00fb"
SIZES = {"small_airport", "medium_airport", "large_airport"}


def prepare(source, destination):
    with source.open("rb") as original:
        if file_digest(original, "sha256").hexdigest() != SOURCE_SHA:
            raise ValueError("Unexpected OurAirports source checksum")
    with source.open(newline="", encoding="utf-8") as stream, destination.open("xb") as output:
        with gzip.GzipFile(fileobj=output, mode="wb", mtime=0, filename="") as compressed:
            rows = [row for row in csv.DictReader(stream) if row["type"] in SIZES]
            ids = set()
            for row in rows:
                x, y = float(row["longitude_deg"]), float(row["latitude_deg"])
                key = row["ident"]
                if (not key or key in ids or not math.isfinite(x) or not math.isfinite(y)
                        or not -180 <= x <= 180 or not -90 <= y <= 90):
                    raise ValueError("Unexpected airport identifier or coordinate")
                ids.add(key)
                item = {"id": key, "name": row["name"], "country": row["iso_country"],
                        "size": row["type"].split("_")[0], "latitude": y, "longitude": x}
                compressed.write((json.dumps(item, ensure_ascii=False, separators=(",", ":")) + "\n").encode())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    prepare(args.source, args.destination)
