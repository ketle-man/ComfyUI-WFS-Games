"""Qwen-Image-Edit の出力を元絵(base)に位置合わせし、表情は顔だけ元絵に貼り込む。
出力: frames/<name>.png (1024x1024 RGB)
"""
import glob, os, sys
import cv2
import numpy as np

BASE = "out/base/cecile_base_00001_.png"
FACE_ONLY = ["blink", "smile", "wink", "lose", "sad"]      # 体は元絵のまま、顔だけ差し替える
FULL = ["reach", "dance1", "dance2", "dance3", "dance4"]   # 体ごと差し替える(頭の位置で合わせる)
os.makedirs("frames", exist_ok=True)

base = cv2.imread(BASE)
orb = cv2.ORB_create(8000)
H, W = base.shape[:2]

def mask_rect(y0, y1, x0, x1):
    m = np.zeros((H, W), np.uint8); m[y0:y1, x0:x1] = 255; return m

def align(img, region):
    """img を base に合わせる相似変換(拡大縮小+回転+平行移動)を、region 内の特徴点で求める"""
    k1, d1 = orb.detectAndCompute(cv2.cvtColor(base, cv2.COLOR_BGR2GRAY), region)
    k2, d2 = orb.detectAndCompute(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY), region_for_edit(region))
    bf = cv2.BFMatcher(cv2.NORM_HAMMING)
    good = [m for m, n in bf.knnMatch(d2, d1, k=2) if m.distance < 0.75 * n.distance]
    src = np.float32([k2[m.queryIdx].pt for m in good]); dst = np.float32([k1[m.trainIdx].pt for m in good])
    M, inl = cv2.estimateAffinePartial2D(src, dst, method=cv2.RANSAC, ransacReprojThreshold=4)
    s = np.hypot(M[0, 0], M[0, 1])
    warped = cv2.warpAffine(img, M, (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE)
    return warped, s, int(inl.sum()), len(good)

def align_head(img):
    """頭(髪と顔)の形で合わせる: 元絵の頭の部分を、拡大率を変えながら編集後の絵から探す"""
    x0, y0, x1, y1 = 300, 20, 720, 460
    prep = lambda im: cv2.GaussianBlur(cv2.cvtColor(im, cv2.COLOR_BGR2GRAY), (0, 0), 3)
    tpl = prep(base)[y0:y1, x0:x1]
    g = prep(img)
    best = None
    for s in np.arange(0.80, 1.26, 0.01):
        r = cv2.resize(g, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
        if r.shape[0] < tpl.shape[0] or r.shape[1] < tpl.shape[1]: continue
        res = cv2.matchTemplate(r, tpl, cv2.TM_CCOEFF_NORMED)
        _, v, _, loc = cv2.minMaxLoc(res)
        if best is None or v > best[0]: best = (v, s, loc)
    v, s, (lx, ly) = best
    # 編集後の点 p を s 倍して loc を引くと元絵の (x0, y0) 起点の座標になる
    M = np.float32([[s, 0, x0 - lx], [0, s, y0 - ly]])
    warped = cv2.warpAffine(img, M, (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE)
    return warped, s, v

def region_for_edit(region):
    # 編集後は少し拡大されているので、探す範囲を少し広げる
    return cv2.dilate(region, np.ones((61, 61), np.uint8))

def face_mask():
    m = np.zeros((H, W), np.float32)
    cv2.ellipse(m, (512, 330), (175, 165), 0, 0, 360, 1.0, -1)
    return cv2.GaussianBlur(m, (0, 0), 18)[..., None]

head = mask_rect(0, 560, 150, 880)
body = mask_rect(0, 1024, 0, 1024)
fm = face_mask()
cv2.imwrite("frames/idle.png", base)
names = sys.argv[1:] or FACE_ONLY + FULL
for n in names:
    files = sorted(glob.glob(f"out/{n}/*.png")) if n != "blink" else ["out/blink/cecile_edit_00001_.png"]
    if not files: print(n, "missing"); continue
    img = cv2.imread(files[-1])
    if n in FACE_ONLY:
        w, s, inl, good = align(img, body)
        out = (w * fm + base * (1 - fm)).astype(np.uint8)
    else:
        w, s, v = align_head(img)
        out = w
        print(f"{n}: head match scale={s:.2f} score={v:.3f}")
        cv2.imwrite(f"frames/{n}.png", out)
        continue
    cv2.imwrite(f"frames/{n}.png", out)
    print(f"{n}: scale={s:.3f} inliers={inl}/{good}")
