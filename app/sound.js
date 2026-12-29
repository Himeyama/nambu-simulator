// 電車の音をブラウザ内で合成する。発車メロディーだけは音源ファイルを使う。
const TOUCH = new URL("sounds/ic-touch.mp3?v=1", import.meta.url); // IC カードを当てた音。scripts/build_touch.py が、実際の音を測った MIDI から作る
const MELODIES = { odakyu: null, keikyu: null, nambu: new URL("../train-nambu-v0.2.2.mp3?v=1", import.meta.url), yokosuka: new URL("../train-yokosuka-v1.0.0.mp3?v=1", import.meta.url) }; // 路線ごとの発車メロディー。書いていない路線は南武線のものを流し、null の路線では流さない

/** 音量を別々に変えられる音の種類。値は [表示名, 最大の倍率]。1 が標準。読み上げはブラウザの上限が 1 */
export const CHANNELS = { melody: ["発車メロディー", 2], speech: ["案内放送", 1], door: ["ドア", 2], run: ["走行音", 2], crossing: ["踏切", 2], horn: ["警笛", 2], cab: ["ATS・ハンドル", 2], gate: ["改札機", 2] };
const BELL_PACE = 0.46; // 踏切の鐘の間隔 (秒)

// 踏切の鐘1打の成分 [高さ (Hz), 強さ, 響く秒数]。近い高さの2音のうなりと、整数倍からずれた倍音で金属らしくする
const GONG = [[700, 0.5, 0.62], [747, 0.42, 0.56], [1408, 0.2, 0.34], [1506, 0.17, 0.3], [1935, 0.2, 0.24], [2068, 0.14, 0.2], [3790, 0.09, 0.1], [4120, 0.06, 0.08]];

const RAIL = 25; // レール1本の長さ (m)。継ぎ目ごとに「ガタン」と鳴る
// 先頭から各車軸までの距離 (m)。後ろの車両ほど小さく聞こえるので3両分だけ扱う
const AXLES = [0, 20, 40].flatMap((car) => [2.15, 4.25, 16.15, 18.25].map((d) => car + d));

/** 路線 id の駅で、発車メロディーを流すか。 */
export const hasMelody = (id) => MELODIES[id] !== null;

export class Sound {
  constructor() {
    this.on = false;
    this.levels = Object.fromEntries(Object.keys(CHANNELS).map((name) => [name, 1]));
  }

  /** 音の種類ごとの音量を変える。音を出し始める前に呼んでもよい。 */
  setLevel(name, level) {
    this.levels[name] = level;
    this.bus?.[name].gain.setTargetAtTime(level, this.ctx.currentTime, 0.02);
  }

  async set(on) {
    this.on = on;
    if (on && !this.ctx) this.start();
    await this.sync();
  }

  async sync() {
    if (!this.ctx) return;
    if (this.on && !document.hidden) await this.ctx.resume();
    else {
      window.speechSynthesis?.cancel();
      await this.ctx.suspend(); // 裏に回ったタブでも止める
    }
  }

  start() {
    const ctx = (this.ctx = new AudioContext());
    this.out = ctx.createGain();
    this.out.gain.value = 0.7;
    this.limiter = ctx.createDynamicsCompressor();
    this.out.connect(this.limiter).connect(ctx.destination);
    this.bus = {};
    this.away = {};
    for (const name of Object.keys(CHANNELS)) {
      this.bus[name] = ctx.createGain();
      this.bus[name].gain.value = this.levels[name];
      this.away[name] = ctx.createGain(); // 歩いているときの、音の出る所からの遠さ
      this.bus[name].connect(this.away[name]).connect(this.out);
    }
    this.own = ctx.createGain(); // 自分の電車の走る音
    this.own.connect(this.bus.run);
    const aside = (out) => { const pan = ctx.createStereoPanner(); pan.connect(out); return pan; };
    this.pans = { passing: aside(this.bus.run), street: aside(this.bus.run), crossing: aside(this.bus.crossing) }; // 音のする向き

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    // 走行音（低いうなり）と風の音
    this.roll = this.hiss("lowpass", 180);
    this.wind = this.hiss("bandpass", 900);
    this.passing = this.hiss("lowpass", 700, this.pans.passing); // すれ違う列車
    this.street = this.hiss("bandpass", 480, this.pans.street); // 街を走る車
    // 床下機器の音
    this.hum = this.voice("triangle", 100, 300);
    this.hum.gain.gain.value = 0.02;
    // モーターとインバーター
    this.motor = this.voice("sawtooth", 60, 1400);
    this.gear = this.voice("sine", 200, 6000);
    this.carrier = this.voice("square", 525, 800); // 低い音だけを残し、高い倍音は通さない
    this.squeal = this.voice("sine", 2300, 6000);

    // スクーターのエンジン。電車から離れても聞こえるように、別に出す
    this.engine = this.voice("sawtooth", 45, 420, this.bus.run);
    this.exhaust = this.voice("square", 22, 260, this.bus.run);

    this.melodies = {};
    this.bellAt = 0;
    document.addEventListener("visibilitychange", () => this.sync());
  }

  hiss(type, frequency, out = this.own) {
    const source = this.ctx.createBufferSource();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    source.buffer = this.noise;
    source.loop = true;
    filter.type = type;
    filter.frequency.value = frequency;
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(out);
    source.start();
    return { filter, gain };
  }

  voice(type, frequency, cutoff, out = this.own) {
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = frequency;
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    gain.gain.value = 0;
    osc.connect(filter).connect(gain).connect(out);
    osc.start();
    return { osc, gain };
  }

  burst(out, at, gain, length, type, frequency, q = 1) {
    const source = this.ctx.createBufferSource();
    const filter = this.ctx.createBiquadFilter();
    const amp = this.ctx.createGain();
    source.buffer = this.noise;
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    amp.gain.setValueAtTime(gain, at);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(filter).connect(amp).connect(out);
    source.start(at, Math.random() * 2);
    source.stop(at + length);
  }

  ring(out, at, frequency, gain, length) {
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.frequency.value = frequency;
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(gain, at + 0.006);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(amp).connect(out);
    osc.start(at);
    osc.stop(at + length);
  }

  /**
   * 毎フレーム呼ぶ。crossing は最寄りの踏切までの距離 (m)。scooter は、乗っているスクーターの速さ (m/s)。
   * ears は、電車を降りて歩いているときの、人の周りの聞こえ方。near は種類ごとの大きさ、street は車の音の大きさ、pans は音のする向き（右が 1）。
   */
  update({ speed, force, position, moved, dt, crossing, passing = 0, ears = null, scooter = null }) {
    this.speech = ears ? ears.near.speech : 1;
    if (!this.on || this.ctx?.state !== "running") return;
    const now = this.ctx.currentTime;
    const ease = (param, value, time = 0.06) => param.setTargetAtTime(value, now, time);
    const pace = Math.min(1, speed / 100);
    for (const name of Object.keys(CHANNELS)) ease(this.away[name].gain, ears && name !== "run" && name !== "crossing" && name !== "gate" ? ears.near[name] : 1, 0.15);
    ease(this.own.gain, ears ? ears.near.run : 1, 0.15);
    ease(this.street.gain.gain, ears ? ears.street * 0.5 : 0, 0.2);
    for (const [name, pan] of Object.entries(this.pans)) ease(pan.pan, ears?.pans[name] ?? 0, 0.1);

    const revs = 48 + Math.abs(scooter ?? 0) * 7.5;
    ease(this.engine.osc.frequency, revs, 0.12);
    ease(this.exhaust.osc.frequency, revs / 2, 0.12);
    ease(this.engine.gain.gain, scooter === null ? 0 : 0.045 + Math.min(1, Math.abs(scooter) / 14) * 0.05, 0.1);
    ease(this.exhaust.gain.gain, scooter === null ? 0 : 0.05, 0.1);

    ease(this.roll.gain.gain, 0.5 * pace ** 0.8);
    ease(this.roll.filter.frequency, 120 + speed * 3.2);
    ease(this.wind.gain.gain, 0.05 * pace ** 2);
    ease(this.passing.gain.gain, 0.42 * passing, 0.09);
    ease(this.passing.filter.frequency, 350 + 1100 * passing);

    // 力行と回生ブレーキのときだけモーターが鳴る。ごく低速では空気ブレーキに切り替わる
    const effort = speed < 0.3 && force <= 0 ? 0 : Math.min(1, Math.abs(force) / 2.6) * (force < 0 ? Math.min(1, Math.max(0, speed - 4) / 6) : 1);
    ease(this.motor.osc.frequency, 38 + speed * 5.6);
    ease(this.motor.gain.gain, effort * 0.05);
    ease(this.gear.osc.frequency, 60 + speed * 21);
    ease(this.gear.gain.gain, speed < 1 ? 0 : (0.008 + effort * 0.03) * Math.min(1, speed / 20));
    // 低速では一定の高さで鳴り、途中から速度につれて上がって消えていく
    const pitch = speed < 22 ? 525 : 525 + (speed - 22) * 7;
    const fade = Math.max(0, 1 - Math.max(0, speed - 22) / 40);
    ease(this.carrier.osc.frequency, pitch);
    ease(this.carrier.gain.gain, effort * fade * 0.016);

    ease(this.squeal.osc.frequency, 2150 + speed * 18);
    ease(this.squeal.gain.gain, force < -0.6 && speed > 0.5 && speed < 9 ? 0.007 : 0);

    // 継ぎ目の音。車軸が継ぎ目を踏んだ瞬間に合わせて鳴らす
    if (moved > 0) for (const axle of AXLES) {
      const to = (position - axle) / RAIL, from = (position - moved - axle) / RAIL;
      if (Math.floor(to) === Math.floor(from)) continue;
      const at = now + 0.02 + ((Math.floor(to) - from) / (to - from)) * dt;
      const loud = (0.25 + 0.75 * pace) * Math.min(1, speed / 6) / (1 + axle / 9);
      this.burst(this.own, at, 1.1 * loud, 0.11, "bandpass", 150, 1.2);
      this.burst(this.own, at, 0.22 * loud, 0.05, "bandpass", 1150, 2);
      this.ring(this.own, at, 74, 0.4 * loud, 0.1);
    }

    // 踏切。近づくと高く、過ぎると低く聞こえる
    if (Math.abs(crossing) < 160) {
      this.bellAt = Math.max(this.bellAt, now);
      while (this.bellAt < now + 0.1) {
        const shift = 340 / (340 - Math.sign(crossing) * (ears ? 0 : speed / 3.6));
        const loud = 0.24 / (1 + (crossing / 24) ** 2);
        this.gong(this.bellAt, shift, loud, Math.abs(crossing));
        this.bellAt += BELL_PACE;
      }
    }

  }

  /** 踏切の鐘を1打。遠いほど高い成分が減って、こもって聞こえる。 */
  gong(at, shift, loud, distance) {
    const far = this.ctx.createBiquadFilter();
    far.type = "lowpass";
    far.frequency.value = 900 + 6500 / (1 + distance / 35);
    far.connect(this.pans.crossing);
    // 直接の音と、まわりの建物からはね返る小さな音
    for (const [wait, level] of [[0, 1], [0.085, 0.16], [0.15, 0.08]]) {
      for (const [frequency, gain, length] of GONG) this.ring(far, at + wait, frequency * shift, loud * gain * level, length);
    }
    this.burst(far, at, loud * 0.5, 0.018, "bandpass", 3200, 1.2); // 打つ瞬間の「カッ」
  }

  get ready() { return this.on && this.ctx?.state === "running"; }

  /** 空気の抜ける「プシュー」。ドアの開閉とブレーキに使う。 */
  hissOut(delay = 0, shut = 0.75) {
    if (!this.ready) return;
    const at = this.ctx.currentTime + delay;
    this.burst(this.bus.door, at, 0.2, 0.9, "highpass", 2600);
    this.burst(this.bus.door, at + shut, 0.35, 0.12, "bandpass", 220, 1.5); // ドアが当たる音
  }

  /** ドアが開く音。「プシュー」、戸の滑る音、開ききる音に「キンコン」を重ねる。 */
  doorOpen() {
    if (!this.ready) return;
    const at = this.ctx.currentTime + 0.3;
    this.burst(this.bus.door, at, 0.38, 0.7, "highpass", 2200);
    this.burst(this.bus.door, at + 0.35, 0.3, 0.8, "bandpass", 420, 0.8);
    this.burst(this.bus.door, at + 1.1, 0.5, 0.14, "bandpass", 170, 1.5);
    this.doorChime(3, 0.45);
  }

  /** ドアの開閉に合わせた「キンコン」を times 回。 */
  doorChime(times, delay = 0) {
    if (!this.ready) return;
    for (let i = 0; i < times; i++) {
      const at = this.ctx.currentTime + 0.05 + delay + i * 0.78;
      for (const [wait, frequency] of [[0, 1319], [0.36, 1047]]) {
        this.ring(this.bus.door, at + wait, frequency, 0.15, 0.65);
        this.ring(this.bus.door, at + wait, frequency * 2.01, 0.04, 0.35);
      }
    }
  }

  /** 警笛を鳴らし始める。hornOff まで鳴り続ける。 */
  hornOn() {
    if (!this.ready || this.horn) return;
    const at = this.ctx.currentTime + 0.01;
    const filter = this.ctx.createBiquadFilter();
    const amp = this.ctx.createGain();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(700, at);
    filter.frequency.linearRampToValueAtTime(2600, at + 0.12); // 空気が満ちるにつれて明るくなる
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(0.3, at + 0.07);
    filter.connect(amp).connect(this.bus.horn);
    // 高さの違う2本のラッパ。わずかにずらした音を重ねて厚みを出す
    const pipes = [311, 312.6, 370, 371.7].map((frequency) => {
      const osc = this.ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(frequency * 0.95, at);
      osc.frequency.linearRampToValueAtTime(frequency, at + 0.1);
      osc.connect(filter);
      osc.start(at);
      return osc;
    });
    this.horn = { amp, pipes, at };
  }

  /** 警笛を止める。軽く押しただけでも「プァン」と聞こえる長さは鳴らす。 */
  hornOff() {
    if (!this.horn) return;
    const { amp, pipes, at } = this.horn;
    this.horn = null;
    const end = Math.max(this.ctx.currentTime, at + 0.35);
    amp.gain.setTargetAtTime(0, end, 0.07);
    for (const osc of pipes) osc.stop(end + 0.6);
  }

  /** ATS のベル。「チン」を count 回。 */
  bell(count = 1) {
    if (!this.ready) return;
    for (let i = 0; i < count; i++) {
      const at = this.ctx.currentTime + 0.02 + i * 0.28;
      for (const [frequency, loud, length] of [[2093, 0.17, 0.9], [3520, 0.08, 0.5], [5274, 0.04, 0.25]]) this.ring(this.bus.cab, at, frequency, loud, length);
    }
  }

  /** 改札機に IC カードを当てたときの「ピピッ」。通れないときは、低く「ブー」。 */
  tap(pass) {
    if (!this.ready) return;
    const at = this.ctx.currentTime + 0.01;
    if (pass) {
      this.touch ??= this.fetchMelody(TOUCH);
      this.touch.then((buffer) => {
        if (!buffer) return;
        const source = this.ctx.createBufferSource(), amp = this.ctx.createGain();
        Object.assign(source, { buffer });
        amp.gain.value = 0.3;
        source.connect(amp).connect(this.bus.gate);
        source.start();
      });
      this.burst(this.bus.gate, at + 0.04, 0.12, 0.13, "bandpass", 620, 1.5); // 扉の動く音
      return;
    }
    for (const [wait, length, frequency] of [[0, 0.5, 392]]) for (const [times, loud] of [[1, 0.2], [2, 0.08], [3, 0.06]]) {
      const osc = this.ctx.createOscillator(), amp = this.ctx.createGain(), t = at + wait;
      osc.frequency.value = frequency * times;
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(loud, t + 0.004);
      amp.gain.setValueAtTime(loud, t + length - 0.012);
      amp.gain.linearRampToValueAtTime(0, t + length);
      osc.connect(amp).connect(this.bus.gate);
      osc.start(t);
      osc.stop(t + length + 0.01);
    }
  }

  /** マスコンのノッチが切り替わる「ガチャッ」。 */
  clack(heavy) {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    // 一度に何段も動かしたときは、少しずつずらして「ガチャガチャ」と聞かせる
    const at = (this.clackAt = Math.max(now, (this.clackAt ?? 0) + 0.045));
    if (at > now + 0.6) return;
    const loud = heavy ? 1.5 : 1;
    this.burst(this.bus.cab, at, 0.4 * loud, 0.03, "bandpass", 2300 + Math.random() * 500, 2.5);
    this.burst(this.bus.cab, at + 0.022, 0.5 * loud, 0.05, "bandpass", 760 + Math.random() * 120, 3);
    this.ring(this.bus.cab, at + 0.022, 185, 0.12 * loud, 0.06);
  }

  /** 車内や駅の案内を、ブラウザの読み上げ機能で話す。 */
  speak(text, urgent = false) {
    if (!this.on || !("speechSynthesis" in window)) return;
    if ((this.speech ?? 1) < 0.06) return; // 歩いていて、案内の聞こえない所にいる
    if (urgent) speechSynthesis.cancel(); // 急ぎの案内は割り込む
    const speech = new SpeechSynthesisUtterance(text);
    speech.lang = "ja-JP";
    speech.voice = speechSynthesis.getVoices().find((v) => v.lang.replace("_", "-") === "ja-JP") ?? null;
    speech.rate = 0.98;
    speech.volume = Math.min(1, this.levels.speech * (this.speech ?? 1));
    speechSynthesis.speak(speech);
  }

  /** 路線 id の発車メロディーを読み込む。2回目からは、読み込んだものを返す。 */
  loadMelody(id) {
    if (!this.ready || !hasMelody(id)) return null;
    const url = MELODIES[id] ?? MELODIES.nambu;
    return (this.melodies[url] ??= this.fetchMelody(url));
  }
  /** 失敗したら null。 */
  async fetchMelody(url) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${url}: ${response.status}`);
      return await this.ctx.decodeAudioData(await response.arrayBuffer());
    } catch (error) {
      console.error("音を読み込めませんでした", error);
      return null;
    }
  }

  /** 案内を読み上げている最中か。 */
  get speaking() {
    const speech = window.speechSynthesis;
    return Boolean(speech?.speaking || speech?.pending);
  }

  stopMelody() {
    const melody = this.melody;
    if (!melody) return;
    this.melody = null;
    if (!melody.sources) return; // まだ読み込み中
    const now = this.ctx.currentTime;
    melody.out.gain.setTargetAtTime(0, now, 0.12);
    for (const source of melody.sources) source.stop(now + 0.8);
  }

  /** 路線 id の発車メロディーを times 回続けて流す。流し終えると this.melody が null に戻る。 */
  async playMelody(id, times = 1) {
    if (!this.ready) return;
    this.stopMelody();
    const melody = (this.melody = {});
    const buffer = await this.loadMelody(id);
    if (this.melody !== melody) return; // 読み込みを待つ間に切り上げられた
    if (!buffer) return void (this.melody = null);
    melody.out = this.ctx.createGain();
    melody.out.gain.value = 0.4;
    melody.out.connect(this.bus.melody);
    const start = this.ctx.currentTime + 0.1;
    melody.sources = Array.from({ length: times }, (_, i) => {
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(melody.out);
      source.start(start + i * buffer.duration);
      return source;
    });
    melody.sources.at(-1).onended = () => { if (this.melody === melody) this.melody = null; };
  }
}
