"""Join two COLMAP components with shared cameras, then retriangulate the union."""
import argparse
from collections import Counter
import json
from pathlib import Path

import numpy as np
import pycolmap


def merge(first, second, database, images, output):
    target = pycolmap.Reconstruction(first)
    source = pycolmap.Reconstruction(second)
    base_ids = set(target.reg_image_ids())
    source_ids = set(source.reg_image_ids())
    shared = sorted(base_ids & source_ids)
    if len(shared) < 4:
        raise SystemExit("Fewer than four shared registered viewpoints.")
    if any(target.images[i].name != source.images[i].name for i in shared):
        raise SystemExit("Models must come from the same image database.")

    transform = pycolmap.align_reconstructions_via_reprojections(source, target,
                                                                min_inlier_observations=0.35,
                                                                max_reproj_error=5)
    if transform is None:
        raise SystemExit("No stable alignment from the shared images.")
    source.transform(transform)
    target_centers = np.array([target.images[i].projection_center() for i in shared])
    source_centers = np.array([source.images[i].projection_center() for i in shared])
    residual = np.linalg.norm(source_centers - target_centers, axis=1)
    span = float(np.linalg.norm(np.ptp(target_centers, axis=0)))
    if span < 1e-7 or np.median(residual) / span > 0.1:
        raise SystemExit("Shared camera centers disagree after alignment.")

    # Reuse the anchor solution for the shared poses and calibrations.
    union = pycolmap.Reconstruction()
    cameras = {**dict(source.cameras), **dict(target.cameras)}
    for camera in cameras.values():
        union.add_camera_with_trivial_rig(camera)
    for image_id in sorted(base_ids | source_ids):
        reconstruction = target if image_id in base_ids else source
        image = reconstruction.images[image_id]
        pixels = np.array([point.xy for point in image.points2D])
        entry = pycolmap.Image(name=image.name, keypoints=pixels, camera_id=image.camera_id, image_id=image_id)
        union.add_image_with_trivial_frame(entry, image.cam_from_world())

    output.mkdir(parents=True, exist_ok=False)
    options = pycolmap.IncrementalPipelineOptions(num_threads=6, ba_global_max_num_iterations=40)
    result = pycolmap.triangulate_points(union, database, images, output, options=options, refine_intrinsics=True)
    result.export_PLY(output / "sparse.ply")
    counts = Counter(image.name.split("/")[0] for image in result.images.values() if image.has_pose)
    report = {
        "sharedImages": len(shared), "medianCenterResidualRelativeToOverlap": float(np.median(residual) / span),
        "registered": result.num_reg_images(), "landmarks": result.num_points3D(), "sources": dict(sorted(counts.items())),
        "meanReprojectionErrorPx": result.compute_mean_reprojection_error(),
    }
    (output / "coverage.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for argument in ("first", "second", "database", "images", "output"):
        parser.add_argument(argument, type=Path)
    args = parser.parse_args()
    merge(args.first, args.second, args.database, args.images, args.output)
