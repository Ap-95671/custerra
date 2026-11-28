# Custerra application screenshots

## Cycle 6 candidate

Captured on 29 November 2026 (Asia/Kolkata) from a local Cycle 6 web application and V32 API using a disposable database, public locations and a synthetic tenant. Live sources reflect their reported state at capture time. Historical views show pinned source products. The mobile capture uses the Expo web preview of the application at 390 CSS pixels.

| View | What it shows |
| --- | --- |
| [Landing page](cycle-6/landing.jpg) | Primary entry points and the product introduction. |
| [Hazard explorer](cycle-6/explorer.jpg) | 2D exploration at public San Francisco coordinates with source coverage and location evidence. |
| [3D Earth](cycle-6/earth.jpg) | Interactive MapLibre globe and its layer controls. |
| [Route planning](cycle-6/routes.jpg) | The public Berlin–Potsdam route returned by OSRM and the accompanying route assessment. |
| [Satellite comparison](cycle-6/satellite.jpg) | Terra MODIS browse imagery at two dates around public Texas coordinates. Gaps show tiles that were unavailable during capture. |
| [Historical flood intelligence](cycle-6/floods.jpg) | A comparison of the two mapped Aniene River acquisitions from Copernicus EMS. |
| [Cyclone intelligence](cycle-6/cyclones.jpg) | Archived NOAA advisory 007 for Hurricane Beryl with official forecast uncertainty geometry. |
| [Population exposure](cycle-6/population.jpg) | WorldPop population modeled inside a synthetic footprint near public Delhi coordinates. |
| [Emergency mode](cycle-6/emergency.jpg) | Official emergency contacts and local guidance. |
| [Enterprise workspace](cycle-6/enterprise.jpg) | An asset inventory in a synthetic organization using a public Delhi reference point. |
| [Developer portal](cycle-6/developer.jpg) | API scopes and credential management controls with no issued key displayed. |
| [Mobile preview](cycle-6/mobile.jpg) | The Expo application's bundled emergency contacts in its web preview. |

Basemap and route data are attributed to [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and the [FOSSGIS routing service](https://routing.openstreetmap.de/about.html). Source products in the captures are attributed to [USGS](https://earthquake.usgs.gov/fdsnws/event/1/), [NASA GIBS](https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api), [Copernicus EMS](https://mapping.emergency.copernicus.eu/activations/EMSR855/), [NOAA NHC](https://www.nhc.noaa.gov/archive/2024/BERYL.shtml) and [WorldPop](https://www.worldpop.org/).

## V3 release candidate

These screenshots show the running local V3 application at public test locations. The saved journey uses a disposable test account. The hosted staging preview runs V2.

| View | Capture date | What it shows |
| --- | --- | --- |
| [Hazard explorer](v3-explorer.jpg) | 4 November 2026 | USGS earthquake observations near San Francisco, with a selected record, source details, and UNKNOWN overall risk. |
| [Route planning](v3-route.jpg) | 4 November 2026 | The Berlin–Potsdam route returned by OSRM, with source-area controls and UNKNOWN route exposure. |
| [Journey monitoring](v3-monitor.jpg) | 18 November 2026 | A saved Berlin–Potsdam route and a manual evidence check that returned incomplete coverage. |
| [Historical earthquake catalog](v3-history.jpg) | 18 November 2026 | A bounded USGS catalog query around San Francisco and charts of the returned records. |
| [Regional closure reports](v3-road-closures.png) | 19 November 2026 | Three Caltrans District 4 closure reports near a public route in Pinole. Open the source for current road conditions. |

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Earthquake observations: [U.S. Geological Survey](https://earthquake.usgs.gov/fdsnws/event/1/). Route geometry: OSRM / OpenStreetMap contributors via the [FOSSGIS routing service](https://routing.openstreetmap.de/about.html). Road and lane reports: [Caltrans QuickMap](https://quickmap.dot.ca.gov/).

## Archived V2 staging captures

Captured on 1 November 2026 from staging revision `9d044676b7abda01b68024ba9b12aadc9e323596`.

- [Location explorer](location-explorer.jpg)
- [Driving route](driving-route.jpg)
- [Read-only journey copy](offline-copy.jpg)
