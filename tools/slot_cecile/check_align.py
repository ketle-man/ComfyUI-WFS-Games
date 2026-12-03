"""frames/<name>.png の頭が元絵と同じ大きさ・位置かを測る(scale 1.000 / dx,dy 0 が理想)"""
import cv2, numpy as np, sys
base = cv2.imread("out/base/cecile_base_00001_.png")
prep = lambda im: cv2.GaussianBlur(cv2.cvtColor(im, cv2.COLOR_BGR2GRAY), (0, 0), 2)
x0, y0, x1, y1 = 330, 40, 700, 300   # 髪と額(表情で変わりにくい所)
tpl = prep(base)[y0:y1, x0:x1]
for n in sys.argv[1:]:
    g = prep(cv2.imread(f"frames/{n}.png"))
    best = None
    for s in np.arange(0.90, 1.101, 0.005):
        r = cv2.resize(g, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
        res = cv2.matchTemplate(r, tpl, cv2.TM_CCOEFF_NORMED)
        _, v, _, loc = cv2.minMaxLoc(res)
        if best is None or v > best[0]: best = (v, s, loc)
    v, s, (lx, ly) = best
    print(f"{n:7s} scale={1/s:.3f} dx={lx/s - x0:+.1f} dy={ly/s - y0:+.1f} score={v:.3f}")
