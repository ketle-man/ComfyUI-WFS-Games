"""Flick Heart - スーパーカー消しゴムのスプライトスタックを作る

車ごとに 4面図(TOP / SIDE / FRONT / BACK)をドット単位で描き、
sprite-stacking スキルの views_to_slices.py でスライス列(横一列の PNG)に彫り出す。

  python tools/flick_cars.py                 # 全車
  python tools/flick_cars.py wedge arrow     # 指定した車だけ
  python tools/flick_cars.py --check DIR     # 確認用の check.png / viewer.html も DIR に出す

座標: SIDE は機首が左。x = 機首からの距離(0..L-1)、y = 中心からの横位置、z = 地面からの高さ。
TOP は機首が下(スキルの決まり)。単色ゴムの消しゴムなので、色は 1色の濃淡だけで描く。
実在の車名・ロゴは使わない(全部オリジナルのデザイン)。
"""

from __future__ import annotations

import argparse
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "web" / "games" / "flick" / "cars"
SLICER = Path.home() / ".claude" / "skills" / "sprite-stacking" / "scripts" / "views_to_slices.py"
UP = 8  # 4面図の拡大率(スキルの手順どおり NEAREST で拡大して並べる)


def lerp_pts(pts, x):
    """折れ線 [(x, v), ...] を x で補間(範囲外は None)"""
    if x < pts[0][0] or x > pts[-1][0]:
        return None
    for (x0, v0), (x1, v1) in zip(pts, pts[1:]):
        if x0 <= x <= x1:
            return v0 if x1 == x0 else v0 + (v1 - v0) * (x - x0) / (x1 - x0)
    return pts[-1][1]


# ---------------------------------------------------------------- 車の定義
# L: 全長 / W: 全幅 / clear: 車体の下端の高さ / wr: タイヤ半径 / wheels: タイヤ中心の x(前→後)
# belt: 車体下半分の上端の高さ [(x, z)] / plan: 上から見た半幅 [(x, hw)]
# cabin: 窓まわりの上端 [(x, z)] (x の範囲がキャビン) / cw: キャビンの半幅
# wing: (x0, x1, z0, z1, [支柱の x], 支柱の |y|) リアウイング(下に隙間ができる)
CARS = {
    # くさび型の低いミッドシップ(ブームの主役の雰囲気)
    "wedge": dict(
        color=(70, 140, 235), L=48, W=24, clear=2, wr=4, wheels=[9, 38],
        belt=[(0, 4), (12, 6), (30, 8), (47, 8)],
        plan=[(0, 8), (4, 11), (10, 12), (47, 12)],
        cabin=[(15, 8), (22, 12), (32, 12), (40, 8)], cw=8,
        lights="pop",
    ),
    # 長い鼻先のガルウイング・クーペ
    "gull": dict(
        color=(245, 120, 170), L=48, W=24, clear=2, wr=4, wheels=[10, 37],
        belt=[(0, 5), (8, 6), (40, 7), (47, 7)],
        plan=[(0, 9), (5, 11), (12, 12), (44, 12), (47, 11)],
        cabin=[(17, 7), (24, 12), (31, 12), (39, 8), (44, 7)], cw=8,
        lights="round",
    ),
    # 大きなリアウイングの GT
    "wing": dict(
        color=(245, 205, 60), L=48, W=24, clear=2, wr=4, wheels=[9, 37],
        belt=[(0, 4), (10, 6), (34, 7), (47, 7)],
        plan=[(0, 9), (4, 11), (9, 12), (47, 12)],
        cabin=[(16, 7), (22, 11), (30, 11), (37, 7)], cw=7,
        wing=(40, 47, 12, 13, [42, 43], 7),
        lights="slit",
    ),
    # 前に小さいタイヤが4つある6輪のレーサー
    "six": dict(
        color=(90, 200, 120), L=48, W=24, clear=2, wr=3, wheels=[6, 14, 39], wr_rear=4,
        belt=[(0, 4), (18, 5), (30, 7), (47, 7)],
        plan=[(0, 6), (3, 9), (8, 12), (47, 12)],
        cabin=[(21, 7), (25, 10), (30, 10), (33, 7)], cw=4,
        wing=(41, 47, 10, 11, [43, 44], 0),  # 支柱は中央1本(横の隙間を外へ抜けさせる)
        lights="slit",
    ),
    # 丸いボディのロードスター
    "roadster": dict(
        color=(240, 240, 232), L=46, W=24, clear=2, wr=4, wheels=[9, 36],
        belt=[(0, 5), (6, 7), (38, 7), (45, 6)],
        plan=[(0, 8), (3, 11), (8, 12), (40, 12), (45, 10)],
        cabin=[(18, 7), (21, 10), (23, 10), (24, 9), (30, 9), (32, 7)], cw=9,
        lights="round",
    ),
    # 尻の長い耐久レーサー
    "tail": dict(
        color=(250, 140, 60), L=52, W=24, clear=2, wr=4, wheels=[10, 38],
        belt=[(0, 4), (12, 6), (34, 8), (51, 6)],
        plan=[(0, 8), (5, 11), (11, 12), (46, 12), (51, 10)],
        cabin=[(16, 8), (23, 12), (29, 12), (40, 8)], cw=7,
        lights="pop",
    ),
    # 箱型の重い GT(ライバルのボス用)
    "brick": dict(
        color=(150, 110, 220), L=48, W=26, clear=2, wr=4, wheels=[10, 37],
        belt=[(0, 6), (4, 8), (44, 8), (47, 7)],
        plan=[(0, 11), (3, 13), (47, 13)],
        cabin=[(16, 8), (20, 13), (33, 13), (38, 8)], cw=9,
        lights="slit",
    ),
}


def shade(c, k):
    return tuple(int(max(0, min(255, v * k))) for v in c)


def build_views(spec):
    """4面図(RGBA の numpy 配列 4枚)を描く"""
    L, W = spec["L"], spec["W"]
    hw_max = W // 2
    base = spec["color"]
    clear, wr = spec["clear"], spec["wr"]
    wheels = spec["wheels"]
    radii = [wr] * len(wheels)
    if "wr_rear" in spec:
        radii[-1] = spec["wr_rear"]
    cab = spec["cabin"]
    cx0, cx1 = cab[0][0], cab[-1][0]
    cw = spec["cw"]
    wing = spec.get("wing")
    belt = lambda x: lerp_pts(spec["belt"], x)
    cabin_top = lambda x: lerp_pts(cab, x)
    zmax = max([v for _, v in cab] + [v for _, v in spec["belt"]] + ([wing[3]] if wing else []))
    H = zmax + 1

    def wheel_at(x, z):
        for wx, r in zip(wheels, radii):
            if (x - wx) ** 2 + (z - (r - 0.5)) ** 2 <= r * r:
                return wx, r
        return None

    # ---- SIDE (機首が左) ----
    side = np.zeros((H, L, 4), np.uint8)
    for x in range(L):
        b = belt(x)
        ct = cabin_top(x)
        for z in range(H):
            r = H - 1 - z
            col = None
            wh = wheel_at(x, z)
            if b is not None and clear <= z <= round(b):
                col = shade(base, 0.92)
                if z == round(b):
                    col = shade(base, 1.05)  # ベルトラインのふち
                if z == clear:
                    col = shade(base, 0.78)
            if ct is not None and b is not None and round(b) < z <= round(ct):
                col = shade(base, 0.62)  # 窓(凹み)
                if z == round(ct) or x in (cx0, cx1):
                    col = shade(base, 1.0)
            if wh is not None and z <= 2 * wh[1] - 1:
                d = ((x - wh[0]) ** 2 + (z - (wh[1] - 0.5)) ** 2) ** 0.5
                col = shade(base, 0.5) if d > wh[1] - 1.6 else shade(base, 0.8)
            if wing:
                x0, x1, z0, z1, struts, _ = wing
                if x0 <= x <= x1 and z0 <= z <= z1:
                    col = shade(base, 1.08 if z == z1 else 0.85)
                if x in struts and b is not None and round(b) < z < z0:
                    col = shade(base, 0.7)
            if col:
                side[r, x] = (*col, 255)
    # ドアの線(縦の細い溝)
    dx = (cx0 + cx1) // 2
    for z in range(clear + 1, H):
        r = H - 1 - z
        if side[r, dx, 3] and not wheel_at(dx, z):
            b = belt(dx)
            if b is not None and z <= round(b) - 1:
                side[r, dx, :3] = shade(base, 0.72)

    # ---- FRONT / BACK (左右対称。列 i は y = i - W/2 + 0.5) ----
    def cross(is_back):
        v = np.zeros((H, W, 4), np.uint8)
        belt_max = max(v_ for _, v_ in spec["belt"])
        belt_end = belt(L - 1) if is_back else belt(0)
        cab_max = max(v_ for _, v_ in cab)
        for i in range(W):
            ay = abs(i - (W - 1) / 2)
            for z in range(H):
                r = H - 1 - z
                col = None
                wheel_col = ay > hw_max - 4 and z <= 2 * max(radii) - 1
                if clear <= z <= belt_max:
                    edge = hw_max - (1 if z == belt_max else 0)
                    if ay <= edge:
                        col = shade(base, 0.95)
                        if z <= (belt_end or 0):
                            col = shade(base, 0.82)  # 鼻先 / 尻の面
                if belt_max < z <= cab_max and ay <= cw - (1 if z == cab_max else 0):
                    col = shade(base, 0.62 if z < cab_max else 1.0)
                if z < clear and wheel_col:
                    col = shade(base, 0.5)
                if wing:
                    x0, x1, z0, z1, struts, sy = wing
                    if z0 <= z <= z1 and ay <= hw_max - 1:
                        col = shade(base, 1.08 if z == z1 else 0.85)
                    if belt_max < z < z0 and abs(ay - sy) < 1:
                        col = shade(base, 0.7)
                if col:
                    v[r, i] = (*col, 255)
        # ライト
        lz = clear + 1
        for i in range(W):
            ay = abs(i - (W - 1) / 2)
            r = H - 1 - lz
            if not v[r, i, 3]:
                continue
            if is_back:
                if hw_max - 6 <= ay <= hw_max - 2:
                    v[r, i, :3] = shade(base, 0.55)
            else:
                if spec["lights"] == "round" and hw_max - 6 <= ay <= hw_max - 3:
                    v[r, i, :3] = shade(base, 1.18)
                elif spec["lights"] in ("slit", "pop") and hw_max - 7 <= ay <= hw_max - 2:
                    v[r, i, :3] = shade(base, 1.15)
                if ay < 3:
                    v[r, i, :3] = shade(base, 0.6)  # グリル
        return v

    front = cross(False)
    back = cross(True)

    # ---- TOP (機首が下: 行 0 が尻、行 L-1 が鼻先) ----
    top = np.zeros((L, W, 4), np.uint8)
    for x in range(L):
        hw = lerp_pts(spec["plan"], x)
        row = L - 1 - x
        for i in range(W):
            ay = abs(i - (W - 1) / 2)
            if ay > hw:
                continue
            col = shade(base, 1.0 if ay < hw - 2 else 0.9)
            if cx0 <= x <= cx1 and ay <= cw:
                ct, b = cabin_top(x), belt(x)
                is_glass = ct is not None and b is not None and ct - b >= 2.5
                col = shade(base, 0.62) if is_glass and ay <= cw - 1 else shade(base, 1.1)
            if wing and wing[0] <= x <= wing[1] and ay <= hw_max - 1:
                col = shade(base, 1.08 if x not in (wing[0], wing[1]) else 0.85)
            top[row, i] = (*col, 255)
        # ボンネットの中心線
    for x in range(2, cx0 - 1):
        top[L - 1 - x, W // 2, :3] = shade(base, 0.85)
    if spec["lights"] == "pop":
        for x in (3, 4):
            for i in range(W):
                ay = abs(i - (W - 1) / 2)
                if hw_max - 7 <= ay <= hw_max - 3 and top[L - 1 - x, i, 3]:
                    top[L - 1 - x, i, :3] = shade(base, 0.8)
    return top, side, front, back


def sheet(views):
    """拡大してマゼンタ地の横一列(白い車が背景に溶けないように)に並べる(TOP, SIDE, FRONT, BACK)"""
    ups = [Image.fromarray(v, "RGBA").resize((v.shape[1] * UP, v.shape[0] * UP), Image.NEAREST) for v in views]
    gap = 48
    Wt = sum(u.width for u in ups) + gap * (len(ups) + 1)
    Ht = max(u.height for u in ups) + gap * 2
    img = Image.new("RGB", (Wt, Ht), (255, 0, 255))
    x = gap
    for u in ups:
        img.paste(u, (x, gap), u)
        x += u.width + gap
    return img


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cars", nargs="*")
    ap.add_argument("--check", type=Path, default=None, help="check.png / viewer.html / 4面図の出力先")
    a = ap.parse_args()
    names = a.cars or list(CARS)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    work = a.check or (ROOT / "tools" / "_flick_work")
    work.mkdir(parents=True, exist_ok=True)
    for name in names:
        spec = CARS[name]
        views = build_views(spec)
        H = views[1].shape[0]
        sheet_path = work / f"{name}_views.png"
        sheet(views).save(sheet_path)
        out = OUT_DIR / f"{name}.png"
        cmd = [sys.executable, str(SLICER), str(sheet_path), str(out), "--slices", str(H),
               "--order", "auto", "--top-nose", "down", "--side-nose", "left",
               "--colours", "0", "--shade", "0.12", "--dark-thresh", "0"]
        if a.check:
            cmd += ["--preview", str(work / f"{name}_check.png"), "--html", str(work / f"{name}_viewer.html")]
        res = subprocess.run(cmd, capture_output=True, text=True)
        print(f"[{name}] slices={H} {res.stdout.strip()} {res.stderr.strip()}")
        if res.returncode:
            sys.exit(res.returncode)


if __name__ == "__main__":
    main()
