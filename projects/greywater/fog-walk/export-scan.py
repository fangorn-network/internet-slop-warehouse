"""Copy a trained Brush PLY and its COLMAP camera track into the local viewer."""
import argparse
import json
from pathlib import Path
import shutil

import pycolmap

def capture_order(image):
    folder, _, filename = image.name.rpartition("/")
    if folder == "155027":
        frame = Path(filename).stem
        if frame.startswith("link-"):
            return folder, 0, 24 + (int(frame.split("-")[1]) - 0.5) / 4
        if frame.isnumeric():
            return folder, 0, (int(frame) - 0.5) / (0.9 * 1.47)
        if frame.endswith(("-a", "-b")):
            return folder, 0, float(frame.split("-")[0])
    return folder, 1, filename


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", type=Path)
    parser.add_argument("ply", type=Path)
    parser.add_argument("--site", choices=("river", "house", "walk", "bridge", "porch"), default="river")
    args = parser.parse_args()
    model = pycolmap.Reconstruction(args.model)
    output = Path(__file__).resolve().parent / "capture"
    output.mkdir(exist_ok=True)
    name = "scan" if args.site == "river" else f"{args.site}-scan"
    cameras = []
    for image in sorted(model.images.values(), key=capture_order):
        if not image.has_pose:
            continue
        calibration = model.cameras[image.camera_id]
        world_from_camera = image.cam_from_world().inverse()
        cameras.append({
            "position": world_from_camera.translation.tolist(),
            "rotation": world_from_camera.rotation.quat.tolist(),
            "fx": float(calibration.focal_length_x),
            "fy": float(calibration.focal_length_y),
            "cx": float(calibration.principal_point_x),
            "cy": float(calibration.principal_point_y),
            "source": image.name.split("/")[0] if "/" in image.name else args.site,
            "width": calibration.width,
            "height": calibration.height,
        })
    if not cameras:
        raise SystemExit("The COLMAP model has no registered cameras.")
    shutil.copyfile(args.ply, output / f"{name}.ply")
    (output / f"{name}.json").write_text(json.dumps(cameras, separators=(",", ":")) + "\n")
    sites = {"river": "scan", "house": "house-scan", "walk": "walk-scan", "bridge": "bridge-scan", "porch": "porch-scan"}
    ready = [site for site, basename in sites.items()
             if (output / f"{basename}.json").is_file() and (output / f"{basename}.ply").is_file()]
    (output / "scans.json").write_text(json.dumps(ready) + "\n")
