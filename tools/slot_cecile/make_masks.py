"""元絵(1024)の目・口だけを描き直すためのマスク(白=描き直す)。座標は元絵で測ったもの"""
from PIL import Image, ImageDraw, ImageFilter
EYES = [((424, 300), (50, 36)), ((578, 282), (54, 46))]   # 左目 / 右目(右の眉を含む)
MOUTH = [((515, 390), (50, 34))]
def mask(parts, name):
    m = Image.new("L", (1024, 1024), 0); d = ImageDraw.Draw(m)
    for (cx, cy), (rx, ry) in parts: d.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=255)
    m.filter(ImageFilter.GaussianBlur(5)).convert("RGB").save(f"out/{name}.png")
mask(EYES, "mask_eyes"); mask(EYES + MOUTH, "mask_face")
