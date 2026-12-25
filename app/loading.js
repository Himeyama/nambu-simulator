// 読み込み中の画面。重い準備を小さく区切り、合間に画面を描き直して、止まって見えないようにする。
const box = document.querySelector("#loading");

/** 画面が描き直されるまで待つ。裏のタブでは描き直しが来ないので、待たずに進む。 */
const painted = () => new Promise((resolve) => {
  if (document.hidden) return setTimeout(resolve);
  const spare = setTimeout(resolve, 30);
  requestAnimationFrame(() => { clearTimeout(spare); setTimeout(resolve); });
});

let shown = 0;
/** 進み具合 (0〜1) と、いましていることを表示する。 */
function show(ratio, label) {
  shown = Math.max(shown, ratio);
  box.style.setProperty("--done", shown);
  box.setAttribute("aria-valuenow", Math.round(shown * 100));
  box.querySelector("output").textContent = `${Math.round(shown * 100)}%`;
  if (label) box.querySelector("p").textContent = label;
}

/** 表示を更新してから、準備を1つ進める。 */
export async function stage(ratio, label, work) {
  show(ratio, label);
  await painted();
  return work?.();
}

/** work が false を返すまで、少しずつ繰り返す。count は繰り返すおよその回数。1回の間は、画面を止めない長さに収める。 */
export async function gradually(from, to, label, count, work) {
  for (let i = 0, more = true; more; ) {
    show(from + (to - from) * Math.min(1, i / count), label);
    await painted();
    for (const start = performance.now(); more && performance.now() - start < 50; i++) more = work();
  }
}

/** 作るのに時間がかかる物 item を、区切りごとに中断しながら仕上げて返す。 */
export async function build(from, to, label, count, item) {
  await gradually(from, to, label, count, () => !item.steps.next().done);
  delete item.steps;
  return item;
}

/** 離れた駅へ移るときに、もう一度この画面を出す。 */
export function reopen(title) {
  shown = 0;
  box.querySelector("span").textContent = title;
  box.classList.remove("done");
  document.body.setAttribute("aria-busy", "true");
}

export function finish() {
  show(1);
  box.classList.add("done"); // 見えなくなり、押せなくなる (style.css)
  document.body.removeAttribute("aria-busy");
}

export function fail(text) { window.loadingFailed(text); }
