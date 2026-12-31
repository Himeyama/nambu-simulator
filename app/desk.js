// 運転台の計器画面（左）、懐中時計（中央）、運転情報画面（右）を描いて動かす。
import { NUMERALS } from "./numerals.js?v=90";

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
// 目盛りの細かさ。[最大, 1目盛り, 太い目盛りの間隔, 数字の間隔] (km/h)
const SCALES = { normal: [140, 2, 10, 20], shinkansen: [320, 10, 40, 40], linear: [550, 10, 50, 100] };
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

/** 速度計の目盛りと数字。 */
function dial([max, minor, major, label]) {
  const { x, y, r, from, to } = DIAL;
  DIAL.max = max;
  let out = ticks(x, y, r, from, to, max / minor, major / minor, 12, 7);
  for (let v = 0; v <= max; v += label) {
    const [tx, ty] = polar(x, y, dialAngle(v), r - 26), [ax, ay] = polar(x, y, dialAngle(v), 40), [bx, by] = polar(x, y, dialAngle(v), 60);
    out += `<path d="M${ax} ${ay}L${bx} ${by}" stroke="#8b979b"/>`;
    if (v) out += `<text x="${tx}" y="${ty + 5}" class="mid s15">${v}</text>`;
  }
  return out;
}

function gauges(limit) {
  const { x, y, r, from, to } = DIAL;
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
  out += `<g id="dial">${dial(SCALES.normal)}</g>`;
  out += `<path d="M${x} ${y - r - 1}l-5 -11h10z" fill="#d9f08a" id="pattern"/>`;
  out += `<g id="needle"><path d="M${x - 4} ${y + 14}L${x - 3} ${y - 70}L${x} ${y - 88}L${x + 3} ${y - 70}L${x + 4} ${y + 14}Z" fill="#fff"/></g><circle cx="${x}" cy="${y}" r="7" fill="#fff"/>`;
  out += `<g class="lamp" id="lamp-pattern"><rect x="309" y="118" width="78" height="15"/><text x="348" y="125.5" class="flat">パターン接近</text></g>`;
  out += `<text id="speed" x="388" y="326" text-anchor="end" class="b i" font-size="42">0</text><text x="394" y="326" class="s15 b i">km/h</text>`;
  return `<svg viewBox="0 0 480 340" role="img" aria-label="計器画面">${out}</svg>`;
}

// ---------- 中央：懐中時計 ----------
/** 銀色のケースと、飾り数字の文字盤。寸法は写真から測った値で、分の目盛りの外側が半径 200。 */
function watch() {
  const steel = (id, stops, line = 'x2="1" y2="1"') => `<linearGradient id="${id}" ${line}>${stops.map(([at, color]) => `<stop offset="${at}" stop-color="${color}"/>`).join("")}</linearGradient>`;
  let out = `<defs>${steel("case", [[0, "#f4f7f9"], [0.22, "#aab4bb"], [0.4, "#fff"], [0.62, "#8f9aa3"], [0.8, "#e9eef1"], [1, "#59636b"]])}${steel("rim", [[0, "#6d7880"], [0.3, "#eef2f4"], [0.55, "#a7b2ba"], [0.75, "#fff"], [1, "#c3ccd2"]])}${steel("stem", [[0, "#5d676e"], [0.25, "#f6f8f9"], [0.5, "#aeb8be"], [0.75, "#fff"], [1, "#4d565c"]], 'x2="1"')}</defs>`;
  out += `<circle cy="-372" r="95" fill="none" stroke="#59636b" stroke-width="19"/><circle cy="-372" r="95" fill="none" stroke="url(#case)" stroke-width="14"/>`; // ひもを通す輪
  out += `<path d="M-25 -262V-312H25V-262Z" fill="url(#stem)"/><rect x="-32" y="-372" width="64" height="60" rx="9" fill="url(#stem)"/><path d="${[-22, -11, 0, 11, 22].map((x) => `M${x} -367V-317`).join("")}" stroke="#4d565c" stroke-width="3"/>`; // りゅうず
  out += `<circle r="255" fill="#4b545b"/><circle r="252" fill="url(#case)"/><circle r="236" fill="url(#rim)"/><circle r="217" fill="#87929a"/><circle r="213" fill="#fdfdfc"/>`;
  for (let i = 0; i < 60; i++) {
    const [x1, y1] = polar(0, 0, i * 6, 200), [x2, y2] = polar(0, 0, i * 6, 190);
    out += `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="#1c2526" stroke-width="${i % 5 ? 2.2 : 6.5}"/>`;
  }
  out += `<path d="${NUMERALS}" fill="#1c2526" fill-rule="evenodd"/><g fill="#141c1d">`;
  out += `<path id="hour" d="M-5 0L-6 -58C-7 -72 -19 -76 -18 -92C-17 -108 -5 -120 0 -154C5 -120 17 -108 18 -92C19 -76 7 -72 6 -58L5 0Z"/>`;
  out += `<path id="minute" d="M-5 0L-4 -72C-5 -88 -11 -98 -10 -114C-9 -132 -3 -150 0 -192C3 -150 9 -132 10 -114C11 -98 5 -88 4 -72L5 0Z"/>`;
  out += `<g id="second"><path d="M-3.5 77L-1 -178H1L3.5 77Z"/><circle cy="86" r="9.5" fill="none" stroke="#141c1d" stroke-width="5"/></g><circle r="17"/></g><circle r="5" fill="#8d989f"/>`;
  return `<svg viewBox="-260 -482 520 742" role="img" aria-label="時計">${out}</svg>`;
}

// ---------- 右：運転情報画面 ----------
const LINE = { left: 124, right: 416, y: 160 };
const NUMBERS = ["1000F", "1001F"]; // この列車と、次の行路の列車番号（架空）
// 編成の両数と、行路番号の頭の字。モーターの付いた車両 motors は車輪を塗りつぶし、力行中は水色、回生中は黄色に光る
const NAMBU = { cars: 6, motors: [2, 3, 4, 5], pantographs: [2, 4], code: "南武" };
export const START = 36000; // 出発は 10:00:00
const SLACK = 5; // 駅の間ごとの余裕 (秒)

/** 駅の間 length (m) を、P5 で加速して top (km/h) で走り、B5 ほどで止まるときの秒数。 */
function running(length, top) {
  const stop = 2.6, dt = 0.1; // km/h、km/h/s、秒
  let v = 0, s = 0, time = 0;
  while (s < length - (v * v) / (2 * stop) / 3.6) {
    v = Math.min(top, v + 2.6 * Math.min(1, 42 / Math.max(v, 1)) * dt);
    s += (v / 3.6) * dt;
    time += dt;
  }
  return time + v / stop;
}

/** 各駅の着・発の時刻（0 時からの秒数）。停車は 30 秒で見込む。 */
function timetable(stations, limit) {
  let time = START;
  return stations.map(({ at }, i) => {
    if (i) time += Math.round((running(at - stations[i - 1].at, limit - 5) + SLACK) / 5) * 5;
    const arrive = time;
    time += 30;
    return { arrive, leave: time };
  });
}
const two = (n) => String(Math.floor(n) % 60).padStart(2, "0");
const minutes = (time) => `${Math.floor(time / 3600) % 24}:${two(time / 60)}`;
/** 秒まで入れた時刻。 */
export const clockText = (time) => `${minutes(time)}:${two(time)}`;
/** 秒を小さく右上に添えた時刻。 */
const raised = (time, size, id = "") => `<tspan dy="${-size * 0.35}" font-size="${size * 0.62}"${id}>${two(time)}</tspan>`;

function information(stations, limit, plan, way, { cars, motors, pantographs, code }) {
  const stop = (i) => LINE.left + ((LINE.right - LINE.left) * i) / (stations.length - 1);
  const reach = (LINE.right - LINE.left) / Math.max(6, stations.length - 1) / 2; // 駅を押せる幅の半分
  const wide = (x, y, scale, size, content, kind = "") => `<text transform="translate(${x} ${y}) scale(${scale} 1)" font-size="${size}" class="${kind}">${content}</text>`;
  // 上の段：時計・速度・走った距離
  let out = `<rect width="480" height="340" fill="#4b5966"/><rect width="480" height="46" fill="#07090a"/>`;
  out += `<text x="8" y="13" class="s11 green">ﾂｳｺｸ ｼﾞｮｳﾎｳ</text><path d="M134 3V44M250 3V44" stroke="#3b4a5c"/>`;
  out += `<text id="clock" x="246" y="17" text-anchor="end" class="s17"></text><text id="lcd-speed" x="246" y="30" text-anchor="end" class="s12"></text><text id="kilo" x="246" y="43" text-anchor="end" class="s12"></text>`;
  out += `<rect x="312" y="6" width="160" height="16" fill="#20302e"/><rect x="312" y="26" width="160" height="16" fill="#20302e"/><text id="limit-now" x="392" y="18.5" class="mid s12 green"></text>`;
  // 見出しと列車番号
  out += `<text x="8" y="57" class="s11">D01AB</text>${wide(52, 58, 1.5, 13, "運転情報", "green b")}`;
  out += `<text x="16" y="71" class="s12">列車番号</text>${wide(92, 72, 1.9, 13.5, NUMBERS[0], "green")}<text x="16" y="85" class="s12">行路番号</text><text x="76" y="85" class="s12">${code}8981行路</text>`;
  out += `<text x="304" y="58" class="s12 cyan">${NUMBERS[0]}</text><text x="304" y="71" class="s12">無線　03ch</text><text id="limit-set" x="304" y="84" class="s12">運転速度　${limit}km/h</text>`;
  out += `<text x="376" y="58" class="s12">P列番</text><rect x="412" y="47.5" width="62" height="14" fill="#7fe9f2"/><text x="443" y="58.5" class="mid s12 dark">設定完了</text>`;
  // 駅と時刻
  out += `<rect x="40" y="90" width="440" height="95" fill="#66747f"/>`;
  out += `<text id="next-label" x="46" y="135" class="s12"></text><text x="46" y="153" class="s15"><tspan id="due"></tspan>${raised(0, 15, ' id="due-second"')}</text><text id="next" x="46" y="170" class="s12"></text>`;
  out += `<path id="ahead" stroke="#fff" stroke-width="1.8"/>`;
  stations.forEach(({ name }, i) => {
    const time = plan[i][i ? "arrive" : "leave"];
    out += `<g class="warp" data-station="${i}" role="button" tabindex="0" aria-label="${name}へ移動"><title>${name}へ移動</title><rect x="${stop(i) - reach}" y="92" width="${reach * 2}" height="91" rx="2"/><text x="${stop(i)}" y="96" class="stop s11">${name}</text><text x="${stop(i) - 9}" y="179" font-size="11">${two(time / 60)}${raised(time, 11)}</text></g>`;
  });
  out += `<path id="here" d="M-5 -5.5h6l6 5.5l-6 5.5h-6z" fill="#58f08c" pointer-events="none"/>`;
  const end = plan.at(-1).arrive;
  out += `<text x="430" y="153" class="s15">${minutes(end)}${raised(end, 15)}</text><text x="452" y="170" class="mid s12">${stations.at(-1).name}</text>`;
  // 次の行路
  out += `<rect x="300" y="188" width="180" height="29" fill="#07090a"/><text x="304" y="199" class="s11">次行路</text><text x="318" y="213" class="s15">${NUMBERS[1]}</text><text x="396" y="213" class="s15">${minutes(Math.ceil((end + 300) / 60) * 60)}</text><text x="454" y="213" class="s12">発</text>`;
  // ドアと編成
  out += `<rect x="8" y="220" width="464" height="46" fill="#07090a"/><text x="16" y="235" class="s12">ドア</text>`;
  const w = 348 / cars, wheels = cars > 8 ? [w * 0.2, w * 0.8] : [7, 14, 44, 51];
  for (let i = 0; i < cars; i++) {
    const x = 84 + i * w, number = way > 0 ? cars - i : i + 1, motor = motors.includes(number);
    const body = i === 0 ? `M${x} 260V252L${x + 7} 245H${x + w}V260Z` : i === cars - 1 ? `M${x} 245H${x + w - 7}L${x + w} 252V260H${x}Z` : `M${x} 245h${w}v15h${-w}z`;
    out += `<g class="door"><rect x="${x + w / 2 - 12}" y="224" width="24" height="15"/><text x="${x + w / 2}" y="236" class="mid s12">閉</text></g>`;
    out += `<g class="car${motor ? " motor" : ""}"><path d="${body}"/><text x="${x + w / 2}" y="257" class="mid s12">${number}</text></g>${wheels.map((dx) => `<circle cx="${x + dx}" cy="262" r="2" fill="${motor ? "#fff" : "#07090a"}" stroke="#fff" stroke-width="0.8"/>`).join("")}`;
    if (pantographs.includes(number)) out += `<path d="M${x + w - 12 + (cars > 8 ? 7 : 0)} 237l5 3.5l-5 3.5" stroke="#fff" stroke-width="1.2" fill="none"/>`; // パンタグラフのある車両
  }
  out += `<path d="M436 251h8v-4l8 6.5l-8 6.5v-4h-8z" fill="#fff"/>`;
  // 路線の設定
  out += `<text x="8" y="282" class="s12 green">路線強制選択SW状態：<tspan class="white">定位</tspan></text>`;
  for (const [x, width, label] of [[330, 74, "列車選別"], [408, 64, "設　定"]]) out += `<rect x="${x}" y="269" width="${width}" height="17" fill="#2f5c93" stroke="#a9c0da"/><text x="${x + width / 2}" y="282" class="mid s12">${label}</text>`;
  // 下の段
  out += `<rect y="288" width="480" height="52" fill="#59616c"/>`;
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
  /** stations は進む順の駅、way は向き。warp(i): 路線図の駅名が押されたときに呼ぶ。向きや路線を変えたら作り直す。train は編成。 */
  constructor(stations, limit, warp, way = 1, train = NAMBU) {
    Object.assign(this, { stations, limit, plan: timetable(stations, limit), bc: 0, mr: 840, filling: false, kv: 1.5 });
    $("#gauges").innerHTML = gauges(limit);
    $("#watch").innerHTML = watch();
    $("#lcd svg")?.remove();
    $("#lcd").insertAdjacentHTML("afterbegin", information(stations, limit, this.plan, way, train));
    for (const stop of document.querySelectorAll("#lcd .warp")) {
      stop.onclick = () => warp(Number(stop.dataset.station));
      stop.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); stop.onclick(); } };
    }
    this.steps = [...document.querySelectorAll("#steps .step")];
    this.doors = [...document.querySelectorAll("#lcd .door")];
    this.motors = [...document.querySelectorAll("#lcd .motor")];
  }

  /** 新幹線モードなどの間は、速度計の目盛りを広げる。mode が null なら元に戻す。 */
  setMode(mode) {
    this.mode = mode;
    $("#dial").innerHTML = dial(!mode ? SCALES.normal : mode.top > 320 ? SCALES.linear : SCALES.shinkansen);
    text("#limit-set", `運転速度　${mode?.top ?? this.limit}km/h`);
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
    turn("#pattern", dialAngle(ats.off ? ats.pattern : Math.min(limit, ats.pattern)), DIAL.x, DIAL.y); // 今出してよい速さ
    const bcY = tubeY(this.bc, 0, 800);
    $("#bc-level").setAttribute("y", bcY);
    move("#bc-mark", 0, bcY);
    move("#mr-mark", 0, tubeY(this.mr, 700, 1000));
    this.steps.forEach((step, i) => step.classList.toggle("on", i === 0 ? emergency : -level >= 9 - i));
    this.steps.forEach((step, i) => step.classList.toggle("top", i > 0 && -level === 9 - i));
    text("#speed", String(Math.round(speed)));
    $("#speed").classList.toggle("over", speed > (this.mode?.top ?? limit));

    const lamps = {
      closed: !doorsOpen, power: level > 0 && !doorsOpen, "ats-brake": ats.braking, brake: level < 0, regen, emergency,
      ats: !ats.off, near: station && !arrived && rest < 500, spot: station && Math.abs(rest) < 5, crossing: Math.abs(crossing) < 150, voice,
      terminal: next >= stations.length - 1, pattern: ats.near || ats.braking,
    };
    for (const [id, on] of Object.entries(lamps)) $(`#lamp-${id}`).classList.toggle("on", Boolean(on));
    $("#pilot").classList.toggle("on", !doorsOpen); // 知らせ灯は、ドアが全部閉まると点く

    // 時計
    const time = START + seconds;
    turn("#hour", time / 120, 0, 0);
    turn("#minute", (time / 10) % 360, 0, 0);
    turn("#second", Math.floor(time % 60) * 6, 0, 0);
    text("#clock", clockText(time));
    text("#lcd-speed", `${Math.round(speed)}km/h`);
    text("#kilo", `${(Math.max(0, position - stations[0].at) / 1000).toFixed(1)}km`);
    text("#limit-now", this.mode ? this.mode.label : ats.off ? "ATS 切" : ats.braking ? "ATS ブレーキ動作" : ats.near ? "ATS パターン接近" : "ATS 正常");

    const label = arrived ? "停車中" : "つぎは";
    const name = station ? station.name : "終点を過ぎました";
    const due = this.plan[Math.min(next, stations.length - 1)][arrived && next < stations.length - 1 ? "leave" : "arrive"];
    text("#next-label", label);
    text("#next", station ? name : "—");
    text("#due", minutes(due));
    text("#due-second", two(due));
    text("#brief", `${label} ${name}`);
    const from = stations[Math.max(0, Math.min(next, stations.length) - 1)];
    const along = station && next > 0 ? clamp((position - from.at) / (station.at - from.at), 0, 1) : 0;
    const here = LINE.left + ((LINE.right - LINE.left) * Math.min(Math.max(0, next - 1 + along), stations.length - 1)) / (stations.length - 1);
    move("#here", here, LINE.y);
    $("#ahead").setAttribute("d", `M${here} ${LINE.y}H${LINE.right}`);
    for (const car of this.motors) {
      car.classList.toggle("power", lamps.power);
      car.classList.toggle("regen", regen);
    }
    for (const door of this.doors) {
      if (door.classList.toggle("open", doorsOpen) !== (door.lastChild.textContent === "開")) door.lastChild.textContent = doorsOpen ? "開" : "閉";
    }
  }

  count(real, made) {
    text("#real", `${real.toLocaleString()} 棟`);
    text("#built", `${made.toLocaleString()} 棟`);
  }
}
