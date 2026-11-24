"""
TAROT HEART の声(音声ファイル)を作るスクリプト

  web/games/tarot/voice.json の設定(キャラごとの元の声・高さ・声道・速さと、掛け声の文)と
  web/games/tarot/stages.json のセリフ(intro / winq)から、
  web/games/tarot/voice/<キャラ>/*.ogg と web/games/tarot/voice/manifest.json を作る。

手順:
  1. piper-plus(日本語の音声合成)で WAV を作る
  2. 前後の無音を削る
  3. WORLD(pyworld)で声の高さ(semitones)と声道の長さ(formant: >1 で小柄・高め、<1 で大柄・太め)を別々に変える
  4. 音量をそろえ、短いフェードを付けて OGG(Vorbis)に書き出す

準備(リポジトリの外に仮想環境とモデルを置く。Python 3.12):
  py -3.12 -m venv .tts-venv
  .tts-venv/Scripts/python -m pip install piper-plus onnxruntime pyworld soundfile numpy
  cd .tts-models/css10     && piper-plus --download-model ja_JP-css10-6lang-medium --download-dir .

使い方:
  .tts-venv/Scripts/python tools/tarot_voice_gen.py --models ../.tts-models [--chars fool,tower] [--variant b] [--out voice]
    --variant b: voice.json の gen_b(ある場合)を使い、web/games/tarot/voice_b/ に書き出す(聞き比べ用)
"""
import argparse
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import pyworld as pw
import soundfile as sf

ROOT = Path(__file__).resolve().parent.parent
GAME = ROOT / "web" / "games" / "tarot"


def synth(text, model, config, length, piper_exe, noise=0.6):
    """piper-plus で文を WAV にする。戻り値 (波形 float64, サンプリング周波数)"""
    with tempfile.TemporaryDirectory() as td:
        out = Path(td) / "a.wav"
        env = dict(os.environ, PIPER_PLUS_DISABLE_MODEL_NOTICE="1", PYTHONIOENCODING="utf-8")
        cmd = [piper_exe, "-m", str(model), "-c", str(config), "-f", str(out), "--length-scale", str(length), "--noise-scale", str(noise)]
        r = subprocess.run(cmd, input=text.encode("utf-8"), env=env, capture_output=True)
        if r.returncode != 0 or not out.exists():
            raise RuntimeError(f"piper-plus failed for {text!r}: {r.stderr.decode('utf-8', 'replace')[-400:]}")
        x, sr = sf.read(str(out))
    return x.astype(np.float64), sr


def trim(x, sr, thresh_db=-42, pad=0.02):
    """前後の無音を削る(少し余白を残す)"""
    if not len(x):
        return x
    win = max(1, int(sr * 0.01))
    env = np.sqrt(np.convolve(x * x, np.ones(win) / win, mode="same"))
    th = np.max(env) * (10 ** (thresh_db / 20))
    idx = np.where(env > th)[0]
    if not len(idx):
        return x
    a = max(0, idx[0] - int(sr * pad))
    b = min(len(x), idx[-1] + int(sr * pad * 3))
    return x[a:b]


def warp_envelope(sp, alpha):
    """スペクトル包絡を周波数方向に alpha 倍へ伸ばす(声道の長さを変える)"""
    if abs(alpha - 1) < 1e-3:
        return sp
    n = sp.shape[1]
    src = np.arange(n) / alpha
    out = np.empty_like(sp)
    idx = np.arange(n)
    for i in range(sp.shape[0]):
        out[i] = np.interp(src, idx, sp[i], right=sp[i, -1])
    return out


def transform(x, sr, semitones=0.0, formant=1.0):
    """WORLD で声の高さと声道を別々に変える"""
    if abs(semitones) < 1e-3 and abs(formant - 1) < 1e-3:
        return x
    f0, t = pw.harvest(x, sr, f0_floor=60, f0_ceil=900, frame_period=5.0)
    sp = pw.cheaptrick(x, f0, t, sr)
    ap = pw.d4c(x, f0, t, sr)
    f0 = f0 * (2 ** (semitones / 12))
    sp = warp_envelope(sp, formant)
    y = pw.synthesize(f0, sp, ap, sr, frame_period=5.0)
    return y


def finish_audio(x, sr, peak_db=-1.5, fade=0.006):
    if not len(x):
        return x
    x = x / (np.max(np.abs(x)) + 1e-9) * (10 ** (peak_db / 20))
    n = int(sr * fade)
    if len(x) > 2 * n:
        ramp = np.linspace(0, 1, n)
        x[:n] *= ramp
        x[-n:] *= ramp[::-1]
    return x


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--models", required=True, help=".tts-models フォルダ")
    ap.add_argument("--chars", default="", help="作るキャラ(カンマ区切り)。省略で全員")
    ap.add_argument("--variant", default="", help="b なら gen_b を使い voice_b/ へ")
    ap.add_argument("--piper", default=str(Path(sys.executable).parent / "piper-plus"), help="piper-plus の実行ファイル")
    args = ap.parse_args()

    cfg = json.loads((GAME / "voice.json").read_text(encoding="utf-8"))
    stages = json.loads((GAME / "stages.json").read_text(encoding="utf-8"))
    models_dir = Path(args.models)
    out_root = GAME / ("voice_b" if args.variant == "b" else "voice")
    out_root.mkdir(exist_ok=True)
    manifest_path = out_root / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.exists() else {"credits": [], "chars": {}}
    manifest.setdefault("models", {})
    want = [c for c in args.chars.split(",") if c] or list(cfg["chars"].keys())

    for cid in want:
        c = cfg["chars"][cid]
        if "gen" not in c:
            print(f"  {cid}: gen が無いのでとばす(ブラウザ音声合成で鳴る)")
            continue
        gen = c.get("gen_b") if args.variant == "b" and c.get("gen_b") else c["gen"]
        m = cfg["models"][gen["model"]]
        model, config = models_dir / m["file"], models_dir / m["config"]
        d = out_root / cid
        d.mkdir(exist_ok=True)
        entry = {"attack": [], "heavy": [], "hurt": [], "ko": [], "finish": [], "specials": {}}
        jobs = []
        for kind in ["attack", "heavy", "hurt", "ko", "finish"]:
            for i, text in enumerate(c.get(kind, [])):
                jobs.append((f"{kind}_{i}", text, kind, None))
        for key, text in c.get("specials", {}).items():
            jobs.append((f"sp_{key}", text, "special", key))
        ch = stages.get("characters", {}).get(cid, {})
        for key in ["intro", "winq"]:
            if ch.get(key, {}).get("ja"):
                jobs.append((key, ch[key]["ja"], key, None))
        jobs.append(("rev_intro", cfg["reversed"]["line"], "rev_intro", None))

        for name, text, kind, key in jobs:
            # 掛け声は少し速く・はっきり、セリフは設定どおり
            length = gen.get("length", 1.0) * (0.92 if kind in ("attack", "heavy", "hurt") else 1.0)
            x, sr = synth(text, model, config, length, args.piper, noise=0.55 if kind in ("intro", "winq", "rev_intro") else 0.7)
            x = trim(x, sr)
            x = transform(x, sr, gen.get("semitones", 0), gen.get("formant", 1.0))
            x = trim(x, sr, thresh_db=-46)
            x = finish_audio(x, sr)
            fn = f"{name}.ogg"
            sf.write(str(d / fn), x, sr, format="OGG", subtype="VORBIS")
            rel = f"{cid}/{fn}"
            if kind == "special":
                entry["specials"][key] = rel
            elif kind in entry:
                entry[kind].append(rel)
            else:
                entry[kind] = rel
            print(f"  {cid:9s} {name:12s} {len(x) / sr:4.2f}s  {text}")
        manifest["chars"][cid] = entry
        manifest["models"][cid] = gen["model"]

    # クレジットは、いま manifest に載っているキャラが使っているモデルだけから作る
    manifest["credits"] = sorted({cfg["models"][m]["credit"] for m in manifest["models"].values() if m in cfg["models"]})
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"wrote {manifest_path}")


if __name__ == "__main__":
    main()
