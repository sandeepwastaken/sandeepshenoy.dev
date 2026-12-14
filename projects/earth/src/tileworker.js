// Tile worker: fetch, decode and prepare detail tiles off the main thread.
// Each result carries its own mip chain (512 → 1 px), so the main thread only uploads —
// no decoding, pixel loops or whole-texture mipmap rebuilds on the render thread.

const TILE = 512;
const GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg4326/best';
const canvas = new OffscreenCanvas(TILE, TILE);
const ctx = canvas.getContext('2d', { willReadFrequently: true });

async function pixels(src) {
  const res = await fetch(src, { mode: 'cors' });
  if (!res.ok) throw new Error(`${res.status} ${src}`);
  const bmp = await createImageBitmap(await res.blob());
  ctx.clearRect(0, 0, TILE, TILE);
  ctx.drawImage(bmp, 0, 0, TILE, TILE);
  bmp.close();
  return ctx.getImageData(0, 0, TILE, TILE).data;
}

// 2×2 box-filtered chain, level 0 first.
function mips(data, ch) {
  const out = [data];
  let size = TILE, src = data;
  while (size > 1) {
    const h = size >> 1, dst = new Uint8Array(h * h * ch);
    for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) for (let k = 0; k < ch; k++) {
      const a = ((2 * y) * size + 2 * x) * ch + k, b = a + size * ch;
      dst[(y * h + x) * ch + k] = (src[a] + src[a + ch] + src[b] + src[b + ch] + 2) >> 2;
    }
    out.push(dst); src = dst; size = h;
  }
  return out;
}

async function surface(L, r, c) {
  const [a, w, n] = await Promise.all([
    pixels(`${GIBS}/BlueMarble_NextGeneration/default/default/500m/${L}/${r}/${c}.jpeg`),
    pixels(`${GIBS}/OSM_Land_Water_Map/default/default/250m/${L}/${r}/${c}.png`),
    pixels(`${GIBS}/VIIRS_Black_Marble/default/2016-01-01/500m/${L}/${r}/${c}.png`),
  ]);
  const albedo = new Uint8Array(TILE * TILE * 4), lights = new Uint8Array(TILE * TILE);
  for (let p = 0, q = 0; q < TILE * TILE; p += 4, q++) {
    albedo[p] = a[p]; albedo[p + 1] = a[p + 1]; albedo[p + 2] = a[p + 2];
    albedo[p + 3] = Math.max(0, Math.min(255, (w[p] - 75) * 255 / 53));   // land ≈ 75, water ≈ 128
    // Lights are warm/bright; Black Marble's moonlit terrain is bluish (as in the base build).
    const rr = n[p] / 255, bb = n[p + 2] / 255;
    lights[q] = 255 * Math.max(Math.min(Math.max((rr - 0.25) / 0.75, 0), 1),
                               Math.min(Math.max((rr - bb) * 3, 0), 1) * rr);
  }
  return { albedo: mips(albedo, 4), lights: mips(lights, 1) };
}

async function clouds(url) {
  const px = await pixels(url);
  const d = new Uint8Array(TILE * TILE);
  for (let p = 0, q = 0; q < TILE * TILE; p += 4, q++) d[q] = px[p];
  return { clouds: mips(d, 1) };
}

self.onmessage = async ({ data: job }) => {
  try {
    const layers = job.kind === 'surface' ? await surface(job.L, job.r, job.c) : await clouds(job.url);
    const transfer = Object.values(layers).flat().map(a => a.buffer);
    self.postMessage({ id: job.id, layers }, transfer);
  } catch (err) {
    self.postMessage({ id: job.id, error: String(err) });
  }
};
