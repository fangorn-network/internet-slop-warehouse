# Hoover Dam

A full-scale walk around Hoover Dam, built from real GIS data. Not published to the warehouse yet.

    cd projects/hoover-dam && python3 -m http.server 8123      # then open http://localhost:8123
    node check.mjs <out dir>                                   # headless walking checks and screenshots

`game.js` is the game, `prepare.py` bakes `data/`, `check.mjs` tests it.

## Where everything comes from

| What | Source |
|---|---|
| Generators | Fangorn `eia-generators` (`0x1b61…b288`), records `plant-154` and `plant-8902`: read live from the `us-federal-data` view's `search`, with a baked copy in `data/plants.json` |
| Weather | Faceabot Weather MCP, found in Fangorn's `mcp-servers-mirror`, called directly and live |
| Walking | warehouse logic `heightfield-controller`, by CID |
| Ground | USGS 3DEP, public domain: 1 m within 1 km, 4 m within 3 km, 24 m within 12 km |
| Building, tower and bridge heights | USGS lidar `AZ_LowerColoradoRiver_B1_2018`, public domain |
| Imagery | USDA NAIP and USGS imagery, public domain; the Nevada half is color-matched to Arizona's and shadows are lifted |
| Roads, buildings, power lines | © OpenStreetMap contributors, ODbL 1.0 |
| Textures | Poly Haven, CC0, loaded from their server |

## What is approximate

- EIA gives one point for the whole plant, so each unit's place along its powerhouse is illustrative.
- The lake (329.55 m, 1,081 ft) and river are at the level the elevation model recorded, not today's.
- Bridge: deck and arch follow the lidar; column spacing and sections are estimates. Pylon shapes and heights are generic.
- The sun is fixed in the southeast, to agree with the shadows in the photo. Weather sets cloud, rain, fog and wind.

## Rebuilding data/

`prepare.py <raw> data` expects in `<raw>`: `d_{core,mid,far}.tif` (3DEP exportImage, EPSG:26911, centered on 703713, 3987920), `n_{core,mid}.jpg` (NAIPPlus exportImage, same extents), `az_{core,mid}.png` (the same with NAIP raster 14881 locked, to mark the Arizona side), `i_far.jpg` (USGSImageryOnly), `h.osm` (OSM API map call, -114.752,36.004,-114.724,36.026) and `ept/*.laz` (lidar tiles from usgs-lidar-public).
