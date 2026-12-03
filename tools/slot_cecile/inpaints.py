"""元絵の目・口だけを Illustrious で描き直して表情を作る(3案ずつ)。 usage: python inpaints.py [name ...]"""
import subprocess, sys
BASE = ("masterpiece, best quality, amazing quality, 1girl, solo, adult woman, casino dealer, long wavy wine red hair, side ponytail, "
        "emerald green eyes, white collared shirt, black vest, red bow tie, upper body, looking at viewer, anime coloring, clean lineart, ")
FACES = {  # 名前: (マスク, 表情のタグ)
    "blink": ("mask_eyes", "(closed eyes:1.5), eyelashes, gentle smile", 1.0),
    "smile": ("mask_face", "happy, open mouth, :d, big smile, sparkling eyes, blush"),
    "wink":  ("mask_face", "one eye closed, wink, open mouth, smile"),
    "lose":  ("mask_face", "(wry smile:1.3), (nervous smile:1.2), (raised eyebrows:1.2), (sweatdrop:1.3), wavy mouth", 0.95),
    "sad":   ("mask_face", "sad, frown, furrowed brow, teary eyes, tears, closed mouth"),
}
for i, n in enumerate(sys.argv[1:] or list(FACES)):
    mask, tags, *rest = FACES[n]
    den = rest[0] if rest else 0.75
    print("==", n, flush=True)
    r = subprocess.run([sys.executable, "-I", "run_wf.py", "cecile_inpaint.json", f"out/ip_{n}", "2.text=" + BASE + tags,
                        f"5.image=wfs_cecile_{mask}.png", f"9.seed={300 + i}", f"12.filename_prefix=wfs_slot/ip_{n}", f"9.denoise={den}"], capture_output=True, text=True)
    print(r.stdout.strip(), r.stderr.strip()[-400:], flush=True)
