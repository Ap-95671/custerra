# Historical wind-swath exposure for Hurricane Beryl

29 November 2026 · Offline research

The NOAA National Hurricane Center final best-track GIS archive for AL022024 supplies the 34, 50 and 64 knot wind-swath polygons used here. Its source window is 28 June 2024 at 12:00 UTC through 11 July 2024 at 12:00 UTC. The experiment clips the swath to a southeastern Texas study area and compares the result with the pinned OurAirports inventory and two synthetic transects. The archive stores distinct wind-speed bands. The analysis checks their interiors are disjoint in the study area and unions all applicable bands for each minimum threshold. [NOAA archive and product](https://www.nhc.noaa.gov/gis/best_track/) · [Beryl report](https://www.nhc.noaa.gov/data/tcr/AL022024_Beryl.pdf) · [OurAirports data](https://ourairports.com/data/)

| Minimum wind threshold | Cumulative area in study bounds | Airport inventory points | Houston-area transect overlap | Western reference overlap |
| --- | ---: | ---: | ---: | ---: |
| 34 kt | 84,383.206 km² | 246 | 168.949 km | 0 km |
| 50 kt | 37,184.554 km² | 150 | 156.105 km | 0 km |
| 64 kt | 13,222.972 km² | 46 | 60.708 km | 0 km |

PostGIS 3.7 found the same airport IDs at all three thresholds. The alternate equal-area calculation using the source radius of 6,371,200 m agreed within 0.001%. Independent PostGIS transect lengths agreed within 5 m. The spatial checks ran on emulated AMD64. Airports include site types covered by the pinned inventory. There are 327 such points in the study area and no overlapping installed population grid.

The swath describes potential wind exposure over the cumulative source window. It does not provide a wind observation or time of arrival at a specific road, airport or other asset. The transects are geometric references. They do not establish closures or service availability. Source and inventory angular coordinates are overlaid directly because the source sphere has no supplied datum shift to WGS84. Area and length are computed using the source sphere, with geographic edges densified before measurement.

Download the NOAA archive using the URL and SHA-256 in the [versioned results](beryl-wind-v1.json). From the repository root, use Python 3.11+, PyShp 2.3.1, PyProj 3.7.2 and Shapely 2.1.2. The script verifies both source archives and can write a separate GeoJSON for viewing.

```sh
python3 scripts/validate-beryl-wind-exposure.py /path/to/al022024_best_track.zip \
  --geometry-output /path/to/beryl-wind-swaths.geojson
```
