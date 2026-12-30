// 写真の復号。大きな絵の計算で画面が止まらないように、別のスレッドで行う。使うのは photos.js。

/** 半精度の小数にする。 */
const single = new Float32Array(1), bits = new Uint32Array(single.buffer);
function half(value) {
  single[0] = Math.min(value, 65000);
  const e = ((bits[0] >> 23) & 255) - 112, m = bits[0] & 0x7fffff;
  return e <= 0 ? 0 : (e << 10) | (m >> 13);
}

/** Radiance HDR を、半精度の RGBA にする。行 0 が天頂。太陽の位置と、空の明るさも調べる。 */
function sky(buffer) {
  const bytes = new Uint8Array(buffer);
  let at = 0, size = null;
  while (!size) {
    let line = "";
    while (bytes[at] !== 10) line += String.fromCharCode(bytes[at++]);
    at++;
    size = line.match(/^-Y (\d+) \+X (\d+)/);
  }
  const height = +size[1], width = +size[2], data = new Uint16Array(width * height * 4), row = new Uint8Array(width * 4), power = Float32Array.from({ length: 256 }, (_, e) => (e ? 2 ** (e - 136) : 0));
  const one = half(1), color = [0, 0, 0], total = [0, 0, 0], horizon = [0, 0, 0];
  let peak = -1, sunU = 0, sunUp = 0, count = 0;
  for (let y = 0; y < height; y++) {
    if (bytes[at] !== 2 || bytes[at + 1] !== 2) throw new Error("この HDR の並びは読めません");
    at += 4;
    for (let channel = 0; channel < 4; channel++) for (let x = 0; x < width;) {
      const n = bytes[at++];
      if (n > 128) { row.fill(bytes[at++], channel * width + x, channel * width + x + n - 128); x += n - 128; }
      else { row.set(bytes.subarray(at, at + n), channel * width + x); at += n; x += n; }
    }
    const up = (0.5 - (y + 0.5) / height) * Math.PI, weight = up > 0 ? Math.sin(up) * Math.cos(up) : 0, low = up > 0.03 && up < 0.12;
    for (let x = 0, o = y * width * 4; x < width; x++, o += 4) {
      const scale = power[row[3 * width + x]];
      for (let i = 0; i < 3; i++) {
        color[i] = row[i * width + x] * scale;
        data[o + i] = half(color[i]);
        total[i] += Math.min(color[i], 24) * weight; // 太陽は平行光源に任せるので、頭を切る
        if (low) horizon[i] += color[i];
      }
      data[o + 3] = one;
      if (low) count++;
      if (color[1] > peak) { peak = color[1]; sunU = (x + 0.5) / width; sunUp = up; }
    }
  }
  const cell = ((2 * Math.PI) / width) * (Math.PI / height);
  return { width, height, data, sunU, sunUp, irradiance: total.map((v) => v * cell), horizon: horizon.map((v) => v / count) };
}

async function pixels(url, size) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const image = await createImageBitmap(await response.blob(), { colorSpaceConversion: "none", resizeWidth: size, resizeHeight: size, resizeQuality: "high" });
  const g = new OffscreenCanvas(size, size).getContext("2d", { willReadFrequently: true });
  g.setTransform(1, 0, 0, -1, 0, size); // 行 0 を絵の下端にして、v の増える向きを上にそろえる
  g.drawImage(image, 0, 0);
  image.close();
  return g.getImageData(0, 0, size, size).data;
}

/** 色は、平均で割った倍率にする（塗り色は、街の側で決める）。面の傾きは、横と縦の2つだけを残す。 */
async function layer(diffuse, normal, arm, size) {
  const [color, slant, orm] = await Promise.all([pixels(diffuse, size), pixels(normal, size), pixels(arm, size)]), count = size * size;
  const linear = Float32Array.from({ length: 256 }, (_, v) => (v / 255) ** 2.2), mean = [0, 0, 0];
  for (let i = 0; i < color.length; i += 4) for (let k = 0; k < 3; k++) mean[k] += linear[color[i + k]];
  const tables = mean.map((sum) => Uint8Array.from(linear, (v) => Math.min(255, Math.round(255 * Math.sqrt((v * count) / sum / 4))))); // 4 倍までを、暗い所を細かく
  const tilt = new Uint8Array(count * 2);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 3; k++) color[i * 4 + k] = tables[k][color[i * 4 + k]];
    color[i * 4 + 3] = orm[i * 4 + 1]; // 色の alpha に、写真の粗さ（arm の G）を入れる
    tilt[i * 2] = slant[i * 4];
    tilt[i * 2 + 1] = slant[i * 4 + 1];
  }
  return { color: new Uint8Array(color.buffer), tilt };
}

onmessage = async ({ data: { id, kind, urls, size } }) => {
  try {
    if (kind === "sky") {
      const response = await fetch(urls[0]);
      if (!response.ok) throw new Error(`${urls[0]}: ${response.status}`);
      const made = sky(await response.arrayBuffer());
      postMessage({ id, made }, [made.data.buffer]);
    } else {
      const made = await layer(...urls, size);
      postMessage({ id, made }, [made.color.buffer, made.tilt.buffer]);
    }
  } catch (error) { postMessage({ id, error: String(error) }); }
};
