# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "opencv-python-headless", "scipy"]
# ///
"""画像全体の特徴点を複数フレームで追い、カメラの動きと奥行きを求めて、対象の面の向きと縦横比を出す。

python depth.py frames_dir out.json --ref f002.png --quad x1 y1 x2 y2 x3 y3 x4 y4
"""

import argparse
import json
from pathlib import Path

import cv2
import numpy as np
from scipy.optimize import least_squares
from scipy.sparse import coo_matrix

LONG = 1920  # 追跡に使う長辺の画素数


def grey(path: Path) -> tuple[np.ndarray, float]:
    img = cv2.imdecode(np.fromfile(path, np.uint8), cv2.IMREAD_GRAYSCALE)
    s = LONG / max(img.shape)
    return cv2.resize(img, None, fx=s, fy=s, interpolation=cv2.INTER_AREA), s


def track(images: list, ref: int, pts: np.ndarray) -> np.ndarray:
    """基準から前後へ順に追う。戻り追跡で合わない点は捨てる(NaN)。"""
    lk = dict(winSize=(21, 21), maxLevel=4)
    out = np.full((len(images), len(pts), 2), np.nan, np.float32)
    out[ref] = pts
    for order in (range(ref + 1, len(images)), range(ref - 1, -1, -1)):
        prev, alive = ref, np.arange(len(pts))
        for i in order:
            if not len(alive):
                break
            p0 = out[prev][alive].reshape(-1, 1, 2)
            p1, ok, _ = cv2.calcOpticalFlowPyrLK(images[prev], images[i], p0, None, **lk)
            back, ok2, _ = cv2.calcOpticalFlowPyrLK(images[i], images[prev], p1, None, **lk)
            good = (ok.ravel() == 1) & (ok2.ravel() == 1) & (np.linalg.norm(back - p0, axis=2).ravel() < 0.7)
            alive = alive[good]
            out[i][alive] = p1.reshape(-1, 2)[good]
            prev = i
    return out


def triangulate(obs: np.ndarray, poses: dict, K: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """各点を、写っている全フレームから三角測量する。戻り値は点と再投影誤差(中央値)。"""
    n = obs.shape[1]
    X, err = np.full((n, 3), np.nan), np.full(n, np.inf)
    for j in range(n):
        views = [i for i in poses if np.isfinite(obs[i, j, 0])]
        if len(views) < 3:
            continue
        A = []
        for i in views:
            P = K @ poses[i]
            u, v = obs[i, j]
            A += [u * P[2] - P[0], v * P[2] - P[1]]
        h = np.linalg.svd(np.array(A))[2][-1]
        if abs(h[3]) < 1e-12:
            continue
        x = h[:3] / h[3]
        res, front = [], True
        for i in views:
            q = K @ (poses[i][:, :3] @ x + poses[i][:, 3])
            front &= q[2] > 0
            res.append(np.linalg.norm(q[:2] / q[2] - obs[i, j]))
        if front:
            X[j], err[j] = x, np.median(res)
    return X, err


def adjust(K, poses: dict, X: np.ndarray, obs: np.ndarray, ref: int) -> tuple[np.ndarray, float, dict, np.ndarray]:
    """焦点距離・歪み k1・全フレームの姿勢・全点をまとめて合わせる(バンドル調整)。基準の姿勢は固定。"""
    frames = [i for i in poses if i != ref]
    ids = np.flatnonzero(np.isfinite(X[:, 0]))
    cam, pt = [], []
    for c, i in enumerate([ref, *frames]):
        seen = np.flatnonzero(np.isfinite(obs[i, ids, 0]))
        cam += [np.full(len(seen), c)]
        pt += [seen]
    cam, pt = np.concatenate(cam), np.concatenate(pt)
    uv = obs[np.array([ref, *frames])[cam], ids[pt]].astype(float)
    centre = K[:2, 2]
    x0 = np.concatenate([[K[0, 0], 0.0], *[np.r_[cv2.Rodrigues(poses[i][:, :3])[0].ravel(), poses[i][:, 3]] for i in frames], X[ids].ravel()])
    nc = len(frames)

    def residual(v):
        f, k1 = v[:2]
        cams = np.vstack([np.zeros(6), v[2 : 2 + 6 * nc].reshape(nc, 6)])
        P = v[2 + 6 * nc :].reshape(-1, 3)[pt]
        r, t = cams[cam, :3], cams[cam, 3:]
        theta = np.linalg.norm(r, axis=1, keepdims=True)
        k = r / np.maximum(theta, 1e-12)
        cos, sin = np.cos(theta), np.sin(theta)
        Q = P * cos + np.cross(k, P) * sin + k * np.sum(k * P, axis=1, keepdims=True) * (1 - cos) + t
        m = Q[:, :2] / Q[:, 2:3]
        m *= 1 + k1 * np.sum(m * m, axis=1, keepdims=True)
        return (f * m + centre - uv).ravel()

    rows, cols = [], []
    obs_i = np.arange(len(cam))
    for axis in range(2):
        row = 2 * obs_i + axis
        for j in (0, 1):
            rows.append(row), cols.append(np.full(len(cam), j))
        moving = cam > 0
        for j in range(6):
            rows.append(row[moving]), cols.append(2 + 6 * (cam[moving] - 1) + j)
        for j in range(3):
            rows.append(row), cols.append(2 + 6 * nc + 3 * pt + j)
    rows, cols = np.concatenate(rows), np.concatenate(cols)
    sparsity = coo_matrix((np.ones(len(rows)), (rows, cols)), shape=(2 * len(cam), len(x0)))
    v = least_squares(residual, x0, jac_sparsity=sparsity, loss="soft_l1", f_scale=1.0, x_scale="jac", max_nfev=60).x
    out = {ref: poses[ref]}
    for c, i in enumerate(frames):
        q = v[2 + 6 * c : 8 + 6 * c]
        out[i] = np.hstack([cv2.Rodrigues(q[:3])[0], q[3:, None]])
    Y = X.copy()
    Y[ids] = v[2 + 6 * nc :].reshape(-1, 3)
    error = np.linalg.norm(residual(v).reshape(-1, 2), axis=1)
    per = np.full(len(X), np.inf)
    for j, point in enumerate(ids):
        per[point] = np.median(error[pt == j])
    Y[per > 1.5] = np.nan
    return Y, float(v[1]), out, per, float(v[0])


def fit_plane(P: np.ndarray, tol: float) -> tuple[np.ndarray, float, np.ndarray]:
    rng = np.random.default_rng(0)
    best = np.zeros(len(P), bool)
    for _ in range(500):
        a, b, c = P[rng.choice(len(P), 3, replace=False)]
        n = np.cross(b - a, c - a)
        if np.linalg.norm(n) < 1e-9:
            continue
        inl = np.abs((P - a) @ (n / np.linalg.norm(n))) < tol
        if inl.sum() > best.sum():
            best = inl
    centre = P[best].mean(0)
    n = np.linalg.svd(P[best] - centre)[2][-1]
    return n, float(n @ centre), best


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("frames", type=Path)
    p.add_argument("out", type=Path)
    p.add_argument("--ref", default="f006.png")
    p.add_argument("--quad", type=float, nargs=8, required=True, help="基準フレームの原寸画素。左上・右上・右下・左下")
    p.add_argument("--focal", type=float, nargs="+", default=[0.7, 0.9], help="焦点距離/画像の長辺の開始値")
    a = p.parse_args()

    files = sorted(a.frames.glob("f*.png"))
    ref = files.index(a.frames / a.ref)
    loaded = [grey(f) for f in files]
    images, s = [g for g, _ in loaded], loaded[0][1]
    h, w = images[0].shape
    quad = np.float64(a.quad).reshape(4, 2) * s

    # 画像全体から点を取る。偏らないよう最小間隔を空け、面の上は足して取る
    mask = np.zeros((h, w), np.uint8)
    cv2.fillConvexPoly(mask, np.int32(quad), 255)
    whole = cv2.goodFeaturesToTrack(images[ref], 3000, 0.005, 9)
    on = cv2.goodFeaturesToTrack(images[ref], 800, 0.003, 6, mask=mask)
    pts = np.concatenate([x for x in (whole, on) if x is not None]).reshape(-1, 2)
    obs = track(images, ref, pts)

    tried = []
    for focal in a.focal:
        K = np.array([[focal * max(w, h), 0, w / 2], [0, focal * max(w, h), h / 2], [0, 0, 1.0]])
        try:
            report, X, valid = solve(K, pts, obs, images, files, ref, quad)
        except (SystemExit, cv2.error, np.linalg.LinAlgError) as e:
            print(f"focal {focal}: {e}")
            continue
        tried.append(({"focal": focal, **report}, X, valid))
        print(json.dumps(tried[-1][0]))
    if not tried:
        raise SystemExit("どの焦点距離でも求まりません。--span を広げてフレームを切り出し直してください")
    # 四隅が最も長方形になる焦点距離を採る
    report, X, valid = min(tried, key=lambda t: t[0]["skew"])
    report["reliable"] = bool(report["reliable"] and report["skew"] <= 0.06)
    report["candidates"] = [{k: t[0][k] for k in ("focal", "aspect", "skew", "reproj_px")} for t in tried]
    finish(a, report, X, valid, pts, images[ref], quad)


def solve(K, pts, obs, images, files, ref, quad):
    h, w = images[0].shape

    # 最初の2枚は、基準との視差が大きく、追えた点が多いものを選ぶ
    def parallax(i: int) -> float:
        ok = np.isfinite(obs[i, :, 0])
        if i == ref or ok.sum() < 100:
            return 0.0
        H, _ = cv2.findHomography(pts[ok], obs[i][ok], cv2.RANSAC, 3.0)
        moved = cv2.perspectiveTransform(pts[ok][None], H)[0]
        return float(np.percentile(np.linalg.norm(moved - obs[i][ok], axis=1), 75) * np.sqrt(ok.mean()))

    second = max(range(len(files)), key=parallax)
    ok = np.isfinite(obs[second, :, 0])
    E, inl = cv2.findEssentialMat(pts[ok], obs[second][ok], K, cv2.USAC_MAGSAC, 0.999, 1.0)
    if E is None:
        raise SystemExit("カメラの動きが求まりません。--span を広げてフレームを切り出し直してください")
    _, R, t, _ = cv2.recoverPose(E[:3], pts[ok], obs[second][ok], K, mask=inl)
    poses = {ref: np.hstack([np.eye(3), np.zeros((3, 1))]), second: np.hstack([R, t])}
    # 2枚だけの点は作れないので、初回は2視点で三角測量する
    X4 = cv2.triangulatePoints(K @ poses[ref], K @ poses[second], pts[ok].T.astype(float), obs[second][ok].T.astype(float))
    X = np.full((len(pts), 3), np.nan)
    X[np.flatnonzero(ok)] = (X4[:3] / X4[3]).T
    X[np.flatnonzero(ok)[inl.ravel() == 0]] = np.nan

    for _ in range(3):  # 全フレームの姿勢を解き直し、全視点で三角測量し直す
        for i in range(len(files)):
            if i == ref:
                continue
            use = np.isfinite(obs[i, :, 0]) & np.isfinite(X[:, 0])
            if use.sum() < 30:
                continue
            good, rv, tv, pin = cv2.solvePnPRansac(X[use], obs[i][use].astype(float), K, None, reprojectionError=2.0, iterationsCount=300)
            if not good or pin is None or len(pin) < 30:
                continue
            pin = pin.ravel()
            rv, tv = cv2.solvePnPRefineLM(X[use][pin], obs[i][use][pin].astype(float), K, None, rv, tv)
            poses[i] = np.hstack([cv2.Rodrigues(rv)[0], tv])
        X, err = triangulate(obs, poses, K)
        X[err > 1.5] = np.nan
    X, k1, poses, err, f = adjust(K, poses, X, obs, ref)
    K = np.array([[f, 0, K[0, 2]], [0, f, K[1, 2]], [0, 0, 1.0]])

    valid = np.isfinite(X[:, 0])
    inside = np.array([cv2.pointPolygonTest(np.float32(quad), (float(x), float(y)), False) >= 0 for x, y in pts])
    face = np.flatnonzero(valid & inside)
    if len(face) < 12:
        raise SystemExit(f"面の上の3次元点が足りません({len(face)}点)")
    depth = float(np.median(X[face, 2]))
    n, d, inplane = fit_plane(X[face], depth * 0.01)

    # 四隅の視線と面の交点が、実物の四隅(大きさは不定、比は定まる)
    m = cv2.undistortPoints(quad.reshape(-1, 1, 2).astype(float), K, np.array([k1, 0, 0, 0.0])).reshape(-1, 2)
    rays = np.c_[m, np.ones(4)]
    corners = rays * (d / (rays @ n))[:, None]
    side = lambda i, j: float(np.linalg.norm(corners[i] - corners[j]))
    aspect = (side(0, 1) + side(3, 2)) / (side(0, 3) + side(1, 2))
    # 長方形からのずれ。対辺の長さの違いと、角の90度からの外れ
    skew = max(abs(np.log(side(0, 1) / side(3, 2))), abs(np.log(side(0, 3) / side(1, 2))))
    for i in range(4):
        u, v = corners[i - 1] - corners[i], corners[(i + 1) % 4] - corners[i]
        skew = max(skew, abs(float(u @ v / np.linalg.norm(u) / np.linalg.norm(v))))
    centres = [-(P[:, :3].T @ P[:, 3]) for P in poses.values()]
    baseline = max(np.linalg.norm(c - centres[0]) for c in centres)
    angle = float(np.degrees(np.arctan2(baseline, depth)))
    residual = float(np.median(np.abs(X[face][inplane] @ n - d)) / depth)
    share = float(inplane.mean())

    report = {
        "aspect": round(aspect, 4),
        "skew": round(float(skew), 4),
        "reproj_px": round(float(np.median(err[valid])), 3),
        "fitted_focal": round(float(K[0, 0] / max(w, h)), 3), "k1": round(k1, 4),
        "reliable": bool(angle >= 2 and share >= 0.6 and len(poses) >= 5),
        "frames_used": len(poses), "frames": len(files),
        "points": int(valid.sum()), "face_points": int(len(face)), "plane_share": round(share, 3),
        "plane_residual": round(residual, 5), "parallax_deg": round(angle, 2),
        "tilt_deg": round(float(np.degrees(np.arccos(min(1, abs(n[2]) / np.linalg.norm(n))))), 1),
    }
    return report, X, valid


def finish(a, report, X, valid, pts, base, quad) -> None:
    a.out.parent.mkdir(parents=True, exist_ok=True)
    a.out.write_text(json.dumps(report, indent=1), encoding="utf-8")

    # 奥行きの確認図: 近いほど赤
    view = cv2.cvtColor(base, cv2.COLOR_GRAY2BGR)
    z = X[valid, 2]
    lo, hi = np.percentile(z, [3, 97])
    colors = cv2.applyColorMap(np.uint8(255 - np.clip((z - lo) / max(hi - lo, 1e-9), 0, 1) * 255), cv2.COLORMAP_TURBO)
    for (x, y), c in zip(pts[valid], colors[:, 0]):
        cv2.circle(view, (int(x), int(y)), 5, c.tolist(), -1)
    cv2.polylines(view, [np.int32(quad)], True, (255, 0, 255), 2)
    view = cv2.resize(view, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)
    cv2.imencode(".jpg", view)[1].tofile(a.out.with_suffix(".jpg"))
    print(json.dumps(report))


if __name__ == "__main__":
    main()
