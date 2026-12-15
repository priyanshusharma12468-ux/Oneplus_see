# SeeThrough reconstruction

Select **SeeThrough → 360° Scan** before taking the front photo, or start from a single-photo diagram. Use an evenly lit stationary object and move clockwise at a constant distance. Check the angle tiles before completing the last view. Photo nine starts processing automatically. The counter tracks filled slots. It cannot confirm camera poses.

The standard path uses the existing server-side vision provider on a 3 × 3 sheet. Nine height slices intersect eight estimated silhouette constraints with overhead bounds. The shell approximates an outer envelope. It cannot recover concavities, absolute measurements or actual hidden components. Part meshes use estimated positions, dimensions, taper and roundness. Evidence labels describe the source of an estimate, not calibrated probabilities. The GLB download saves a complete, assembled model with part metadata. Reopen it in **Open GLB or use Kaggle**. Use geometry-only files from trusted sources under 16 MB.

## Automatic Kaggle reconstruction

Configure `KAGGLE_USERNAME`, `KAGGLE_API_TOKEN`, `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` on the server, including the deployment environment. Use a dedicated token from Kaggle Settings → API Tokens. Never prefix these server secrets with VITE. Apply migration 004 for the private staging bucket and restart or redeploy. Keep Kaggle GPU and Internet privileges enabled. Check that GET /api/seethrough/mesh returns `kaggle: true`.

The server uploads the 1920 × 1920 views.jpg sheet to a private Kaggle dataset for each accepted scan. It verifies dataset readiness and privacy before submitting the T4 notebook with that dataset attached. The notebook writes Luminous.glb to its private output. After Kaggle reports COMPLETE, the server downloads that output with fresh authorization, validates the GLB and caches it in the private Supabase bucket. No signed storage links are embedded in the notebook. The preview uses the configured vision provider. The model opens automatically once delivered. To resume after leaving, choose **Open 3D model** in the same tab and account. Returning to the camera does not cancel a running Kaggle job.

The free-tier guard admits one submission per ten-minute UTC slot across the deployment. When the slot is busy and no standalone worker is configured, the open scan retries automatically at the next slot while displaying the estimate. Queue waits, GPU quota and alignment can limit results. Inputs are removed on observed success or failure. Subsequent submissions sweep abandoned inputs and cached results older than 24 hours. On an idle installation these files may remain until the next scan. Private notebook versions and their outputs remain on Kaggle. For public deployments restrict access at the gateway to protect GPU quota.

## Manual fallback

To link your own notebook, set `VITE_KAGGLE_NOTEBOOK_URL` to the clean Kaggle editor URL in your local or deployment environment. This is a public build variable. Leave it blank for the general Kaggle notebooks page.

1. Download the notebook and nine-view sheet under **Open GLB or use Kaggle**. The notebook is also in `public/partcrafter.ipynb`.
2. Import the notebook at https://www.kaggle.com/code and keep it private. Attach a private dataset containing one `views.jpg` (1920 × 1920). Alternatively attach only `front.jpg` for generated parts alone. Enable Internet and a CUDA GPU if your account has quota. Only upload photos you are comfortable sharing with Kaggle.
3. Run the setup and inference cells. The optional CUDA PyCOLMAP stage runs separately so a failed alignment can still yield a parts-only file. Inspect the source labels in the viewer. Authenticated Supabase users can explicitly save an imported GLB up to 4 MB after migration 003. Local accounts keep files on the device. Review the printed upstream commit and dependencies for reproducibility. Model downloads and installation can take time. Stop the GPU session after downloading `Luminous.glb`. Manage the input dataset and saved outputs separately on Kaggle.
4. Return to SeeThrough → 360° Scan → Open 3D model. Choose **Open GLB** to import the result without taking another photo. PartCrafter estimates parts from the front photo alone. Its geometry is independent of the multi-view estimate. Part numbers are not verified identities.

For a smoke test, use a fresh session with no inputs and run all cells. The notebook uses the reference robot image from the pinned PartCrafter checkout and writes `Demo.glb` separately. It verifies that all three components survive export. PyTorch and CUDA-enabled PyCOLMAP use separate Python environments to avoid incompatible CUDA wheels. This test uses the GPU and exercises part generation and export. It does not test multi-view alignment. Check the printed output name before downloading and stop the session when finished to preserve quota.

## Optional live worker

Use a private CUDA host with the [PartCrafter inference environment](https://github.com/wgsxm/PartCrafter) and review the model and RMBG-1.4 terms. First run the official image example with background removal to populate weights. From that checkout, with its Python environment active, run

```sh
pip install fastapi uvicorn fast-simplification
uvicorn partcrafter:app --app-dir /absolute/path/to/Oneplus_see/worker --host 127.0.0.1 --port 8090 --workers 1
```

Set the same random `PARTCRAFTER_TOKEN` in the worker and Node server environments. Set `PARTCRAFTER_URL` only on the Node server to the private HTTPS worker origin or `http://127.0.0.1:8090` for local use. Never expose the token to Vite. Keep the worker behind an authenticated ingress with a 4 MB request limit and restrict access to the backend. Apply spending limits before enabling GPU requests on a public deployment.

Install a CUDA-enabled [COLMAP CLI](https://colmap.github.io/cli.html) on the worker host and put `colmap` on PATH. Verify `colmap patch_match_stereo -h` works. The worker needs NumPy, Pillow and a recent trimesh 4.x with fast-simplification. Run `python worker/test_reconstruction.py` from the Luminous repo to check synthetic poses, assembly and partial results.

The optional standalone worker receives all nine photos when Kaggle is unavailable. With COLMAP available the worker runs feature extraction, exhaustive matching, mapping, dense stereo, fusion and Poisson meshing. Keep the object still and centered with overlapping views, even lighting and visible texture. Nine 640px views may be insufficient. The center crop is approximate and can retain nearby background. If fewer than five poses including the front register or reconstruction fails, only the AI components are returned. If PartCrafter fails, a successful exterior can still be downloaded.

PartCrafter takes the front tile. Both stages run sequentially to limit peak GPU use. Trimesh cleans and decimates geometry and exports individually selectable nodes. The camera poses orient the exterior relative to the first view. Generated parts share an approximate bounding-box fit. Orientation, dimensions and hidden positions are unverified. The client reports the active stage and opens the GLB in a demand-rendered React Three Fiber canvas. To enable private online storage, apply `supabase/migrations/003_model_cache.sql` and opt in as a signed-in online user.

 Temporary input and output files are removed after inference. Results expire from memory 25 minutes after submission. One job runs at a time. Closing the viewer stops polling but an accepted job continues. This independent worker does not use Kaggle credentials.
