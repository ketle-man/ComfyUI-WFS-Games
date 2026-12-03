"""セシルの表情・ダンスのコマを Qwen-Image-Edit でまとめて作る。 usage: python edits.py [name ...]"""
import json, subprocess, sys

KEEP = " Keep her face, hair, outfit, colors, art style and the plain light gray background exactly the same. Same camera framing (upper body)."
EDITS = {
    "smile": "Change her expression to a big happy open-mouth smile with sparkling eyes, slightly blushing. Do not change her pose.",
    "wink": "Make her wink with one eye closed and smile playfully with her mouth slightly open. Do not change her pose.",
    "reach": "Make her look excited and nervous: eyes wide open, mouth open in surprise, both fists clenched in front of her chest, a small sweat drop on her cheek.",
    "lose": "Change her expression to an awkward wry smile with lowered eyebrows and a small sweat drop on her head. Do not change her pose.",
    "sad": "Change her expression to clearly sad and lonely: eyebrows strongly drawn together and raised in the middle, eyes looking down with tears welling up, mouth a small downturned frown. Do not change her pose.",
    "dance1": "Make her dance happily: right arm raised high above her head with the hand open, left hand on her hip, body tilted slightly to the right, cheerful open-mouth smile.",
    "dance2": "Make her dance happily: both arms raised up high above her head, hands open, cheerful open-mouth smile, eyes closed happily.",
    "dance3": "Make her dance happily: left arm raised high above her head with the hand open, right hand on her hip, body tilted slightly to the left, cheerful open-mouth smile.",
    "dance4": "Make her dance happily: making a peace sign with her right hand next to her face, left hand on her hip, winking, cheerful smile.",
}
names = sys.argv[1:] or list(EDITS)
for i, n in enumerate(names):
    print("==", n, flush=True)
    r = subprocess.run([sys.executable, "-I", "run_wf.py", "cecile_edit.json", f"out/{n}",
                        "7.prompt=" + EDITS[n] + KEEP, f"10.seed={100 + i}", f"12.filename_prefix=wfs_slot/cecile_{n}"],
                       capture_output=True, text=True)
    print(r.stdout.strip(), r.stderr.strip()[-500:], flush=True)
