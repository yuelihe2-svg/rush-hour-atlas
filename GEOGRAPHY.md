# Offline map sources

The explorer draws these simplified layers from `geography.js`. All coordinates are longitude, latitude. The contextual layers have no effect on station coordinates, totals, distances or research cohorts.

- **Land and streets** come from the [U.S. Census Bureau 2024 TIGER/Line shapefiles](https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.2024.html), a public-domain federal data source. The build subtracts [area water](https://www2.census.gov/geo/tiger/TIGER2024/AREAWATER/) across 11 counties in New York and New Jersey from the regional extent. It retains exterior rings of larger land polygons. It samples [road centerlines](https://www2.census.gov/geo/tiger/TIGER2024/ROADS/) in Manhattan, Hudson County, Brooklyn, Queens and the Bronx, with more local streets in Manhattan. Major roads include selected avenues and crosstown streets for orientation.
- **Manhattan park properties** come from the NYC Department of Parks and Recreation through [NYC Open Data, Parks Properties](https://data.cityofnewyork.us/Recreation/Parks-Properties/enfh-gkve), under the [NYC Open Data terms](https://opendata.cityofnewyork.us/overview/#termsofuse). The snapshot includes 68 active records of at least two acres in Manhattan. This monthly dataset can change. The retained boundaries show land managed by Parks, which can include built structures.
- **Interpretation**. The source trip archive includes endpoints on the New Jersey side of the Hudson. The original NYC borough outlines left these points over the water background. The redesigned basemap includes both banks. It omits some small islands, inland water, narrow inlets, streets and parks. This simplified regional map is for context only.

## Optional rebuild

Opening the website requires no installation or network. To regenerate the geography asset, use Python 3.12 or 3.13 in a virtual environment and run these commands from the project root.

```sh
python -m pip install pyshp==2.3.1 shapely==2.1.2
python build_geography.py ../atlas-map-cache
```

The script downloads the source files once into the chosen cache, rebuilds `geography.js`, and checks monthly station coordinates against both original and updated land polygons. A new cache may retrieve a more recent Parks release. The original Parks query response had SHA-256 `ab8aab46394e49140ab47bd44e13894351dd095ded473495e2b51ec27c055e7f`.

The point-in-polygon check for September found 58 of 2,268 station locations outside the original outlines and zero outside the new ones. No station fell outside the new land polygons in any of the 12 monthly files. Coverage checks use station centers. Symbols near shorelines can extend across the water at small scales.
