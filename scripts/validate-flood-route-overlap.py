#!/usr/bin/env python3
"""Reproduce historical route intersections with two published CEMS delineations."""
import argparse
from datetime import datetime, timedelta
import hashlib
import json
import math
from pathlib import Path

from pyproj import Transformer
from shapely import from_wkt
from shapely.geometry import LineString, shape
from shapely.ops import transform, unary_union


CASE = Path(__file__).resolve().parents[1] / "research/exposure/cems-emsr855.json"


def instant(value):
    parsed = datetime.fromisoformat(value)
    if parsed.tzinfo is None:
        raise ValueError("Waypoint and acquisition times need an explicit offset")
    return parsed


def geometry(raw, digest):
    if len(raw)>4_000_000 or hashlib.sha256(raw).hexdigest()!=digest:
        raise ValueError("CEMS scene geometry checksum mismatch")
    data = json.loads(raw)
    crs = data.get("crs",{}).get("properties",{}).get("name")
    if data.get("type")!="FeatureCollection" or crs!="urn:ogc:def:crs:OGC:1.3:CRS84":
        raise ValueError("Unexpected CEMS geometry format")
    areas = []
    for feature in data["features"]:
        props = feature["properties"]
        if props["event_type"]!="5-Flood" or props["notation"]!="Flooded area":
            continue
        candidate = shape(feature["geometry"])
        if candidate.geom_type not in ("Polygon","MultiPolygon") or not candidate.is_valid or candidate.is_empty:
            raise ValueError("Invalid CEMS flood polygon")
        areas.append(candidate)
    if not areas:
        raise ValueError("No classified mapped flood polygons")
    return unary_union(areas),len(areas)


def classify(route, area, inundated, eligible, threshold):
    if not eligible:
        return {"status":"OUTSIDE_SCENE_WINDOW"}
    if not area.intersects(route):
        return {"status":"OUTSIDE_NOMINAL_AREA"}
    clipped = area.intersection(route)
    intersection = clipped.intersection(inundated)
    distance = clipped.distance(inundated)
    if intersection.length>.01:
        status = "MAPPED_INTERSECTION"
    elif not intersection.is_empty:
        status = "TOUCHES_MAPPED_BOUNDARY"
    elif distance<=threshold:
        status = "NEAR_MAPPED_FLOOD"
    else:
        status = "NO_MAPPED_INTERSECTION"
    return {"status":status,"mappedFloodLengthMetres":round(intersection.length,2),
        "closestMappedFloodMetres":round(distance,2),
        "nominalAreaFraction":round(clipped.length/route.length,6) if route.length else 0}


def analyse(directory, route, threshold, hours):
    case = json.loads(CASE.read_text())
    project = Transformer.from_crs(4326,case["projectedCrs"],always_xy=True).transform
    nominal = transform(project,from_wkt(case["nominalAreaWkt"]))
    if not isinstance(route,list) or not 2<=len(route)<=100 or not 0<=threshold<=1000 or not 0<hours<=3:
        raise ValueError("Expected a timed route and bounded distance and time windows")
    points = []
    for waypoint in route:
        x,y = waypoint["longitude"],waypoint["latitude"]
        if not math.isfinite(x) or not math.isfinite(y) or not (11<=x<=14 and 40<=y<=44):
            raise ValueError("Point is outside the Aniene validation region")
        points.append((project(x,y),instant(waypoint["at"])))
    if any(later[1]<=earlier[1] or later[0]==earlier[0] for earlier,later in zip(points,points[1:])):
        raise ValueError("Waypoints must advance in time and position")
    output, extents = [], []
    margin = timedelta(hours=hours)
    for scene in case["scenes"]:
        path = directory / scene["file"]
        if not path.is_file():
            output.append({"scene":scene,"status":"SOURCE_FILE_MISSING","segments":[]})
            continue
        with path.open("rb") as stream:
            raw = stream.read(4_000_001)
        shapes,count = geometry(raw,scene["sha256"])
        inundated = transform(project,shapes)
        acquired = instant(scene["acquiredAt"])
        segments = []
        for index,(a,b) in enumerate(zip(points,points[1:])):
            overlaps_scene = a[1]<=acquired+margin and b[1]>=acquired-margin
            segments.append({"index":index,**classify(LineString([a[0],b[0]]),nominal,inundated,overlaps_scene,threshold)})
        output.append({"scene":scene,"status":"AVAILABLE","mappedPolygons":count,
            "mappedFloodKm2":round(inundated.area/1e6,6),"segments":segments})
        extents.append(inundated)
    differences = None
    if len(extents)==2:
        earlier,later = extents
        differences = {"commonMappedKm2":round(earlier.intersection(later).area/1e6,6),
            "earlierOnlyMappedKm2":round(earlier.difference(later).area/1e6,6),
            "laterOnlyMappedKm2":round(later.difference(earlier).area/1e6,6)}
    return {"classification":"HISTORICAL_MAPPED_EVIDENCE","attribution":case["attribution"],"sourceUrl":case["sourceUrl"],
        "projectedCrs":case["projectedCrs"],"sceneWindowHours":hours,"nearDistanceMetres":threshold,"scenes":output,
        "mappedExtentDifferences":differences,
        "limitations":["The window compares waypoint times with the image acquisition. It does not establish continuous inundation.",
            "The nominal AOI is an analysis boundary. Scene-quality masks and independent ground validation are unavailable in this test.",
            "Extent changes reflect differences between published products. A route intersection does not establish closure, navigability or physical impact."]}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-directory",type=Path,required=True)
    parser.add_argument("--route",type=Path,required=True)
    parser.add_argument("--near-metres",type=float,default=100)
    parser.add_argument("--scene-window-hours",type=float,default=1)
    args = parser.parse_args()
    print(json.dumps(analyse(args.source_directory,json.loads(args.route.read_text()),args.near_metres,args.scene_window_hours),
                     indent=2,allow_nan=False))
