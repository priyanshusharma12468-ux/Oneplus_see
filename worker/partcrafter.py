"""Single GPU, single Uvicorn process. Run from the official PartCrafter checkout."""
import os
import logging
import secrets
import shutil
from reconstruction import reconstruct, clean, assemble
import subprocess
import sys
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Lock, Timer
from concurrent.futures import ThreadPoolExecutor

import trimesh
from fastapi import Depends, FastAPI, Header, HTTPException, Request, Response, Query
from PIL import Image

TOKEN = os.environ["PARTCRAFTER_TOKEN"]
if not TOKEN:
    raise RuntimeError("Missing worker token")


def auth(authorization: str = Header("")):
    if not secrets.compare_digest(authorization, "Bearer " + TOKEN):
        raise HTTPException(403)


app = FastAPI(dependencies=[Depends(auth)], docs_url=None, redoc_url=None, openapi_url=None)
pool = ThreadPoolExecutor(max_workers=1)
lock = Lock()
jobs = {}


def generate(grid, count, state):
    with TemporaryDirectory() as folder:
        root = Path(folder)
        image = Image.open(BytesIO(grid))
        if image.size != (1920, 1920):
            raise ValueError("Expected a nine-view sheet")
        image = image.convert("RGB")
        shell, parts = None, []
        # Sequential inference avoids competing for the same GPU memory.
        if shutil.which("colmap"):
            state["stage"] = "exterior"
            try:
                shell = clean(reconstruct(root, image), 26000)
            except Exception:
                logging.exception("Exterior reconstruction unavailable")
        state["stage"] = "parts"
        front = root / "front.png"
        image.crop((0, 0, 640, 640)).save(front)
        try:
            subprocess.run([
                sys.executable, "scripts/inference_partcrafter.py", "--image_path", str(front),
                "--num_parts", str(count), "--tag", "scan", "--output_dir", folder, "--rmbg"
            ], check=True, timeout=600, env={k:v for k,v in os.environ.items() if k != "PARTCRAFTER_TOKEN"})
            parts = [clean(trimesh.load(root / "scan" / f"part_{i:02}.glb", force="mesh"), 9000)
                     for i in range(count)]
        except Exception:
            logging.exception("Part generation unavailable")
        state["stage"] = "assembly"
        return assemble(shell, parts)


def expire(job):
    with lock:
        jobs.pop(job, None)


@app.post("/jobs")
async def submit(request: Request, parts: int = Query(ge=2, le=8)):
    grid = await request.body()
    if len(grid) > 4000000:
        raise HTTPException(413)
    with lock:
        if len(jobs) >= 12 or any(not f.done() for f, _ in jobs.values()):
            raise HTTPException(429)
        job = secrets.token_hex(16)
        state = {"stage": "queued"}
        jobs[job] = (pool.submit(generate, grid, parts, state), state)
        timer = Timer(1500, expire, [job])
        timer.daemon = True
        timer.start()
    return {"job": job}


@app.get("/jobs/{job}")
def status(job: str):
    with lock:
        task, state = jobs.get(job, (None, None))
    if not task:
        raise HTTPException(404)
    if not task.done():
        return Response(status_code=202, headers={"X-Stage": state["stage"]})
    if task.exception():
        raise HTTPException(503)
    return Response(task.result(), media_type="model/gltf-binary")
