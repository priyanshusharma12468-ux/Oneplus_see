"""COLMAP exterior recovery and bounded, part-preserving GLB assembly."""
import os
import subprocess
import time

import numpy as np
import trimesh


def crop_exterior(mesh, poses):
    # Intersect viewing rays to locate the object. Keep only the shared central
    # volume of the photos, since dense stereo also reconstructs the room.
    axes = []
    for line in poses.read_text().splitlines():
        fields = line.split()
        if len(fields) != 10 or not fields[-1].endswith(".png"):
            continue
        rotation = trimesh.transformations.quaternion_matrix(
            np.array(fields[1:5], dtype=float))[:3, :3]
        centre = -rotation.T @ np.array(fields[5:8], dtype=float)
        axes.append((fields[-1], centre, rotation))
    axes.sort(key=lambda item: item[0])
    if len(axes) < 5 or axes[0][0] != "00.png":
        raise ValueError("Insufficient registered angles")
    projections = [np.eye(3) - np.outer(r[2], r[2]) for _, _, r in axes]
    focus = np.linalg.solve(sum(projections), sum(
        p @ camera[1] for p, camera in zip(projections, axes)))
    distances = np.array([np.linalg.norm(c-focus) for _, c, _ in axes])
    radius = np.median(distances)
    if radius < 1e-8 or any((focus-c) @ r[2] <= 0 for _, c, r in axes):
        raise ValueError("Invalid camera alignment")
    if np.median([np.linalg.norm(p @ (c-focus)) for p, (_, c, _) in zip(projections, axes)]) > radius*.18:
        raise ValueError("Inconsistent centering")
    mesh.update_faces(np.linalg.norm(mesh.triangles_center-focus, axis=1) < radius*.56)
    mesh.remove_unreferenced_vertices()
    if len(mesh.faces) < 250:
        raise ValueError("Insufficient object detail")
    mesh.vertices = ((mesh.vertices-focus) @ axes[0][2].T) * [1, -1, -1]
    return mesh


def reconstruct(root, image):
    photos = root / "photos"
    photos.mkdir()
    for i in range(9):
        x, y = i % 3 * 640, i // 3 * 640
        image.crop((x, y, x+640, y+640)).save(photos / f"{i:02}.png")
    database = root / "database.db"
    sparse = root / "sparse"
    sparse.mkdir()
    dense = root / "dense"
    deadline = time.monotonic() + 420

    def run(*args):
        subprocess.run(["colmap", *map(str, args)], check=True,
                       timeout=max(1, deadline-time.monotonic()),
                       env={k:v for k,v in os.environ.items() if k != "PARTCRAFTER_TOKEN"})

    run("feature_extractor", "--database_path", database, "--image_path", photos,
        "--ImageReader.camera_model", "SIMPLE_RADIAL")
    run("exhaustive_matcher", "--database_path", database)
    run("mapper", "--database_path", database, "--image_path", photos, "--output_path", sparse, "--Mapper.min_model_size", "5")
    run("model_converter", "--input_path", sparse/"0", "--output_path", sparse, "--output_type", "TXT")
    run("image_undistorter", "--image_path", photos, "--input_path", sparse/"0",
        "--output_path", dense, "--output_type", "COLMAP")
    run("patch_match_stereo", "--workspace_path", dense, "--PatchMatchStereo.geom_consistency", "true")
    run("stereo_fusion", "--workspace_path", dense, "--input_type", "geometric",
        "--output_path", dense/"fused.ply")
    run("poisson_mesher", "--input_path", dense/"fused.ply", "--output_path", dense/"shell.ply")
    return crop_exterior(trimesh.load(dense/"shell.ply", force="mesh"), sparse/"images.txt")


def clean(mesh, limit):
    mesh.remove_infinite_values()
    mesh.update_faces(mesh.nondegenerate_faces() & mesh.unique_faces())
    mesh.remove_unreferenced_vertices()
    if not len(mesh.faces):
        raise ValueError("Empty component")
    if len(mesh.faces) > limit:
        mesh = mesh.simplify_quadric_decimation(face_count=limit)
    return trimesh.Trimesh(vertices=mesh.vertices, faces=mesh.faces, process=False)


def assemble(shell, parts):
    if shell is None and not parts:
        raise ValueError("No usable reconstruction")
    scene = trimesh.Scene()
    if shell is not None:
        shell.apply_translation(-shell.bounding_box.centroid)
        shell.apply_scale(1 / shell.extents.max())
        scene.add_geometry(shell, node_name="COLMAP_Exterior")
    if parts and shell is not None:
        # A shared similarity transform preserves relative part positions.
        bounds = np.vstack([p.bounds for p in parts])
        span = np.ptp(bounds, axis=0)
        centre = (bounds.min(axis=0)+bounds.max(axis=0))/2
        scale = .94 * np.min(shell.extents / np.maximum(span, 1e-8))
        for mesh in parts:
            mesh.apply_translation(-centre)
            mesh.apply_scale(scale)
    for i, part in enumerate(parts):
        scene.add_geometry(part, node_name=f"Part {i+1}")
    data = scene.export(file_type="glb")
    if len(data) > 4000000:
        raise ValueError("Model exceeds proxy limit")
    return data
