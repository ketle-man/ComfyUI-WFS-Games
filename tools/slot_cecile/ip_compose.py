"""インペイント結果をマスクの内側だけ元絵に重ねる(外側は元絵のまま)。一覧を out/ip_grid.png に"""
import glob
from PIL import Image
base = Image.open("out/base/cecile_base_00001_.png").convert("RGB")
MASK = {"blink": "mask_eyes"}
rows = []
for n in ["blink", "smile", "wink", "lose", "sad"]:
    m = Image.open(f"out/{MASK.get(n, 'mask_face')}.png").convert("L")
    row = []
    for i, f in enumerate(sorted(glob.glob(f"out/ip_{n}/*.png"))):
        im = Image.composite(Image.open(f).convert("RGB"), base, m)
        im.save(f"out/ip_{n}/c{i + 1}.png.jpg", "JPEG", quality=95) if False else im.save(f"out/ip_{n}_c{i + 1}.png")
        row.append(im.crop((340, 200, 680, 440)))
    rows.append(row)
g = Image.new("RGB", (340 * 3, 240 * len(rows)), "white")
for y, row in enumerate(rows):
    for x, im in enumerate(row): g.paste(im, (x * 340, y * 240))
g.resize((g.width * 3 // 4, g.height * 3 // 4)).save("out/ip_grid.png")
