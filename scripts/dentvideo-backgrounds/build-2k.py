#!/usr/bin/env python3
"""
The 2K set of the library photos: web/public/dentvideo/backgrounds/2k/<id>.jpg, 1620x2880.

A video is rendered at 1440x2560 (worker/src/remotion/resolution.ts), and a background photo
zooms up to 1.12x (background-layer.tsx photoFrame). 1620x2880 is 1.125x the frame, so even at
the top of the zoom the photo is drawn at or below its own pixels: never stretched.

Only photos with a source larger than that can be in the set. Today that is the real stock
photos (pexels.v3.json, originals 2400x3600 on the public CDN, no API key, free licence), and
the clinical look's topic photos (pexels.v4.json: aligners, whitening, implants, brushing;
originals at least 2880 px high). The v4 photos have no 1080 file and are not in the planner's
library; they are built from the full-size original (px-<pexelsId>.jpg) the same way. The
generated stills were made at 1080x1920 and their raw files are no larger, so they have no 2K
version; a 2K render leaves them out (resolution.ts, render-plan.ts) rather than stretch them.

    python3 -I scripts/dentvideo-backgrounds/build-2k.py --raw <dir with px-<pexelsId>.jpg> [--repo .]

The 9:16 window is exactly the one the 1080 file was cut from (add-photos.py crop_916: the same
xCentre and keepTop), so the 2K photo shows the same picture the reviewers approved, with more
pixels. Progressive JPEG, quality 86, 4:2:0. Writes 2k/manifest.json (id, size, bytes, sha256).
"""
import argparse, hashlib, io, json, os
from PIL import Image

W2K, H2K = 1620, 2880


def crop_916(src, x_centre, keep_top=1.0):
    """The 9:16 window of a portrait photo around x_centre (0..1), from its top keep_top part (as add-photos.py)."""
    w, h = src.size
    ch = round(h * keep_top)
    cw = round(ch * 1080 / 1920)
    assert cw <= w, "the photo is narrower than 9:16"
    left = min(max(round(x_centre * w - cw / 2), 0), w - cw)
    window = src.crop((left, 0, left + cw, ch))
    assert window.size[0] >= W2K and window.size[1] >= H2K, f"window {window.size} is smaller than {W2K}x{H2K}: no 2K version"
    return window.resize((W2K, H2K), Image.LANCZOS)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw", required=True)
    ap.add_argument("--repo", default=".")
    a = ap.parse_args()
    here = os.path.join(a.repo, "scripts/dentvideo-backgrounds")
    spec = json.load(open(os.path.join(here, "pexels.v3.json")))
    library = {i["id"] for i in json.load(open(os.path.join(here, "manifest.json")))["images"]}
    out_dir = os.path.join(a.repo, "web/public/dentvideo/backgrounds/2k")
    os.makedirs(out_dir, exist_ok=True)
    made = []
    v4 = json.load(open(os.path.join(here, "pexels.v4.json")))
    for p in spec["photos"] + [{**q, "v4": True} for q in v4["photos"]]:
        if p.get("retired") or (p["id"] not in library and not p.get("v4")):
            continue
        src = Image.open(os.path.join(a.raw, f"px-{p['pexelsId']}.jpg")).convert("RGB")
        assert src.size[0] * 3 == src.size[1] * 2 or p.get("v4"), (p["id"], src.size)
        im = crop_916(src, p["xCentre"], p.get("keepTop", 1.0))
        buf = io.BytesIO()
        im.save(buf, "JPEG", quality=86, progressive=True, optimize=True, subsampling="4:2:0")
        data = buf.getvalue()
        open(os.path.join(out_dir, f"{p['id']}.jpg"), "wb").write(data)
        made.append({"id": p["id"], "width": W2K, "height": H2K, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest(),
                     "from": f"{src.size[0]}x{src.size[1]}", "pexelsId": p["pexelsId"]})
    made.sort(key=lambda m: m["id"])
    json.dump({"width": W2K, "height": H2K, "note": "Built by build-2k.py from pexels.v3.json originals (same 9:16 window as the 1080 file) and pexels.v4.json originals (2K only).",
               "images": made}, open(os.path.join(out_dir, "manifest.json"), "w"), indent=1)
    for m in made:
        print(f"  {m['id']}: {m['bytes'] // 1024} KB")
    print(f"{len(made)} photos, {sum(m['bytes'] for m in made) // 1024} KB")


if __name__ == "__main__":
    main()
