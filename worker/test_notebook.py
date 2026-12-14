"""Offline regression tests for the exported Kaggle notebook."""
import ast
import inspect
import json
import tempfile
import unittest
from pathlib import Path

import trimesh
import reconstruction


class NotebookTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        file = Path(__file__).resolve().parents[1] / "public" / "partcrafter.ipynb"
        cells = json.loads(file.read_text(encoding="utf-8"))["cells"]
        cls.code = ["".join(cell["source"]) for cell in cells if cell["cell_type"] == "code"]

    def test_embedded_worker_matches_live_worker(self):
        for code in self.code:
            ast.parse(code)
        embedded = ast.literal_eval(ast.parse(self.code[1]).body[0].value.args[0])
        for helper in (reconstruction.clean, reconstruction.assemble, reconstruction.crop_exterior):
            self.assertIn(inspect.getsource(helper).strip(), embedded)

    def test_only_empty_input_starts_demo(self):
        # A renamed or duplicate upload must never silently start the demo.
        setup = self.code[0].split("inputs=Path('/kaggle/input')\n")[1].split("images=root")[0]
        with tempfile.TemporaryDirectory() as tmp:
            inputs = Path(tmp)
            context = {"inputs": inputs}
            exec(setup, context)
            self.assertTrue(context["demo"])
            wrong = inputs / "views (1).jpg"
            wrong.touch()
            with self.assertRaises(ValueError):
                exec(setup, context)
            wrong.rename(inputs / "views.jpg")
            exec(setup, context)
            self.assertFalse(context["demo"])
            (inputs / "front.jpg").touch()
            with self.assertRaises(ValueError):
                exec(setup, context)

    def test_round_trip_and_incomplete_demo(self):
        # Execute only the assembly subprocess payload with local test meshes.
        payload, = [node for node in ast.walk(ast.parse(self.code[-1]))
                    if isinstance(node, ast.JoinedStr) and any(
                        isinstance(v, ast.Constant) and "from reconstruction import" in v.value
                        for v in node.values)]
        with tempfile.TemporaryDirectory() as directory:
            folder = Path(directory)
            (folder / "scan").mkdir()
            surface, output = folder / "surface.ply", folder / "model.glb"
            for i in range(2):
                trimesh.creation.box().export(folder / "scan" / f"part_{i:02}.glb")
            paths = dict(root=folder.as_posix(), results=folder.as_posix(),
                         surface=surface.as_posix(), output=output.as_posix(), parts=3)

            def assemble(demo):
                script = eval(compile(ast.Expression(payload), "<cell>", "eval"), dict(paths, demo=demo))
                exec(script, {})

            with self.assertRaisesRegex(ValueError, "Incomplete demo"):
                assemble(True)
            self.assertFalse(output.exists())
            trimesh.creation.icosphere().export(surface)
            assemble(False)
            scene = trimesh.load(output, force="scene")
            self.assertEqual(set(scene.graph.nodes_geometry), {"COLMAP_Exterior", "Part 1", "Part 2"})


if __name__ == "__main__":
    unittest.main()
