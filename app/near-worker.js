// 壁の際や高架の下の、細かい陰影の復号。画面が止まらないように、別のスレッドで行う。使うのは bake.js。並びは scripts/pack_near.py。
const SIZE = 1024, HALF = SIZE / 2;

onmessage = async ({ data: { id, url } }) => {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    const image = await createImageBitmap(await response.blob(), { colorSpaceConversion: "none" }), { width, height } = image;
    const g = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true });
    g.drawImage(image, 0, 0);
    image.close();
    const { data } = g.getImageData(0, 0, width, height), made = new Uint8Array(SIZE * SIZE * 4);
    const last = SIZE * 2, half = (x, y) => { // 半分の大きさの絵を、なめらかに広げる
      const u = Math.max(0, (x - 0.5) / 2), v = Math.max(0, (y - 0.5) / 2), i = Math.min(HALF - 2, Math.floor(u)), k = Math.min(HALF - 2, Math.floor(v)), s = Math.min(1, u - i), t = Math.min(1, v - k), n = ((last + k) * SIZE + i) * 4;
      return (data[n] * (1 - s) + data[n + 4] * s) * (1 - t) + (data[n + SIZE * 4] * (1 - s) + data[n + SIZE * 4 + 4] * s) * t;
    };
    for (let y = 0, o = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++, o += 4) {
      made[o] = data[o];
      made[o + 1] = data[o + SIZE * SIZE * 4];
      made[o + 2] = half(x, y);
      made[o + 3] = data[((last + (y >> 1)) * SIZE + HALF + (x >> 1)) * 4];
    }
    postMessage({ id, made }, [made.buffer]);
  } catch (error) { postMessage({ id, error: String(error) }); }
};
