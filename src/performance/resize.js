const SAFE_UPLOAD_BYTES = 3.5 * 1024 * 1024; // Stay safely under Vercel's 4.5 MB serverless body limit

export async function resizeImage(img,file,mime,maxDimension,quality,offscreen,signal){
  const attempts = [
    { dim: maxDimension, type: mime === 'image/png' ? 'image/png' : 'image/jpeg', q: quality },
    { dim: maxDimension, type: 'image/jpeg', q: 0.82 },
    { dim: 960, type: 'image/jpeg', q: 0.72 },
  ];

  for (const attempt of attempts) {
    if(signal?.aborted)return null;
    const scale = Math.min(1, attempt.dim / Math.max(img.width, img.height));
    if (scale >= 1 && file.size <= 1.5 * 1024 * 1024 && attempt.type === mime) {
      return file;
    }

    const canvas = offscreen ? new OffscreenCanvas(1,1) : document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return offscreen ? null : file;

    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const blob = offscreen ? await canvas.convertToBlob({type:attempt.type,quality:attempt.q}) : await new Promise((resolve) =>
      canvas.toBlob(resolve, attempt.type, attempt.q)
    );

    if (blob && blob.size <= SAFE_UPLOAD_BYTES && (blob.size < file.size || file.size > SAFE_UPLOAD_BYTES)) {
      const nextName = file.name.replace(/\.[^.]+$/, attempt.type === 'image/png' ? '.png' : '.jpg');
      return new File([blob], nextName, { type: attempt.type, lastModified: Date.now() });
    }
  }

  return file;
}
