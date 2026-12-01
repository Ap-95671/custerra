#!/usr/bin/env python3
"""Reproduce a bounded Beryl wind-swath exposure screening from NOAA GIS."""
import argparse
import gzip
import hashlib
from io import BytesIO
from itertools import combinations
import json
from pathlib import Path
from zipfile import ZipFile

from pyproj import CRS, Geod
import shapefile
from shapely import box, orient_polygons
from shapely.geometry import LineString, Point, mapping, shape
from shapely.ops import unary_union


ROOT = Path(__file__).resolve().parents[1]
SOURCE_URL = "https://www.nhc.noaa.gov/gis/best_track/al022024_best_track.zip"
SOURCE_SHA256 = "01c66b4f2a7975578e0adb1887fe97637ed0fe48325d37f153469d2e5cce05d3"
AIRPORTS = ROOT / "backend/src/main/resources/infrastructure/ourairports-2026-11-28.jsonl.gz"
AIRPORT_SHA256 = "cc60077e9a87c002a810b7495b8fa02fae2b73ab10c1702e8ad893f8a2817397"
LAYER = "AL022024_windswath"
BOUNDS = (-97.5, 28.5, -93.8, 31.4)
START, END = "2024062812", "2024071112"
TRANSECTS = {
    "Houston-area comparison": [(-96.4, 29.75), (-94.65, 29.75)],
    "Western outside reference": [(-97.45, 29.75), (-97.28, 29.75)],
}


def verify(path, digest):
    with path.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != digest:
            raise ValueError(f"Unexpected source digest for {path.name}")


def winds(archive):
    verify(archive, SOURCE_SHA256)
    groups = {34: [], 50: [], 64: []}
    with ZipFile(archive) as package:
        crs = CRS.from_wkt(package.read(LAYER + ".prj").decode())
        sphere = crs.ellipsoid
        if (not crs.is_geographic or sphere.semi_major_metre != 6371200
                or sphere.semi_major_metre != sphere.semi_minor_metre):
            raise ValueError("Unexpected NOAA source coordinate reference system")
        streams = {name: BytesIO(package.read(LAYER + "." + name)) for name in ("shp", "shx", "dbf")}
        with shapefile.Reader(**streams) as reader:
            for row in reader.iterShapeRecords():
                attrs = row.record.as_dict()
                if (attrs["STORMID"], attrs["ADVNUM"], attrs["STARTDTG"], attrs["ENDDTG"]) != (
                        "AL022024", "000", START, END) or attrs["RADII"] not in groups:
                    raise ValueError("Unexpected Beryl swath attributes")
                polygon = shape(row.shape.__geo_interface__)
                if polygon.geom_type not in ("Polygon", "MultiPolygon") or polygon.is_empty or not polygon.is_valid:
                    raise ValueError("Invalid polygon in pinned Beryl swath")
                groups[attrs["RADII"]].append(polygon)
    study_area = box(*BOUNDS)
    bands = {speed: unary_union(polygons).intersection(study_area) for speed, polygons in groups.items()}
    if any(first.intersection(second).area > 1e-8 for first, second in combinations(bands.values(), 2)):
        raise ValueError("Expected distinct published wind-speed bands in the Beryl fixture")
    swaths = {threshold: unary_union([band for speed, band in bands.items() if speed >= threshold])
              for threshold in bands}
    if any(swath.is_empty or swath.geom_type not in ("Polygon", "MultiPolygon") for swath in swaths.values()):
        raise ValueError("Expected three polygon thresholds within the validation area")
    return swaths, Geod(a=sphere.semi_major_metre, b=sphere.semi_minor_metre)


def analyse(archive):
    swaths, geod = winds(archive)
    verify(AIRPORTS, AIRPORT_SHA256)
    study_area = box(*BOUNDS)
    airports = {}
    with gzip.open(AIRPORTS, "rt") as stream:
        for line in stream:
            row = json.loads(line)
            point = Point(row["longitude"], row["latitude"])
            if row["country"] == "US" and study_area.covers(point):
                airports[row["id"]] = point

    catalog = json.loads((ROOT / "research/exposure/worldpop-releases.json").read_text())
    population_datasets = [item["region"] for item in catalog["datasets"]
                           if any(swath.intersects(box(*item["bounds"])) for swath in swaths.values())]
    results, features = [], []
    for speed, swath in swaths.items():
        area, _ = geod.geometry_area_perimeter(orient_polygons(swath.segmentize(.002)))
        matching_airports = sorted(key for key, point in airports.items() if swath.covers(point))
        route_intersections = {}
        for name, transect in TRANSECTS.items():
            segment = LineString(transect).segmentize(.002)
            overlap = swath.intersection(segment)
            route_intersections[name] = round(geod.geometry_length(overlap) / 1000, 3) if overlap.length else 0
        results.append({"windKnots": speed, "areaKm2": round(area / 1e6, 3),
                        "matchedAirportCount": len(matching_airports), "matchedAirportIds": matching_airports,
                        "transectIntersectionKm": route_intersections})
        features.append({"type": "Feature", "geometry": mapping(swath), "properties": {
            "windKnots": speed, "stormId": "AL022024", "sourceStartUtc": "2024-06-28T12:00:00Z",
            "sourceEndUtc": "2024-07-11T12:00:00Z", "sourceUrl": SOURCE_URL,
            "classification": "HISTORICAL_CUMULATIVE_WIND_SWATH"}})
    return {
        "classification": "HISTORICAL_CUMULATIVE_WIND_SWATH",
        "attribution": "NOAA National Hurricane Center, AL022024 final best-track GIS archive",
        "sourceUrl": SOURCE_URL,
        "sourceSha256": SOURCE_SHA256,
        "sourceStartUtc": "2024-06-28T12:00:00Z",
        "sourceEndUtc": "2024-07-11T12:00:00Z",
        "sourceEarthRadiusMetres": 6371200,
        "studyBounds": list(BOUNDS),
        "airportInventorySha256": AIRPORT_SHA256,
        "sitesInStudyArea": len(airports),
        "overlappingPopulationDatasets": population_datasets,
        "syntheticTransects": TRANSECTS,
        "thresholds": results,
        "limitations": [
            "Published cumulative wind radii give potential wind exposure over the whole storm period.",
            "Point and transect overlap cannot establish arrival time, measured wind speed, service status or safety.",
            "Airport point and synthetic transect coordinates are compared directly in the published degree coordinates. "
            "The source sphere has no published datum shift to WGS84.",
            "This archive stores distinct wind-speed bands. A minimum threshold unions its band and every stronger band.",
            "Each threshold is evaluated separately. Counts can include the same site in more than one threshold.",
        ],
    }, {"type": "FeatureCollection", "features": features}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--geometry-output", type=Path)
    options = parser.parse_args()
    summary, geometry = analyse(options.archive)
    if options.geometry_output:
        options.geometry_output.write_text(json.dumps(geometry, allow_nan=False) + "\n")
    print(json.dumps(summary, indent=2, allow_nan=False))
