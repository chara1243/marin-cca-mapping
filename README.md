# Marin Climate Adaptation Atlas
GEE-based hazard screening for Marin Rural Municipality, Sindhuli, Nepal.

**Author:** Charan Bhattarai

## Contents
| Path | Description |
|---|---|
| gee/01_cca_maps.js | Baseline, climate, hazard and priority maps |
| gee/02_risk_export.js | 5-class raster and shapefile export |
| maps/ | Final map layouts |
| index.html | Project web page |

## How to run
1. Open the Google Earth Engine Code Editor.
2. Paste `01_cca_maps.js`, then `02_risk_export.js` below it.
3. Replace the asset paths with boundaries you have access to.
4. Run, then start the exports from the Tasks tab.

## Data
SRTM, ESA WorldCover 2021, Copernicus Sentinel-2, CHIRPS, ERA5-Land,
MERIT Hydro and WorldPop 2020. Each keeps its own licence and citation terms.

## Limitations
Hazard weights are assumptions and have not been field validated.
Climate data are coarse for ward-level comparison.

## Licence
Code: MIT. Maps: CC BY-NC 4.0.
