"""Project OpenStreetMap and the USGS GeoTIFF into Greywater's bridge-local metre grid."""
import argparse
import json
import math
from pathlib import Path
import xml.etree.ElementTree as ET

import numpy as np
from PIL import Image


def make_layout(osm_path, elevation_path):
    osm = ET.parse(osm_path).getroot()
    nodes = {int(node.attrib["id"]): (float(node.attrib["lon"]), float(node.attrib["lat"]))
             for node in osm.findall("node")}
    ways = {int(way.attrib["id"]): way for way in osm.findall("way")}

    def raw(way):
        return [nodes[int(point.attrib["ref"])] for point in ways[way].findall("nd")]

    def tags(element):
        return {tag.attrib["k"]: tag.attrib["v"] for tag in element.findall("tag")}

    bridge = raw(116421383)
    lon, lat = bridge[0]
    mx, mn = 111319.49 * math.cos(math.radians(lat)), 111132
    ex = (bridge[-1][0] - lon) * mx
    en = (bridge[-1][1] - lat) * mn
    span = math.hypot(ex, en)
    ex, en = ex / span, en / span

    def project(point):
        e, n = (point[0] - lon) * mx, (point[1] - lat) * mn
        return [round(e * ex + n * en, 2), round(e * en - n * ex, 2)]

    def path(way):
        return [project(point) for point in raw(way)]

    x0, z0, step, columns, rows = -202, -184, 2, 355, 190
    x, z = np.meshgrid(x0 + step * np.arange(columns), z0 + step * np.arange(rows))
    tif = Image.open(elevation_path)
    elevations = np.asarray(tif).astype(float)
    sx, sy, _ = tif.tag_v2[33550]
    _, _, _, left, top, _ = tif.tag_v2[33922]
    u = np.clip((lon + (ex * x + en * z) / mx - left) / sx - .5, 0, elevations.shape[1] - 1.00001)
    v = np.clip((top - (lat + (en * x - ex * z) / mn)) / sy - .5, 0, elevations.shape[0] - 1.00001)
    i, j = u.astype(int), v.astype(int)
    du, dv = u - i, v - j
    h = (1 - dv) * ((1 - du) * elevations[j, i] + du * elevations[j, i + 1])
    h += dv * ((1 - du) * elevations[j + 1, i] + du * elevations[j + 1, i + 1])
    water = float(np.median(elevations[(elevations > 298) & (elevations < 299)]))
    heights = np.clip(np.rint((h - water) * 100), -400, 2000).astype(int)

    road_ids = [232724939, 1236773454, 41253402, 1236773453, 116421385, 359861646,
                38984736, 448225547, 535760483, 535760484, 303275431, 6583700, 205762840]
    sidewalk_ids = [324094775, 324094777, 324094780, 1215129613, 486491009, 651633889, 324094783]
    cross_ids = [324094781, 324094782, 486674021, 1494492248, 1494492251, 1494492254]
    buildings = []
    for ident, way in ways.items():
        if "building" not in tags(way):
            continue
        polygon = path(ident)[:-1]
        if len(polygon) >= 3 and all(-193 < x < 490 and -170 < z < 180 for x, z in polygon):
            buildings.append(polygon)
    return {
        "origin": [lon, lat], "basis": [ex, en], "bridgeSpan": round(span, 2), "waterMetres": round(water, 3),
        "elevation": {"x": x0, "z": z0, "step": step, "columns": columns, "rows": rows, "centimetres": heights.ravel().tolist()},
        "bridgeWalk": path(324094776),
        "approach": path(324094775),
        "connector": path(324094774),
        "shoreTrail": [p for p in path(498422986) if -102 < p[0] < 12 and -175 < p[1] < 190],
        "roads": [path(i) for i in road_ids],
        "sidewalks": [path(i) for i in sidewalk_ids],
        "crosswalks": [path(i) for i in cross_ids],
        "islands": [path(i) for i in (191258537, 307496107)],
        "buildings": buildings,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("osm", type=Path)
    parser.add_argument("elevation", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    args.output.write_text(json.dumps(make_layout(args.osm, args.elevation), separators=(",", ":")) + "\n")
