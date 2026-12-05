"""Register the supplied walking captures jointly with PyCOLMAP and FFmpeg."""
import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from itertools import combinations, product
from pathlib import Path
from contextlib import contextmanager
import json
import os
import shutil
import sqlite3
import subprocess
import tempfile
from zipfile import ZipFile

from PIL import Image, ImageOps
import pycolmap

# First second, last second, and output FPS. Use the exterior portion of the porch clip.
VIDEOS = {
    "153747": (0, 92, 0.33), "153928": (0, 32, 0.67), "154001": (0, 14, 2),
    "154049": (0, 11, 0.8), "154102": (0, 8, 0.8), "154402": (0, 55, 0.65),
    "154501": (0, 17, 1.35), "154546": (0, 10, 0.8), "154601": (0, 53, 0.6),
    "154655": (0, 30, 0.65), "154907": (0, 74, 0.55), "155027": (0, 58, 0.9),
    "155129": (0, 31, 1.8), "155202": (10, 33, 1.35), "155245": (0, 20, 1.8),
}
STILLS = ("153552", "154256", "154302", "154528")
OVERLAPS = (
    ("153552", "153747", "153928", "154001", "154049", "154102"),
    ("154402", "154501", "154546", "154601", "154655", "154256", "154302", "154528"),
    ("154655", "154907", "155027"),
    ("154907", "155027", "155129", "155202", "155245"),
)
FULL_PAIRS = {
    frozenset(ids) for ids in (
        ("153928", "154001"), ("154402", "154501"), ("154501", "154601"),
        ("154907", "155027"), ("155027", "155129"), ("155129", "155202"),
        ("155129", "155245"), ("155202", "155245"),
    )
}


@contextmanager
def capture_paths(source, wanted=None):
    if source.is_dir():
        yield {path.name: path for path in source.rglob("20261204_*") if path.is_file()}
        return
    with ZipFile(source) as capture, tempfile.TemporaryDirectory() as folder:
        members = {}
        for name in capture.namelist():
            basename = Path(name).name
            if basename.startswith("20261204_") and not name.endswith("/") and (wanted is None or basename == wanted):
                members[basename] = Path(capture.extract(name, folder))
        yield members


def collect(archive, images, detailed):
    with capture_paths(archive) as members:
        def sample(id):
            ext = "mp4" if id in VIDEOS else "jpg"
            source = members[f"20261204_{id}.{ext}"]
            target = images / id
            target.mkdir()
            if id in VIDEOS:
                start, end, rate = VIDEOS[id]
                if detailed and id in ("154907", "155027", "155129", "155202", "155245"):
                    rate *= 1.47
                height = 1280 if detailed else 928
                subprocess.run([
                    "ffmpeg", "-v", "error", "-threads", "2", "-ss", str(start), "-i", str(source),
                    "-t", str(end - start), "-vf", f"fps={rate},scale=-2:{height}", "-an",
                    "-q:v", "2", "-threads", "1", str(target / "%04d.jpg"),
                ], check=True)
            else:
                with Image.open(source) as photo:
                    frame = ImageOps.exif_transpose(photo)
                    frame.thumbnail((1120, 928))
                    frame.convert("RGB").save(target / "0001.jpg", quality=94)
            return id, [path.relative_to(images).as_posix() for path in sorted(target.glob("*.jpg"))]

        with ThreadPoolExecutor(max_workers=4) as pool:
            return dict(pool.map(sample, (*VIDEOS, *STILLS)))


def pairs_for(groups, detailed):
    windows = {
        ("154402", "154501"): (slice(-17, None), slice(None)),
        ("154501", "154601"): (slice(None), slice(0, 16)),
        ("154907", "155027"): (slice(-20, None), slice(0, 21)),
        ("155027", "155129"): (slice(-23, None), slice(0, 25)),
        ("155129", "155202"): (slice(-33, None), slice(-25, None)),
        ("155129", "155245"): (slice(0, 32), slice(0, 29)),
        ("155202", "155245"): (slice(-27, None), slice(0, 29)),
    }
    pairs = set()
    for group in groups.values():
        for index, left in enumerate(group):
            offsets = (1, 2, 3, 5, 8, 12, 17) if detailed else range(1, 11)
            pairs.update((left, group[index + delta]) for delta in offsets if index + delta < len(group))
    for block in OVERLAPS:
        for first, last in combinations(block, 2):
            left, right = groups[first], groups[last]
            if frozenset((first, last)) in FULL_PAIRS or len(left) == 1 or len(right) == 1:
                window = windows.get((first, last))
                if detailed and window:
                    a, b = window
                    pairs.update(tuple(sorted(pair)) for pair in product(left[a], right[b]))
                    pairs.update(tuple(sorted(pair)) for pair in product(left[::6], right[::6]))
                else:
                    pairs.update(tuple(sorted(pair)) for pair in product(left, right))
                continue
            pairs.update(tuple(sorted(pair)) for pair in product(left[::4], right[::4]))
    return sorted(pairs)


def extend_street(archive, images, database):
    filename = "20261204_155027.mp4"
    old = [((int(path.stem) - 0.5) / (0.9 * 1.47), path.relative_to(images).as_posix())
           for path in sorted((images / "155027").glob("0*.jpg"))]
    if not old:
        raise SystemExit("The initial detailed solve must contain street clip 155027.")
    with sqlite3.connect(database) as connection:
        query = "select camera_id from images where name like '155027/%' limit 1"
        match = connection.execute(query).fetchone()
    if match is None:
        raise SystemExit("No camera calibration for street clip 155027.")
    with capture_paths(archive, filename) as capture, tempfile.TemporaryDirectory() as folder:
        destination = Path(folder)
        subprocess.run([
            "ffmpeg", "-v", "error", "-threads", "2", "-ss", "24", "-i", str(capture[filename]),
            "-t", "33", "-vf", "fps=4,scale=-2:1280", "-an",
            "-q:v", "2", "-threads", "1", str(destination / "%04d.jpg"),
        ], check=True)
        new = []
        for frame in sorted(destination.glob("*.jpg")):
            number = int(frame.stem)
            name = f"155027/link-{number:04}.jpg"
            shutil.move(frame, images / name)
            new.append((24 + (number - 0.5) / 4, name))
    if not new:
        raise SystemExit("No samples found in the street transition.")
    pairs = []
    for index, (timestamp, name) in enumerate(new):
        for delta in (1, 2, 3, 5, 8, 12, 17):
            if index + delta < len(new):
                pairs.append((name, new[index + delta][1]))
        pairs.extend((name, other) for time, other in old if abs(timestamp - time) < 2.3)
    reader = pycolmap.ImageReaderOptions(existing_camera_id=match[0])
    return [name for _, name in new], pairs, reader


def solve(archive, output, detailed, samples, extend):
    output.mkdir(parents=True, exist_ok=False)
    images = output / "images"
    models = output / "models"
    models.mkdir()
    database = output / "features.db"
    if extend:
        shutil.copy2(extend / "features.db", database)
        shutil.copytree(extend / "images", images, copy_function=os.link)
        names, pairs, reader = extend_street(archive, images, database)
    else:
        names = []
        reader = pycolmap.ImageReaderOptions(default_focal_length_factor=0.56 if detailed else 1.2)
    if samples:
        shutil.copytree(samples, images, copy_function=os.link)
    if samples or extend:
        groups = {folder.name: [image.relative_to(images).as_posix() for image in sorted(folder.glob("*.jpg"))]
                  for folder in sorted(images.iterdir()) if folder.is_dir()}
    else:
        images.mkdir()
        groups = collect(archive, images, detailed)
    if not extend:
        pairs = pairs_for(groups, detailed)
    print(f"{sum(map(len, groups.values()))} samples, {len(pairs)} candidate pairs", flush=True)
    pairs_file = output / "pairs.txt"
    pairs_file.write_text("".join(f"{a} {b}\n" for a, b in pairs))

    features = pycolmap.FeatureExtractionOptions(num_threads=3 if extend else 6)
    features.sift.first_octave = 0
    features.sift.max_num_features = 3500 if detailed else 4000
    features.sift.max_num_orientations = 1 if detailed else 2
    match = pycolmap.FeatureMatchingOptions(num_threads=4 if extend else 6)
    cpu = pycolmap.Device.cpu
    mode = pycolmap.CameraMode.SINGLE if extend else pycolmap.CameraMode.PER_FOLDER
    pycolmap.extract_features(database, images, names, camera_mode=mode,
                              reader_options=reader, extraction_options=features, device=cpu)
    pairing = pycolmap.ImportedPairingOptions(match_list_path=pairs_file)
    pycolmap.match_image_pairs(database, matching_options=match, pairing_options=pairing, device=cpu)
    options = pycolmap.IncrementalPipelineOptions(num_threads=5 if extend else 6, min_model_size=8, random_seed=42)
    if detailed:
        options.mapper.abs_pose_min_num_inliers = 22
        options.mapper.abs_pose_min_inlier_ratio = 0.20
        options.min_focal_length_ratio = 0.34
        options.max_focal_length_ratio = 1.6
        options.max_extra_param = 0.32
    options.mapper.init_min_tri_angle = 10
    options.mapper.filter_min_tri_angle = 1.5
    solved = pycolmap.incremental_mapping(database, images, models, options=options)
    inventory = []
    for index, model in sorted(solved.items(), key=lambda item: -item[1].num_reg_images()):
        sources = Counter(image.name.split("/")[0] for image in model.images.values() if image.has_pose)
        measurement = {
            "model": index, "registered": model.num_reg_images(), "sources": dict(sorted(sources.items())),
            "landmarks": model.num_points3D(), "meanReprojectionErrorPx": model.compute_mean_reprojection_error(),
        }
        inventory.append(measurement)
        print(json.dumps(measurement), flush=True)
    (output / "coverage.json").write_text(json.dumps({"sampled": {k: len(v) for k, v in groups.items()},
                                                     "models": inventory}, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--detailed", action="store_true")
    parser.add_argument("--samples", type=Path, help="Reuse a previously decoded images directory on the same filesystem.")
    parser.add_argument("--extend-neighborhood", type=Path, metavar="WORKSPACE",
                        help="Add 4 fps transition frames to an existing detailed solve.")
    args = parser.parse_args()
    if args.extend_neighborhood and (args.samples or not args.detailed):
        parser.error("--extend-neighborhood requires --detailed and its own prior workspace.")
    solve(args.archive, args.output, args.detailed, args.samples, args.extend_neighborhood)
