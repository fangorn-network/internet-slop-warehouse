"""Recover sparse camera poses for the riverside clip. Requires FFmpeg and PyCOLMAP."""
import argparse
from pathlib import Path
import subprocess
from zipfile import ZipFile

import pycolmap



def solve(archive, output, clip, fps, seconds):
    # A fresh directory keeps database and model indices tied to this frame selection.
    output.mkdir(parents=True)
    images = output / "images"
    models = output / "models"
    images.mkdir()
    models.mkdir()
    database = output / "features.db"
    with ZipFile(archive) as capture:
        member = next(name for name in capture.namelist() if Path(name).name == clip)
        extracted = Path(capture.extract(member, output))
    subprocess.run([
        "ffmpeg", "-v", "error", "-threads", "2", "-i", str(extracted), "-an",
        "-vf", f"fps={fps},scale=720:-2", "-q:v", "2", "-threads", "2",
        *(["-t", str(seconds)] if seconds else []), str(images / "%04d.jpg"),
    ], check=True)

    features = pycolmap.FeatureExtractionOptions()
    features.num_threads = 5
    features.sift.max_num_features = 5000
    features.sift.first_octave = 0
    matching = pycolmap.FeatureMatchingOptions()
    matching.num_threads = 5
    pairs = pycolmap.SequentialPairingOptions()
    pairs.overlap = 9
    mapping = pycolmap.IncrementalPipelineOptions()
    mapping.num_threads = 5
    mapping.min_model_size = 5
    cpu = pycolmap.Device.cpu
    pycolmap.extract_features(database, images, camera_mode=pycolmap.CameraMode.SINGLE,
                              extraction_options=features, device=cpu)
    pycolmap.match_sequential(database, matching_options=matching, pairing_options=pairs, device=cpu)
    reconstructions = pycolmap.incremental_mapping(database, images, models, options=mapping)
    if not reconstructions:
        raise SystemExit("No camera model could be recovered.")
    key, model = max(reconstructions.items(), key=lambda item: item[1].num_reg_images())
    model.write_text(models / str(key))
    model.export_PLY(output / "sparse.ply")
    print(model.summary())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive")
    parser.add_argument("output", type=Path)
    parser.add_argument("--clip", default="20261204_154001.mp4")
    parser.add_argument("--fps", type=float, default=3)
    parser.add_argument("--seconds", type=float)
    args = parser.parse_args()
    solve(args.archive, args.output, args.clip, args.fps, args.seconds)
