// 地図の上の点が、どの町にあるか。データは scripts/build_places.py で作る。
export class Places {
  constructor({ cell, x, z, nx, names, rows }) {
    Object.assign(this, { cell, x, z, nx, names });
    const length = rows.reduce((n, v, i) => (i % 2 ? n + v : n), 0);
    this.grid = new Uint16Array(length);
    for (let i = 0, at = 0; i < rows.length; i += 2) this.grid.fill(rows[i], at, (at += rows[i + 1]));
  }
  /** (x, z) の町の名前（川崎市多摩区登戸 など）。範囲の外なら空。 */
  at(x, z) {
    const i = Math.floor((x - this.x) / this.cell), k = Math.floor((z - this.z) / this.cell);
    return i < 0 || k < 0 || i >= this.nx ? "" : this.names[this.grid[k * this.nx + i] ?? 0];
  }
}
