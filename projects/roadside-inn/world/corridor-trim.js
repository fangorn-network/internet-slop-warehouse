// SPDX-License-Identifier: CC0-1.0
import * as T from 'three';

// Runs are measured on the finished wall face. Positive local Z faces the corridor.
export function corridorTrim(runs, openings) {
  const group = new T.Group();
  group.name = 'Corridor base and doorway casing';
  const box = new T.BoxGeometry(1, 1, 1);
  const matrix = new T.Matrix4(), rotation = new T.Quaternion();
  const up = new T.Vector3(0, 1, 0), size = new T.Vector3(), position = new T.Vector3();
  function batch(name, color, pieces) {
    if (!pieces.length) return;
    const mesh = new T.InstancedMesh(box, new T.MeshStandardMaterial({ color, roughness: .79 }), pieces.length);
    mesh.name = name;
    pieces.forEach(({ face, yaw, x, y, z, w, h, d }, i) => {
      rotation.setFromAxisAngle(up, yaw);
      position.set(x, y, z).applyQuaternion(rotation).add(face);
      matrix.compose(position, rotation, size.set(w, h, d));
      mesh.setMatrixAt(i, matrix);
    });
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  batch('Vinyl cove base', '#4b4541', runs.flatMap(({ face, yaw, length }) => [
    { face, yaw, x: 0, y: .053, z: .008, w: length, h: .106, d: .016 },
    { face, yaw, x: 0, y: .014, z: .016, w: length, h: .026, d: .025 },
  ]));
  batch('Door casing', '#d4c9b8', openings.flatMap(({ face, yaw, width, height }) => [
    ...[-1, 1].map(side => ({ face, yaw, x: side * (width / 2 + .057), y: height / 2,
      z: .011, w: .058, h: height, d: .022 })),
    { face, yaw, x: 0, y: height + .042, z: .011, w: width + .172, h: .058, d: .022 },
  ]));
  return group;
}
