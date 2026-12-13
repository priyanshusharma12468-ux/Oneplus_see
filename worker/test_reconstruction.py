import tempfile
import unittest
from pathlib import Path
from io import BytesIO

import numpy as np
import trimesh
from reconstruction import assemble, clean, crop_exterior


class TestAssembly(unittest.TestCase):
    def test_assembly(self):
        poses = []
        for i, angle in enumerate(np.arange(8)*np.pi/4):
            q = trimesh.transformations.quaternion_about_axis(angle, [0,1,0])
            poses.append(f"{i} " + " ".join(map(str,q)) + f" 0 0 4 1 {i:02}.png")
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)/"images.txt"
            path.write_text(poses[0])
            with self.assertRaises(ValueError):
                crop_exterior(trimesh.creation.icosphere(), path)
            path.write_text("\n".join(poses))
            shell = crop_exterior(trimesh.creation.icosphere(),path)
        parts = [trimesh.creation.box().apply_translation([x,0,0]) for x in (-1,1)]
        data = assemble(clean(shell,26000),parts)
        model = trimesh.load(BytesIO(data),file_type="glb",force="scene")
        self.assertEqual(set(model.graph.nodes_geometry),{"COLMAP_Exterior","Part 1","Part 2"})
        self.assertLess(len(data),4000000)
        self.assertTrue(np.allclose(model.extents,[1,1,1]))
        self.assertLess(parts[0].centroid[0],parts[1].centroid[0])

    def test_partial_results(self):
        self.assertTrue(assemble(None,[trimesh.creation.box()]).startswith(b"glTF"))
        self.assertTrue(assemble(trimesh.creation.box(),[]).startswith(b"glTF"))
        with self.assertRaises(ValueError):
            assemble(None,[])


if __name__ == "__main__":
    unittest.main()
