"""背景を抜いたコマをゲーム用(340px 四方の透過 PNG)に書き出し、確認用のアニメーション GIF も作る。
usage: python finish_frames.py <game cecile dir> <gif dir>
"""
import glob, os, sys
from PIL import Image, ImageFilter

NAMES = ["idle", "blink", "smile", "wink", "reach", "lose", "sad", "dance1", "dance2", "dance3", "dance4"]
CROP = (112, 0, 912, 800)   # 1024 の絵から使う範囲(上半身+上げた腕)
SIZE = 340                  # ゲームでは 170px で描く(2倍の解像度で持つ)
game_dir, gif_dir = sys.argv[1], sys.argv[2]
os.makedirs(game_dir, exist_ok=True); os.makedirs(gif_dir, exist_ok=True)

out = {}
for n in NAMES:
    rgb = Image.open(f"frames/{n}.png").convert("RGB")
    mask = Image.open(sorted(glob.glob(f"out/mask_{n}/*.png"))[-1]).convert("L").resize(rgb.size)
    # 縁に残る背景色を消すため、マスクをわずかに内側へ
    mask = mask.filter(ImageFilter.MinFilter(3))
    im = rgb.copy(); im.putalpha(mask)
    im = im.crop(CROP).resize((SIZE, SIZE), Image.LANCZOS)
    im.save(os.path.join(game_dir, f"{n}.png"), optimize=True)
    out[n] = im
    print(n, os.path.getsize(os.path.join(game_dir, f"{n}.png")) // 1024, "KB")

def on_bg(im, size=240):
    bg = Image.new("RGBA", im.size, (58, 16, 40, 255))
    return Image.alpha_composite(bg, im).convert("RGB").resize((size, size), Image.LANCZOS)

def save_gif(name, seq):
    frames = [on_bg(out[n]) for n, _ in seq]
    frames[0].save(os.path.join(gif_dir, name), save_all=True, append_images=frames[1:],
                   duration=[ms for _, ms in seq], loop=0, disposal=2)
    print(name)

save_gif("cecile_idle.gif", [("idle", 2600), ("blink", 120), ("idle", 1800), ("blink", 120), ("idle", 160), ("blink", 120)])
save_gif("cecile_dance.gif", [(n, 310) for n in ["dance1", "dance2", "dance3", "dance2", "dance1", "dance4"]])
save_gif("cecile_faces.gif", [(n, 900) for n in ["idle", "smile", "wink", "reach", "lose", "sad"]])
