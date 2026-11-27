#!/usr/bin/env python3
"""Capture NOAA/NHC advisory links and reported storm centres with source provenance."""
import argparse
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import tempfile
from urllib.error import URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener


FEED = "https://www.nhc.noaa.gov/CurrentStorms.json"
DOCS = "https://www.nhc.noaa.gov/productexamples/NHC_Tropical_Cyclone_Status_JSON_File_Reference.pdf"
HOSTS = {"nhc.noaa.gov", "www.nhc.noaa.gov", "hurricanes.gov", "www.hurricanes.gov"}
BASINS = {"al": "ATLANTIC", "ep": "EASTERN_PACIFIC", "cp": "CENTRAL_PACIFIC"}
PRODUCTS = {"publicAdvisory": "PUBLIC_ADVISORY", "forecastAdvisory": "FORECAST_ADVISORY",
            "forecastDiscussion": "FORECAST_DISCUSSION"}
MAX_BYTES = 262_144


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *_):
        return None


def utc(value):
    if not isinstance(value, str) or not value.endswith("Z"):
        raise ValueError("Missing or invalid source UTC timestamp")
    return datetime.fromisoformat(value)


def advisory_link(value):
    if not isinstance(value, str):
        raise ValueError("Missing source URL")
    parts = urlsplit(value)
    if (parts.scheme != "https" or parts.netloc not in HOSTS or not parts.path.startswith(("/archive/", "/text/"))
            or parts.query or parts.fragment):
        raise ValueError("Unexpected NHC advisory link")
    return value


def snapshot(raw, retrieved, archived=False):
    if len(raw) > MAX_BYTES:
        raise ValueError("NHC response exceeds the source bound")
    data = json.loads(raw)
    if not isinstance(data, dict) or not isinstance(data.get("activeStorms"), list) or len(data["activeStorms"]) > 20:
        raise ValueError("Unexpected NHC storm catalogue")
    storms = []
    for record in data["activeStorms"]:
        identity = record["id"].lower()
        if not re.fullmatch(r"(?:al|ep|cp)\d{2}\d{4}", identity) or any(item["stormId"] == identity for item in storms):
            raise ValueError("Missing or duplicate NHC storm identity")
        last_update = utc(record["lastUpdate"])
        latitude, longitude = record.get("latitude_numeric"), record.get("longitude_numeric")
        center = None
        if (type(latitude) in (int, float) and type(longitude) in (int, float)
                and -90 <= latitude <= 90 and -180 <= longitude <= 180):
            center = {"type": "Point", "coordinates": [longitude, latitude], "meaning": "REPORTED_STORM_CENTER"}
        products = []
        for field, product in PRODUCTS.items():
            if (entry := record.get(field)) is None:
                continue
            issue = utc(entry["issuance"])
            revision = entry["advNum"]
            if not re.fullmatch(r"\d{3}[A-Za-z]?", revision):
                raise ValueError("Unexpected NHC advisory revision")
            if not archived and issue > retrieved + timedelta(minutes=10):
                raise ValueError("NHC advisory issuance appears in the future")
            products.append({"sourceId": f"NHC:{identity}:{product}", "revision": revision,
                "revisionId": f"NHC:{identity}:{product}:{revision}:{entry['issuance']}", "kind": product,
                "issuedAt": entry["issuance"], "url": advisory_link(entry["url"]),
                "freshness": "ARCHIVED" if archived else "STALE" if retrieved - issue > timedelta(hours=12) else "RECENT"})
        storms.append({"stormId": identity, "basin": BASINS[identity[:2]], "sourceClassification": record.get("classification"),
            "name": record.get("name"), "updatedAt": last_update.isoformat(), "reportedCenter": center, "products": products})
    return {"schemaVersion": 1, "source": "NOAA/National Hurricane Center", "feedUrl": FEED,
        "schemaReference": DOCS, "retrievedAt": retrieved.isoformat(), "sha256": sha256(raw).hexdigest(),
        "mode": "ARCHIVED_INPUT" if archived else "LIVE",
        "coverage": "SOURCE_SNAPSHOT" if storms else "NO_ACTIVE_STORMS_LISTED", "storms": storms,
        "limitations": ["Advisory and source-centre inventory only.", "Storm centres describe position. Impact areas require a different source product.",
            "Local freshness is evaluated against a twelve-hour threshold. Follow the current source bulletin for official validity."]}


def fetch():
    target = Request(FEED, headers={"Accept": "application/json", "User-Agent": "Custerra source verification"})
    with build_opener(NoRedirect).open(target, timeout=12) as found:
        return found.read(MAX_BYTES+1)


def write(output, data):
    with tempfile.NamedTemporaryFile(mode="w", dir=output.parent, prefix="nhc-", delete=False) as temporary:
        target = Path(temporary.name)
        try:
            json.dump(data, temporary, indent=2, allow_nan=False)
            temporary.write("\n")
            temporary.close()
            os.replace(target, output)
        finally:
            target.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--archive-input", type=Path)
    parser.add_argument("--archive-retrieved-at", type=utc)
    args = parser.parse_args()
    if bool(args.archive_input) != bool(args.archive_retrieved_at):
        parser.error("An archived source file requires its retrieval time")
    try:
        if args.archive_input:
            with args.archive_input.open("rb") as saved:
                raw = saved.read(MAX_BYTES+1)
        else:
            raw = fetch()
        result = snapshot(raw,args.archive_retrieved_at or datetime.now(timezone.utc),bool(args.archive_input))
    except (URLError, TimeoutError, OSError, ValueError, KeyError, AttributeError, TypeError) as failure:
        parser.exit(1,f"NHC snapshot unavailable ({type(failure).__name__})\n")
    write(args.output,result)
    print(f"NOAA/NHC snapshot captured. Source listed {len(result['storms'])} storm records.")


if __name__ == "__main__":
    main()
