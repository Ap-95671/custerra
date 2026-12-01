#!/usr/bin/env python3
"""Reproduce a bounded WorldPop grid from a registered publisher GeoTIFF."""
import argparse
import gzip
import hashlib
import io
from pathlib import Path
import struct

import numpy as np
import rasterio
from rasterio.windows import Window

SOURCE_DIGESTS = {
    "npl": "dd216a54aee0637675ef1965b93099a0e75b9921bcff9be698c32932fe0e80dd",
    "ind": "d8d7cc885f5e7e0e71bf1f909a13a1f398129af19c6b9ea631e7b9679dc7e55c",
    "btn": "d026b05770deee2c30864157704d1775a20e839502be6c5271ba9f215fc4ddf5",
}
MAGIC = 0x43504731


def encode(source, output, region="npl"):
    if source.stat().st_size > 25_000_000 or hashlib.sha256(source.read_bytes()).hexdigest() != SOURCE_DIGESTS[region]:
        raise ValueError("Input does not match the registered WorldPop 2020 source for this country.")
    with rasterio.open(source) as dataset:
        transform = dataset.transform
        if (dataset.count != 1 or dataset.crs.to_epsg() != 4326 or transform.b != 0 or transform.d != 0
                or transform.a <= 0 or transform.e >= 0 or dataset.width * dataset.height > 50_000_000):
            raise ValueError("Expected a bounded north-up WGS84 population-count raster.")
        block = 1 if region == "ind" else 10
        width = (dataset.width + block - 1) // block
        height = (dataset.height + block - 1) // block
        combined = np.empty((height, width), dtype=">f4")
        for row in range(height):
            samples = dataset.read(1, window=Window(0, row * block, width * block, block), boundless=True, masked=True)
            valid = samples.compressed()
            if np.any(~np.isfinite(valid)) or np.any(valid < 0):
                raise ValueError("Expected finite nonnegative population estimates.")
            samples = samples.reshape(block, width, block)
            estimates = samples.sum(axis=(0, 2), dtype="float64")
            combined[row] = estimates.filled(-1)
        header = struct.pack(">iiidddd", MAGIC, width, height,
                             transform.c, transform.f, transform.a * block, -transform.e * block)
        uncompressed = header + combined.tobytes(order="C")
    payload = io.BytesIO()
    with gzip.GzipFile(fileobj=payload, mode="wb", filename="", mtime=0, compresslevel=9) as archive:
        archive.write(uncompressed)
    with output.open("xb") as stream:
        stream.write(payload.getvalue())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--region", choices=SOURCE_DIGESTS, default="npl")
    arguments = parser.parse_args()
    encode(arguments.source, arguments.output, arguments.region)
