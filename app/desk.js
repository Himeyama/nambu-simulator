// 運転台の計器画面（左）、懐中時計（中央）、運転情報画面（右）を描いて動かす。
const $ = (selector) => document.querySelector(selector);
const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

/** 中心から角度 a（真上が 0、時計回り）、距離 r の点。 */
const polar = (x, y, a, r) => [x + r * Math.sin((a * Math.PI) / 180), y - r * Math.cos((a * Math.PI) / 180)];
const arc = (x, y, r, from, to) => {
  const [x1, y1] = polar(x, y, from, r), [x2, y2] = polar(x, y, to, r);
  return `M${x1} ${y1}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2} ${y2}`;
};
function ticks(x, y, r, from, to, count, each, long, short) {
  let out = "";
  for (let i = 0; i <= count; i++) {
    const a = from + ((to - from) * i) / count, big = i % each === 0;
    const [x1, y1] = polar(x, y, a, r), [x2, y2] = polar(x, y, a, r - (big ? long : short));
    out += `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="#fff" stroke-width="${big ? 2.2 : 1}"/>`;
  }
  return out;
}

// ---------- 左：計器画面 ----------
const DIAL = { x: 348, y: 230, r: 96, from: -122, to: 122, max: 140 };
const dialAngle = (v) => DIAL.from + (v / DIAL.max) * (DIAL.to - DIAL.from);
const SMALL = [-118, 82]; // 小さいメーターの針の範囲
const TUBE = { top: 158, bottom: 322 };
const tubeY = (v, low, high) => TUBE.bottom - ((v - low) / (high - low)) * (TUBE.bottom - TUBE.top);

const LAMPS = [
  ["closed", "戸閉"], ["power", "力行"], ["ats-brake", "ATS動作"], ["brake", "ブレーキ"], ["regen", "回生"], ["emergency", "非常"],
  ["ats", "ATS-P"], ["near", "駅接近"], ["spot", "停止位置"], ["crossing", "踏切"], ["voice", "放送"], ["terminal", "終点"],
];

function smallMeter(x, id, unit, labels) {
  const y = 68, r = 44;
  let out = `<path d="${arc(x, y, r - 9, ...SMALL)}L${x} ${y}Z" fill="#22352b"/><path d="${arc(x, y, r, ...SMALL)}" stroke="#fff" fill="none"/>`;
  out += ticks(x, y, r, ...SMALL, (labels.length - 1) * 5, 5, 9, 5);
  labels.forEach((label, i) => {
    const [tx, ty] = polar(x, y, SMALL[0] + ((SMALL[1] - SMALL[0]) * i) / (labels.length - 1), r + 10);
    out += `<text x="${tx}" y="${ty + 4}" class="mid s11">${label}</text>`;
  });
  return `${out}<g id="${id}"><path d="M${x - 2} ${y + 6}L${x - 1} ${y - 38}H${x + 1}L${x + 2} ${y + 6}Z" fill="#fff"/></g><text x="${x + 30}" y="${y + 30}" class="s15 b i">${unit}</text>`;
}

function scale(x, low, high, small, big) {
  let out = "";
  for (let v = low; v <= high; v += small) {
    const y = tubeY(v, low, high), major = (v - low) % big === 0;
    out += `<path d="M${x} ${y}h${major ? 12 : 6}" stroke="#fff" stroke-width="${major ? 1.8 : 0.9}"/>`;
    if (major) out += `<text x="${x + 15}" y="${y + 4.5}" class="s12 i">${v}</text>`;
  }
  return out;
}

function gauges(limit) {
  const { x, y, r, from, to, max } = DIAL;
  let out = `<rect width="480" height="340" fill="#535b61"/>`;
  out += smallMeter(54, "volt", "V", [0, 50, 100, 150]) + smallMeter(174, "kilovolt", "kV", [0, 0.5, 1, 1.5, 2]);

  // 表示灯
  out += `<rect x="236" y="6" width="238" height="108" fill="#727b82"/>`;
  LAMPS.forEach(([id, label], i) => {
    const lx = 240 + (i % 6) * 39, ly = i < 6 ? 10 : 62;
    out += `<g class="lamp" id="lamp-${id}"><rect x="${lx}" y="${ly}" width="35" height="48"/><text x="${lx + 17.5}" y="${ly + 24}">${label}</text></g>`;
  });

  // ブレーキの段数
  out += `<g id="steps"><g class="step"><rect x="12" y="150" width="50" height="17"/><text x="37" y="163">非常</text></g>`;
  for (let i = 8; i >= 1; i--) {
    const sy = 173 + (8 - i) * 19;
    out += `<g class="step"><rect x="${14 + (8 - i)}" y="${sy}" width="${46 - (8 - i) * 2}" height="14"/><text x="37" y="${sy + 11.5}">${i}</text></g>`;
  }
  out += `</g>`;

  // ブレーキ圧 (BC) と元空気だめ圧 (MR)
  out += `<text x="92" y="146" class="mid s15 b">BC</text><text x="134" y="146" class="mid s12 i">kPa</text><text x="184" y="146" class="mid s15 b">MR</text><text x="222" y="146" class="mid s12 i">kPa</text>`;
  out += `<path d="M74 158H112L104 322H82Z" fill="#22352b"/><clipPath id="bc-clip"><rect id="bc-level" x="70" y="322" width="50" height="170"/></clipPath><path d="M74 158H112L104 322H82Z" fill="#fff" clip-path="url(#bc-clip)"/><path id="bc-mark" d="M74 -2h42l4 2l-4 2h-42z" fill="#fff"/>`;
  out += scale(116, 0, 800, 50, 200);
  out += `<rect x="175" y="158" width="18" height="164" fill="#22352b"/><rect x="175" y="${tubeY(880, 700, 1000)}" width="18" height="${tubeY(780, 700, 1000) - tubeY(880, 700, 1000)}" fill="#f08d78"/><rect id="mr-mark" x="172" y="-3" width="24" height="6" rx="1" fill="#ff2018"/>`;
  out += scale(197, 700, 1000, 20, 100);

  // 速度計
  out += `<path d="${arc(x, y, r + 8, from + 12, to - 26)}" stroke="#22352b" stroke-width="6" fill="none"/>`;
  out += `<path d="${arc(x, y, r - 11, from, to)}L${x} ${y}Z" fill="#22352b"/><path d="${arc(x, y, 40, from, to)}" stroke="#8b979b" fill="none"/>`;
  out += ticks(x, y, r, from, to, max / 2, 5, 12, 7);
  for (let v = 0; v <= max; v += 20) {
    const [tx, ty] = polar(x, y, dialAngle(v), r - 26), [ax, ay] = polar(x, y, dialAngle(v), 40), [bx, by] = polar(x, y, dialAngle(v), 60);
    out += `<path d="M${ax} ${ay}L${bx} ${by}" stroke="#8b979b"/>`;
    if (v) out += `<text x="${tx}" y="${ty + 5}" class="mid s15">${v}</text>`;
  }
  out += `<path d="M${x} ${y - r - 1}l-5 -11h10z" fill="#d9f08a" id="pattern"/>`;
  out += `<g id="needle"><path d="M${x - 4} ${y + 14}L${x - 3} ${y - 70}L${x} ${y - 88}L${x + 3} ${y - 70}L${x + 4} ${y + 14}Z" fill="#fff"/></g><circle cx="${x}" cy="${y}" r="7" fill="#fff"/>`;
  out += `<g class="lamp" id="lamp-pattern"><rect x="309" y="118" width="78" height="15"/><text x="348" y="125.5" class="flat">パターン接近</text></g>`;
  out += `<text id="speed" x="388" y="326" text-anchor="end" class="b i" font-size="42">0</text><text x="394" y="326" class="s15 b i">km/h</text>`;
  return `<svg viewBox="0 0 480 340" role="img" aria-label="計器画面">${out}</svg>`;
}

// ---------- 中央：懐中時計 ----------
function watch() {
  let out = `<circle cx="50" cy="62" r="47" fill="#c9cf2c"/><path d="M44 2h12v12h-12z" fill="#d8c878"/><circle cx="50" cy="62" r="41" fill="#a5a89a"/><circle cx="50" cy="62" r="38" fill="#fdfdf6"/>`;
  for (let i = 0; i < 60; i++) {
    const [x1, y1] = polar(50, 62, i * 6, 37), [x2, y2] = polar(50, 62, i * 6, i % 5 ? 35 : 33);
    out += `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="#222" stroke-width="${i % 5 ? 0.5 : 1.2}"/>`;
  }
  for (let i = 1; i <= 12; i++) {
    const [x, y] = polar(50, 62, i * 30, 27);
    out += `<text x="${x}" y="${y + 3.4}" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#161616">${i}</text>`;
  }
  out += `<g fill="none" stroke="#111" stroke-linecap="round"><path id="hour" d="M50 65V43" stroke-width="3"/><path id="minute" d="M50 66V32" stroke-width="2"/><path id="second" d="M50 70V29" stroke-width="0.8" stroke="#c22"/></g><circle cx="50" cy="62" r="2.4" fill="#111"/>`;
  return `<svg viewBox="0 0 100 112" role="img" aria-label="時計">${out}</svg>`;
}

// ---------- 右：運転情報画面 ----------
const BAR = { top: 104, bottom: 208 }; // 停止位置までの残り 1000 m 〜 0 m
const LINE = { left: 122, right: 458, y: 176 };
function information(stations, limit) {
  const stop = (i) => LINE.left + ((LINE.right - LINE.left) * i) / (stations.length - 1);
  const reach = Math.min(19, (LINE.right - LINE.left) / (stations.length - 1) / 2); // 駅を押せる幅の半分
  let out = `<rect width="480" height="340" fill="#747b88"/><rect width="480" height="46" fill="#07090a"/><rect y="46" width="480" height="34" fill="#4d5560"/>`;
  out += `<text x="8" y="16" class="s12 green">南武線</text><text id="clock" x="262" y="17" text-anchor="end" class="s17"></text><text id="lcd-speed" x="262" y="30" text-anchor="end" class="s12"></text><text id="kilo" x="262" y="43" text-anchor="end" class="s12"></text>`;
  out += `<text x="472" y="17" text-anchor="end" class="s12">制限 ${limit} km/h</text><text id="limit-now" x="472" y="35" text-anchor="end" class="s12 green"></text>`;
  out += `<text x="10" y="69" class="s17 green b">運転情報</text><text x="118" y="69" class="s15">各駅停車　${stations.at(-1).name} 行</text><rect x="400" y="52" width="70" height="10" fill="#17d6e4"/><rect x="400" y="65" width="70" height="10" fill="#f5dc19"/>`;
  // 残り距離
  out += `<rect y="80" width="98" height="156" fill="#07090a"/><rect x="52" y="${BAR.top}" width="13" height="${BAR.bottom - BAR.top}" fill="#6a45f0"/>`;
  [[1000, BAR.top], [500, (BAR.top + BAR.bottom) / 2], [0, BAR.bottom]].forEach(([v, y]) => (out += `<text x="44" y="${y + 4}" text-anchor="end" class="s12 yellow">${v}</text>`));
  out += `<path id="bar-mark" d="M46 5v-6l7 -6h11l7 6v6z" fill="#fff"/><text x="49" y="95" class="mid s11">停止位置</text><rect x="4" y="216" width="90" height="17" fill="#f5dc19"/><text id="rest" x="49" y="229.5" class="mid s15 b dark"></text>`;
  // 次の駅と路線図
  out += `<text id="next-label" x="110" y="108" class="s12"></text><text id="next" x="164" y="110" class="b" font-size="23"></text>`;
  out += `<path d="M${LINE.left} ${LINE.y}H${LINE.right}" stroke="#fff" stroke-width="1.6"/>`;
  stations.forEach(({ name }, i) => {
    out += `<g class="warp" data-station="${i}" role="button" tabindex="0" aria-label="${name}へ移動"><title>${name}へ移動</title><rect x="${stop(i) - reach}" y="${LINE.y - 16}" width="${reach * 2}" height="76" rx="3"/><circle cx="${stop(i)}" cy="${LINE.y}" r="3" fill="#fff"/><text x="${stop(i)}" y="${LINE.y + 9}" class="stop s12"${name.length > 4 ? ` style="font-size:${50 / name.length}px"` : ""}>${name}</text></g>`;
  });
  out += `<path id="here" d="M-7 -7h7l7 7l-7 7h-7z" fill="#17e4e4" stroke="#07343a" pointer-events="none"/>`;
  // ドア
  out += `<rect y="240" width="480" height="48" fill="#4d5560"/><rect x="8" y="243" width="464" height="42" fill="#0a0c0d"/><text x="18" y="258" class="s12">ドア</text><text id="door-text" x="18" y="277" class="s12"></text>`;
  for (let i = 0; i < 6; i++) {
    const x = 92 + i * 59;
    out += `<rect class="door" x="${x + 12}" y="247" width="32" height="11"/><rect x="${x}" y="263" width="56" height="13" rx="2" fill="#7c868a"/><text x="${x + 28}" y="274" class="mid s12">${6 - i}</text><circle cx="${x + 11}" cy="279" r="2.4" fill="#fff"/><circle cx="${x + 45}" cy="279" r="2.4" fill="#fff"/>`;
  }
  out += `<path d="M450 265l10 5l-10 5z" fill="#fff"/><rect y="288" width="480" height="52" fill="#59616c"/>`;
  out += `<g fill="#0a0c0d"><rect x="286" y="295" width="186" height="18"/><rect x="286" y="316" width="186" height="18"/></g><text x="292" y="308.5" class="s12">実在の建物</text><text id="real" x="466" y="308.5" text-anchor="end" class="s12"></text><text x="292" y="329.5" class="s12">自動生成の建物</text><text id="built" x="466" y="329.5" text-anchor="end" class="s12"></text>`;
  return `<svg viewBox="0 0 480 340" role="group" aria-label="運転情報画面">${out}</svg>`;
}

const text = (id, value) => {
  const el = $(id);
  if (el.textContent !== value) el.textContent = value;
};
const turn = (id, degrees, x, y) => $(id).setAttribute("transform", `rotate(${degrees} ${x} ${y})`);
const move = (id, x, y) => $(id).setAttribute("transform", `translate(${x} ${y})`);

export class Desk {
  /** warp(i): 路線図の駅名が押されたときに呼ぶ。 */
  constructor(stations, limit, warp) {
    Object.assign(this, { stations, limit, bc: 0, mr: 840, filling: false, kv: 1.5 });
    $("#gauges").innerHTML = gauges(limit);
    $("#watch").innerHTML = watch();
    $("#lcd").insertAdjacentHTML("afterbegin", information(stations, limit));
    for (const stop of document.querySelectorAll("#lcd .warp")) {
      stop.onclick = () => warp(Number(stop.dataset.station));
      stop.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); stop.onclick(); } };
    }
    this.steps = [...document.querySelectorAll("#steps .step")];
    this.doors = [...document.querySelectorAll("#lcd .door")];
  }

  /** level: 力行 1〜5、惰行 0、ブレーキ -1〜-8、非常 -9 */
  update(dt, { speed, level, ats, position, next, arrived, doorsOpen, voice, crossing, seconds }) {
    const { stations, limit } = this;
    const station = stations[next], rest = station ? station.at - position : 0;
    const emergency = level === -9;

    // ブレーキ圧は段数に、元空気だめ圧はブレーキで減って空気圧縮機で戻る動きに合わせる
    const wanted = emergency ? 640 : level < 0 ? -level * 62 : 0;
    const before = this.bc;
    this.bc += (wanted - this.bc) * Math.min(1, dt * 4);
    this.mr -= Math.max(0, this.bc - before) * 0.02;
    if (this.mr < 785) this.filling = true;
    if (this.mr > 875) this.filling = false;
    this.mr = clamp(this.mr + (this.filling ? 8 : -0.15) * dt, 700, 1000);
    // 架線電圧は、力行で下がり回生で上がる
    const regen = level < 0 && !emergency && speed > 5;
    const line = 1.5 - (level > 0 && speed > 0 ? level * 0.022 : 0) + (regen ? 0.07 : 0);
    this.kv += (line - this.kv) * Math.min(1, dt * 3);

    turn("#volt", SMALL[0] + (100 / 150) * (SMALL[1] - SMALL[0]), 54, 68);
    turn("#kilovolt", SMALL[0] + (this.kv / 2) * (SMALL[1] - SMALL[0]), 174, 68);
    turn("#needle", dialAngle(speed), DIAL.x, DIAL.y);
    turn("#pattern", dialAngle(Math.min(limit, ats.pattern)), DIAL.x, DIAL.y); // 今出してよい速さ
    const bcY = tubeY(this.bc, 0, 800);
    $("#bc-level").setAttribute("y", bcY);
    move("#bc-mark", 0, bcY);
    move("#mr-mark", 0, tubeY(this.mr, 700, 1000));
    this.steps.forEach((step, i) => step.classList.toggle("on", i === 0 ? emergency : -level >= 9 - i));
    this.steps.forEach((step, i) => step.classList.toggle("top", i > 0 && -level === 9 - i));
    text("#speed", String(Math.round(speed)));
    $("#speed").classList.toggle("over", speed > limit);

    const lamps = {
      closed: !doorsOpen, power: level > 0 && !doorsOpen, "ats-brake": ats.braking, brake: level < 0, regen, emergency,
      ats: true, near: station && !arrived && rest < 500, spot: station && Math.abs(rest) < 5, crossing: Math.abs(crossing) < 150, voice,
      terminal: next >= stations.length - 1, pattern: ats.near || ats.braking,
    };
    for (const [id, on] of Object.entries(lamps)) $(`#lamp-${id}`).classList.toggle("on", Boolean(on));

    // 時計。出発は 10:00:00
    const time = 36000 + seconds;
    turn("#hour", time / 120, 50, 62);
    turn("#minute", (time / 10) % 360, 50, 62);
    turn("#second", Math.floor(time % 60) * 6, 50, 62);
    const two = (n) => String(Math.floor(n) % 60).padStart(2, "0");
    text("#clock", `${Math.floor(time / 3600) % 24}:${two(time / 60)}:${two(time)}`);
    text("#lcd-speed", `${Math.round(speed)}km/h`);
    text("#kilo", `${(Math.max(0, position - stations[0].at) / 1000).toFixed(1)}km`);
    text("#limit-now", ats.braking ? "ATS ブレーキ動作" : ats.near ? "ATS パターン接近" : "ATS 正常");

    const label = arrived ? "停車中" : "つぎは";
    const name = station ? station.name : "終点を過ぎました";
    const left = !station ? "—" : Math.abs(rest) < 100 ? `${rest.toFixed(1)} m` : `${Math.round(rest)} m`;
    text("#next-label", label);
    text("#next", name);
    text("#rest", left);
    text("#brief", `${label} ${name}　停止位置まで ${left}`);
    move("#bar-mark", 0, BAR.bottom - (clamp(rest, 0, 1000) / 1000) * (BAR.bottom - BAR.top));
    const from = stations[Math.max(0, Math.min(next, stations.length) - 1)];
    const along = station && next > 0 ? clamp((position - from.at) / (station.at - from.at), 0, 1) : 0;
    move("#here", LINE.left + ((LINE.right - LINE.left) * Math.min(Math.max(0, next - 1 + along), stations.length - 1)) / (stations.length - 1), LINE.y);
    text("#door-text", doorsOpen ? "開" : "閉");
    for (const door of this.doors) door.classList.toggle("open", doorsOpen);
  }

  count(real, made) {
    text("#real", `${real.toLocaleString()} 棟`);
    text("#built", `${made.toLocaleString()} 棟`);
  }
}
