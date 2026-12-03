# Lucky Heart: Cecile's animation frames

How the dealer frames in `web/games/slot/cecile/*.webp` were made with a local ComfyUI (ComfyUI_5 on port 8189).
Run every step from one working folder (it creates `out/` and `frames/`).

1. `python run_wf.py cecile_base.json out/base` - base portrait (Illustrious / waiNSFWIllustrious v14, 4 seeds). Pick one and upload it to ComfyUI's input folder as `wfs_cecile_base.png`.
2. `python edits.py reach dance1 dance2 dance3 dance4` - reach and dance poses with Qwen-Image-Edit (+ Lightning 4-step LoRA).
   Face-only expressions (blink, smile, wink, lose, sad) are NOT made this way: Qwen also redraws the bangs and the jaw, so the face looked bigger for an instant on every blink.
   Instead: `python make_masks.py` (eye / mouth masks measured on the base; upload `out/mask_eyes.png` and `out/mask_face.png` as `wfs_cecile_mask_*.png`),
   `python inpaints.py` (redraws only the eyes and mouth of the base with the same Illustrious model, 3 candidates each) and `python ip_compose.py` (pastes them inside the mask, `out/ip_grid.png` to compare).
   Copy the chosen `out/ip_<name>_c<k>.png` to `frames/<name>.png`; these frames use the idle frame's background mask.
3. `python align.py reach dance1 dance2 dance3 dance4` - matches the full-body frames to the base on the head shape (multi-scale template matching). `python check_align.py <names>` reports the remaining head scale / offset.
4. Upload `frames/<name>.png` as `wfs_cecile_<name>.png` and run `python run_wf.py rmbg.json out/mask_<name> 1.image=wfs_cecile_<name>.png` for each (BiRefNet_toonout background mask).
5. `python finish_frames.py <game cecile dir> gif` - 340 px transparent frames and preview GIFs (`gif/`). Convert the PNGs to WebP (quality 90) for the game.

`align.py` and `finish_frames.py` need Pillow and OpenCV; `run_wf.py` uses only the standard library.
