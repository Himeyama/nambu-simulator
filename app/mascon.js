// USB でつないだズイキのワンハンドルマスコン（Nintendo Switch 用）を、ブラウザの Gamepad API で読む。
// 段ごとの値は https://traincontrollerdb.marcriera.cat/hardware/zkns001 による。途中の値は出ない。
const LEVER = [0x00, 0x05, 0x13, 0x20, 0x2e, 0x3c, 0x49, 0x57, 0x65, 0x80, 0x9f, 0xb7, 0xce, 0xe6, 0xff]; // 非常, B8〜B1, N, P1〜P5
// ボタンの番号。ブラウザが標準の並びに直して渡すときは番号が変わる
const BUTTONS = {
  raw: { y: 0, b: 1, a: 2, x: 3, minus: 8, plus: 9 },
  standard: { b: 0, a: 1, y: 2, x: 3, minus: 8, plus: 9 },
};
const isMascon = (id) => /mascon/i.test(id) || /33dd\D+000[2-5]\b/i.test(id) || /0f0d\D+00c1\b/i.test(id);

export class Mascon {
  constructor() {
    this.connected = false;
    this.lever = null;
    this.held = new Set();
  }

  /** 毎フレーム呼ぶ。変わったことだけを { connected, disconnected, lever, pressed, released } で返す。 */
  poll() {
    const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected && isMascon(p.id));
    const news = { pressed: [], released: [] };
    if (!pad) {
      if (this.connected) {
        news.disconnected = true;
        news.released = [...this.held];
        this.connected = false;
        this.lever = null;
        this.held.clear();
      }
      return news;
    }
    if (!this.connected) this.connected = news.connected = true;

    const value = ((pad.axes[1] + 1) / 2) * 255;
    let lever = 0;
    LEVER.forEach((v, i) => { if (Math.abs(v - value) < Math.abs(LEVER[lever] - value)) lever = i; });
    if (lever !== this.lever) news.lever = this.lever = lever;

    for (const [name, index] of Object.entries(BUTTONS[pad.mapping === "standard" ? "standard" : "raw"])) {
      const down = Boolean(pad.buttons[index]?.pressed);
      if (down === this.held.has(name)) continue;
      if (down) this.held.add(name);
      else this.held.delete(name);
      news[down ? "pressed" : "released"].push(name);
    }
    return news;
  }
}
