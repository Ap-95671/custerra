# Source validation workflows

These reproducible local commands export research evidence independently of web monitoring. They preserve the earlier Nepal and Bhutan cell-center API results.

## WorldPop potential exposure

The checksum-pinned catalog lists native resolution, release, license and coverage bounds for Nepal, Bhutan and India. Installation verifies the original GeoTIFF before use. The India release is WP00840, R2025A v1 alpha, at 30 arc seconds. The other two use the Global1 2020 constrained release at three arc seconds. India must stay separate from the older model when interpreting regional comparisons. WorldPop data are reported with license and attribution. [India product](https://hub.worldpop.org/geodata/summary?id=77674) · [Nepal product](https://hub.worldpop.org/geodata/summary?id=50027) · [Bhutan product](https://hub.worldpop.org/geodata/summary?id=49940)

```sh
python3 -m venv /tmp/custerra-geospatial
/tmp/custerra-geospatial/bin/pip install rasterio==1.5.0 shapely==2.1.2 pyproj==3.7.2
/tmp/custerra-geospatial/bin/python scripts/fractional-population-exposure.py list
/tmp/custerra-geospatial/bin/python scripts/fractional-population-exposure.py install --region IND --directory /tmp/custerra-raster
/tmp/custerra-geospatial/bin/python scripts/fractional-population-exposure.py estimate --directory /tmp/custerra-raster --geometry footprint.geojson --check-reference > exposure.json
```

Each query validates a local WGS84 polygon, filters the geographic index and computes each intersecting installed dataset separately in an equal-area projection. Each contributing native cell supplies its modeled population multiplied by the fraction of its area inside the footprint. Population is assumed uniform inside that cell. Masked and outside-raster land areas are reported separately. The estimated population is null where all intersecting cells are unobserved. Outputs remain potential-exposure estimates. The independent Rasterio check rasterizes each native cell to 32×32 subcells before summing the source counts. [WorldPop methods](https://www.worldpop.org/methods/populations/) · [Rasterio geometry masking](https://rasterio.readthedocs.io/en/latest/api/rasterio.features.html)

| Synthetic footprint | Dataset | Equal-area estimate | Rasterio check | Footprint area with valid cells |
| --- | --- | ---: | ---: | ---: |
| Delhi | India | 843,666.76 | 842,026.57 | 100.00% |
| Indo–Nepal border | India | 142,013.79 | 142,020.57 | 27.07% |
| Indo–Nepal border | Nepal | 219,032.66 | 219,031.08 | 19.83% |
| Thimphu | Bhutan | 11,154.51 | 11,149.88 | 15.20% |
| Thimphu | India | unavailable | unavailable | 0% |

The largest difference was 0.20% on the Delhi footprint. This checks numerical agreement for the selected geometries. It leaves WorldPop's underlying accuracy and cross-border harmonization unevaluated. GHSL GHS-POP is a candidate independent comparator, and OSM/ODbL vector inventories require separate attribution, coverage and source-specific validation. [JRC GHSL distribution](https://ghsl.jrc.ec.europa.eu/documents/GHSL_data_access.pdf) · [OpenStreetMap data license](https://www.openstreetmap.org/copyright)

## Copernicus EMS flood vectors and historical routes

Copernicus Emergency Management Service (© 2026 European Union), [EMSR855] Aniene River (AOI01): Delineation Map. The case contains two public Sentinel-1 analyses on 7 January 2026. The first scene was acquired at 05:11 UTC and has 93 features. The 17:06 UTC monitoring scene has 37. Product versions, delivery times, original links, credit and SHA-256 values are recorded in the case manifest. Use the linked published vector products. Source imagery is a distinct acquisition workflow. [Activation](https://mapping.emergency.copernicus.eu/activations/EMSR855/) · [Catalog API](https://mapping.emergency.copernicus.eu/about/how-to-harvest-cems-mapping-data/emergency-response-data/) · [Reuse terms](https://mapping.emergency.copernicus.eu/terms-and-conditions/) · [Attribution guidelines](https://mapping.emergency.copernicus.eu/about/citation-guidelines/)

Download the two `release` URLs in [the case manifest](../research/exposure/cems-emsr855.json) under their listed filenames. Run `python3 scripts/validate-flood-route-overlap.py --source-directory /tmp/custerra-cems --route historical-waypoints.json` in the geospatial environment. The route file is an array of `{longitude, latitude, at}` points with offset-aware times. The tool checks digests, source classifications, AOI and scene timing before intersecting each timed segment. A missing source is reported explicitly.

A synthetic transect near the Aniene River intersected 417.30 m of mapped flood at the morning scene time. A nearby line came within 18.86 m without intersecting, and a second line in the nominal area missed by 1,434.52 m. The afternoon scene returned a time mismatch for the morning route. The matching mapped footprint across the two outputs was 0.511 km², with 1.309 km² unique to the earlier result and 0.063 km² unique to the later result. Ground validation and per-pixel quality masks are still required to interpret physical change. These figures represent mapped evidence; the operational route planner has no CEMS layer enabled.

## National Hurricane Center

`python3 scripts/snapshot-nhc-advisories.py --output nhc-snapshot.json` captures official storm and advisory references and the reported storm center from NOAA's JSON publication. The collector records issuance, revision, source digest and acquisition time. Archived input and stale advisory links have distinct labels. Centers describe reported positions. Forecast cones and wind extents have separate source definitions. On 27 November 2026 a live retrieval succeeded with zero listed storms; an active-storm case uses NOAA's documented historical example in tests. [Current storm catalogue](https://www.nhc.noaa.gov/CurrentStorms.json) · [JSON schema guide](https://www.nhc.noaa.gov/productexamples/NHC_Tropical_Cyclone_Status_JSON_File_Reference.pdf) · [NHC GIS products](https://www.nhc.noaa.gov/gis/) · [NOAA terms](https://www.weather.gov/disclaimer)
