"""Flick Heart - 打つ人の顔(上半身)のコマを ComfyUI で作る

作業フォルダ(out/ ができる)で実行する。ComfyUI は ComfyUI_5 (127.0.0.1:8189)。
  python faces.py bases [who ...]      元絵を 4 案ずつ(Illustrious)。out/base_<who>/ と out/sheet_bases.png
  python faces.py pick who=N ...       元絵を選んで ComfyUI の input に wfs_flick_<who>.png として上げる
  python faces.py grid who             選んだ元絵に 64px ごとの目盛りを描く(目と口の位置を測る用。out/grid_<who>.png)
  python faces.py inpaint [who ...]    目・口だけ描き直して表情(blink / smile / shock)を 3 案ずつ
  python faces.py sheet who            表情の候補を並べる(out/sheet_<who>.png)
  python faces.py choose who blink=1 smile=2 shock=3   使う案を決める
  python faces.py rmbg [who ...]       元絵の背景を抜くマスク(BiRefNet)。表情のコマも同じマスクを使う
  python faces.py finish <game faces dir> [who ...]    256px の透過 WebP(<who>_<face>.webp)と、会話用の顔(<who>_icon.webp)

顔の位置(目・口の楕円、会話用の切り抜き)は FACE に元絵(1024px)の座標で書く。
"""
import glob
import json
import shutil
import subprocess
import sys
import urllib.request
import uuid
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parent
HOST = "http://127.0.0.1:8189"
Q = "masterpiece, best quality, amazing quality, "
TAIL = ", portrait, head and shoulders, upper body, facing viewer, looking at viewer, arms at sides, simple background, plain light gray background, anime coloring, clean lineart"
NEG = ("worst quality, low quality, bad anatomy, bad hands, extra fingers, text, watermark, signature, nsfw, cleavage, loli, child, "
       "3d, realistic, busy background, multiple girls, multiple boys, cropped head, holding")

PEOPLE = {
    "heroine": "1girl, solo, adult woman, chestnut brown hair, short ponytail, amber eyes, red hair band, white t-shirt, blue denim overalls, cheerful smile, closed mouth",
    "gen": "1boy, solo, old man, elderly, short gray hair, gray mustache, white hachimaki headband, green apron over white shirt, kind smile, closed mouth",
    "takumi": "1boy, solo, adult, young adult man in his twenties, handsome, slim, office worker, salaryman, short black hair, sharp jawline, brown eyes, white dress shirt, blue necktie, rolled-up sleeves, friendly smile, closed mouth",
    "ruri": "1girl, solo, adult woman, long straight black hair, blunt bangs, green eyes, cafe waitress, white blouse, brown apron, calm smile, closed mouth",
    "hakase": "1boy, solo, (adult man:1.3), mature male, 28 years old, researcher, messy brown hair, round glasses, white lab coat over black turtleneck, smug smile, closed mouth",
    "gouda": "1boy, solo, middle-aged man, slicked-back black hair, gray temples, thick eyebrows, dark navy business suit, red necktie, confident grin, closed mouth",
    "mikado": "1girl, solo, adult woman, long silver hair, violet eyes, purple long coat with gold trim, black gloves, cool expression, elegant, closed mouth",
}
# 表情: (マスク, タグ, denoise)
EXPR = {
    "blink": ("eyes", "(closed eyes:1.5), eyelashes, relaxed", 1.0),
    "smile": ("face", "happy, open mouth, :d, big smile, sparkling eyes", 0.8),
    "shock": ("face", "(surprised:1.3), (wide-eyed:1.2), open mouth, (sweatdrop:1.2), shocked", 0.8),
}
# 元絵(1024px)で測った位置: eyes = [(cx, cy, rx, ry), ...]、mouth = (cx, cy, rx, ry)、icon = (cx, cy, size) 会話用の切り抜き
FACE_FILE = HERE / "face_pos.json"


def face_pos():
    return json.loads(FACE_FILE.read_text(encoding="utf-8")) if FACE_FILE.exists() else {}


def run_wf(wf, out, *kv):
    r = subprocess.run([sys.executable, "-I", str(HERE / "run_wf.py"), str(HERE / wf), out, *kv], capture_output=True, text=True)
    print(r.stdout.strip()[-300:], r.stderr.strip()[-400:], flush=True)
    return r.returncode == 0


def upload(path, name):
    """ComfyUI の input フォルダへ上げる(/upload/image)"""
    data = Path(path).read_bytes()
    b = uuid.uuid4().hex
    body = (f"--{b}\r\nContent-Disposition: form-data; name=\"image\"; filename=\"{name}\"\r\nContent-Type: image/png\r\n\r\n").encode() + data + \
        (f"\r\n--{b}\r\nContent-Disposition: form-data; name=\"overwrite\"\r\n\r\ntrue\r\n--{b}--\r\n").encode()
    req = urllib.request.Request(f"{HOST}/upload/image", data=body, headers={"Content-Type": f"multipart/form-data; boundary={b}"})
    print(urllib.request.urlopen(req).read().decode()[:200])


def contact(rows, out, cell=256):
    """rows: [[path, ...], ...] を縮小して並べる"""
    w = max(len(r) for r in rows)
    sheet = Image.new("RGB", (cell * w, cell * len(rows)), "white")
    for y, r in enumerate(rows):
        for x, p in enumerate(r):
            sheet.paste(Image.open(p).convert("RGB").resize((cell, cell)), (x * cell, y * cell))
    sheet.save(out)
    print("sheet ->", out)


def cmd_bases(whos):
    for i, who in enumerate(whos):
        print("==", who, flush=True)
        run_wf("base.json", f"out/base_{who}", "2.text=" + Q + PEOPLE[who] + TAIL, "3.text=" + NEG,
               f"5.seed={20261204 + i * 11}", f"7.filename_prefix=wfs_flick/base_{who}")
    contact([sorted(glob.glob(f"out/base_{w}/*.png")) for w in PEOPLE if glob.glob(f"out/base_{w}/*.png")], "out/sheet_bases.png")


def cmd_pick(args):
    for a in args:
        who, n = a.split("=")
        src = sorted(glob.glob(f"out/base_{who}/*.png"))[int(n) - 1]
        Path("frames").mkdir(exist_ok=True)
        shutil.copy(src, f"frames/{who}_idle.png")
        upload(src, f"wfs_flick_{who}.png")


def cmd_grid(who):
    im = Image.open(f"frames/{who}_idle.png").convert("RGB")
    d = ImageDraw.Draw(im)
    for v in range(0, 1024, 64):
        d.line((v, 0, v, 1023), fill=(255, 0, 0) if v % 256 == 0 else (255, 160, 160))
        d.line((0, v, 1023, v), fill=(255, 0, 0) if v % 256 == 0 else (255, 160, 160))
        d.text((v + 2, 2), str(v), fill=(200, 0, 0)); d.text((2, v + 2), str(v), fill=(200, 0, 0))
    im.crop((192, 64, 832, 704)).save(f"out/grid_{who}.png")
    print("grid ->", f"out/grid_{who}.png (crop 192,64 - 832,704)")


def masks(who):
    fp = face_pos()[who]
    out = {}
    for name, parts in (("eyes", fp["eyes"]), ("face", fp["eyes"] + [fp["mouth"]])):
        m = Image.new("L", (1024, 1024), 0)
        d = ImageDraw.Draw(m)
        for cx, cy, rx, ry in parts:
            d.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=255)
        p = f"out/mask_{who}_{name}.png"
        m.filter(ImageFilter.GaussianBlur(5)).convert("RGB").save(p)
        out[name] = p
    return out


def cmd_inpaint(whos):
    for who in whos:
        ms = masks(who)
        for name, p in ms.items():
            upload(p, f"wfs_flick_mask_{who}_{name}.png")
        for i, (ex, (mk, tags, den)) in enumerate(EXPR.items()):
            print("==", who, ex, flush=True)
            base_tags = PEOPLE[who].replace("closed mouth", "").replace("smile", "").replace("grin", "")
            run_wf("inpaint.json", f"out/ip_{who}_{ex}", "2.text=" + Q + base_tags + ", " + tags + ", upper body, looking at viewer, anime coloring, clean lineart",
                   f"4.image=wfs_flick_{who}.png", f"5.image=wfs_flick_mask_{who}_{mk}.png", f"9.seed={400 + i}", f"9.denoise={den}",
                   f"12.filename_prefix=wfs_flick/ip_{who}_{ex}")
        compose(who)


def compose(who):
    """インペイント結果をマスクの内側だけ元絵に重ねる"""
    base = Image.open(f"frames/{who}_idle.png").convert("RGB")
    for ex, (mk, _, _) in EXPR.items():
        m = Image.open(f"out/mask_{who}_{mk}.png").convert("L")
        for k, f in enumerate(sorted(glob.glob(f"out/ip_{who}_{ex}/*.png"))):
            Image.composite(Image.open(f).convert("RGB"), base, m).save(f"out/c_{who}_{ex}_{k + 1}.png")
    cmd_sheet(who)


def cmd_sheet(who):
    fp = face_pos()[who]
    cx, cy, s = fp["icon"]
    rows = []
    for ex in EXPR:
        rows.append(sorted(glob.glob(f"out/c_{who}_{ex}_*.png")))
    w = max(len(r) for r in rows)
    sheet = Image.new("RGB", (256 * w, 256 * len(rows)), "white")
    for y, r in enumerate(rows):
        for x, p in enumerate(r):
            sheet.paste(Image.open(p).crop((cx - s, cy - s, cx + s, cy + s)).resize((256, 256)), (x * 256, y * 256))
    sheet.save(f"out/sheet_{who}.png")
    print("sheet ->", f"out/sheet_{who}.png (rows: {', '.join(EXPR)})")


def cmd_choose(who, args):
    for a in args:
        ex, n = a.split("=")
        shutil.copy(f"out/c_{who}_{ex}_{n}.png", f"frames/{who}_{ex}.png")
    print("ok")


def cmd_rmbg(whos):
    for who in whos:
        run_wf("rmbg.json", f"out/mask_rmbg_{who}", f"1.image=wfs_flick_{who}.png", f"3.filename_prefix=wfs_flick/rmbg_{who}")


def cmd_finish(dst, whos):
    dst = Path(dst)
    dst.mkdir(parents=True, exist_ok=True)
    for who in whos:
        cut = sorted(glob.glob(f"out/mask_rmbg_{who}/*.png"))[-1]
        alpha = Image.open(cut).convert("L")  # BiRefNet のマスク(白 = 人物)
        fp = face_pos()[who]
        for ex in ["idle", *EXPR]:
            src = Path(f"frames/{who}_{ex}.png")
            if not src.exists():
                print("missing", src); continue
            im = Image.open(src).convert("RGB")
            rgba = im.copy(); rgba.putalpha(alpha)
            # 頭と肩: 顔の中心から上へ 1.4s、一辺 2.6s の正方形(はみ出す分は内側へ寄せる) → 256px
            cx, cy, s = fp["icon"]
            side = int(s * 2.6)
            x0 = min(max(0, cx - side // 2), 1024 - side)
            y0 = min(max(0, int(cy - s * 1.4)), 1024 - side)
            rgba.crop((x0, y0, x0 + side, y0 + side)).resize((256, 256), Image.LANCZOS).save(dst / f"{who}_{ex}.webp", "WEBP", quality=90)
        cx, cy, s = fp["icon"]
        Image.open(f"frames/{who}_idle.png").convert("RGB").crop((cx - s, cy - s, cx + s, cy + s)).resize((128, 128), Image.LANCZOS) \
            .save(dst / f"{who}_icon.webp", "WEBP", quality=90)
        print("finished", who)


if __name__ == "__main__":
    Path("out").mkdir(exist_ok=True)
    c, rest = sys.argv[1], sys.argv[2:]
    if c == "bases": cmd_bases(rest or list(PEOPLE))
    elif c == "pick": cmd_pick(rest)
    elif c == "grid": cmd_grid(rest[0])
    elif c == "inpaint": cmd_inpaint(rest or list(face_pos()))
    elif c == "sheet": cmd_sheet(rest[0])
    elif c == "choose": cmd_choose(rest[0], rest[1:])
    elif c == "rmbg": cmd_rmbg(rest or list(face_pos()))
    elif c == "finish": cmd_finish(rest[0], rest[1:] or list(face_pos()))
