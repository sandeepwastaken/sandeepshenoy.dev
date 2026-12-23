// Fetches and decodes one map at a time, and returns it as horizontal strips.
let queue = Promise.resolve();
self.onmessage = ({ data }) => { queue = queue.then(() => load(data)); };

const RAW = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
async function load({ id, url }) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    const whole = await createImageBitmap(await res.blob(), RAW);
    const { width, height } = whole, rows = Math.max(16, Math.floor(2e6 / width));
    for (let y = 0; y < height; y += rows) {
      const bitmap = await createImageBitmap(whole, 0, y, width, Math.min(rows, height - y), RAW);
      self.postMessage({ id, bitmap, y, width, height, last: y + rows >= height }, [bitmap]);
    }
    whole.close();
  } catch (err) {
    self.postMessage({ id, error: String(err) });
  }
}
