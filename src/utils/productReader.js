// Compare small colour grids locally so a second item of the same class
// doesn't inherit the first product's name.
export function difference(a, b) {
  if (!a || !b || a.length !== b.length) return Infinity;
  let delta = 0;
  for (let i = 0; i < a.length; i += 4) {
    delta += Math.abs(a[i] - b[i]) + Math.abs(a[i+1] - b[i+1]) + Math.abs(a[i+2] - b[i+2]);
  }
  return delta / (a.length * 0.75);
}

export function productRegion(object, detections, width, height) {
  if (detections.some(d => d.categories?.[0]?.categoryName === 'person')) return null;
  if (object && (['People', 'Animal', 'Street'].includes(object.category) || object.label === 'knife')) return null;
  if (!object) {
    // Packaged goods often have no COCO label. Use only the centre of the viewfinder.
    return [0.14, 0.24, 0.72, 0.52];
  }
  const { originX, originY, width: w, height: h } = object.box;
  if (w * h < width * height * 0.025) return null;
  const x = Math.max(0, originX - w * 0.05);
  const y = Math.max(0, originY - h * 0.05);
  return [x/width, y/height, Math.min(width-x, w*1.1)/width, Math.min(height-y, h*1.1)/height];
}

export function createProductReader(lookup, cooldown) {
  let label, reference, since, request, result, attempted, retryAt, misses = 0;
  function reset() {
    request?.abort();
    request = reference = result = label = null;
    attempted = false;
    misses = 0;
  }
  function update(target, pixels, snapshot, now) {
    if (!pixels) {
      reset();
      return null;
    }
    if (target !== label || difference(reference, pixels) > 23) {
      reset();
      label = target;
      reference = pixels;
      since = now;
    }
    if (request || now < cooldown.until || now - since < 750 || (attempted && now < retryAt)) return result;
    if (attempted && (result || misses >= 2)) return result;
    const controller = new AbortController();
    request = controller;
    attempted = true;
    cooldown.until = now + 4500;
    const timeout = setTimeout(() => controller.abort(), 12000);
    snapshot().then(blob => {
      if (!blob || controller.signal.aborted) throw new Error('Skipped crop');
      return lookup(blob, controller.signal);
    }).then(product => {
      if (request !== controller || controller.signal.aborted) return;
      result = product;
      if (!product) misses++;
    }).catch(error => {
      if (request !== controller) return;
      cooldown.until = performance.now() + (error.status === 429 ? 90000 : 20000);
    }).finally(() => {
      clearTimeout(timeout);
      if (request === controller) {
        request = null;
        retryAt = performance.now() + 10000;
      }
    });
    return result;
  }
  return { update, reset };
}
