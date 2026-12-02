#!/usr/bin/env python3
"""
Which library photos each published sample video shows (KM-86): writes sample-photos.json.

    python3 -I scripts/dentvideo-backgrounds/sample-photos.py --extra <dir> [--repo .]

Every sample in web/public/dentvideo/samples/<locale>/<slug>.mp4 is read at 2 frames a second and
each frame is matched against every library photo (and every photo in --extra: the retired photos,
whose files left the repo; restore them from git history, e.g.
`git show <commit>^:web/public/dentvideo/backgrounds/<id>.jpg`). The match is a Pearson correlation
of the lower part of the frame, where the text plates rarely reach, at three zooms (the renderer's
slow push-in). A photo counts as shown when it is the best match, at THRESHOLD or above, in at least
two frames (one second); frames full of text match nothing that well and are skipped. The poster
(<slug>.jpg) is checked to be the video's own frame at 0.9 s (compress-dentvideo-sample.mts takes it
there, inside the first photo's slot), so it shows the video's opening photo; matching it directly
fails as often as not, because the hook's text plate covers the photo.

The record keeps each file's sha256: audit.test.ts refuses a record whose hashes no longer match the
files, so a re-rendered sample must be measured again before the dev app may show it.
"""
import argparse, hashlib, json, os, subprocess
import numpy as np
from PIL import Image

W, H = 54, 96
THRESHOLD = 0.75
ROWS = slice(int(H * 0.62), int(H * 0.97))


def prep(im, zoom=1.08):
    im = im.convert("L")
    w, h = im.size
    cw, ch = w / zoom, h / zoom
    cx, cy = w / 2, h * 0.4
    box = (cx - cw / 2, cy - ch * 0.4, cx + cw / 2, cy + ch * 0.6)
    return np.asarray(im.crop(tuple(int(round(v)) for v in box)).resize((W, H), Image.BILINEAR), dtype=np.float32)


def corr(a, b):
    a = a[ROWS].ravel(); b = b[ROWS].ravel()
    a = a - a.mean(); b = b - b.mean()
    d = np.sqrt((a * a).sum() * (b * b).sum())
    return float((a * b).sum() / d) if d else 0.0


def best(frame, lib):
    return max(((max(corr(frame, x) for x in xs), k) for k, xs in lib.items()))


def frames(mp4):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", mp4, "-vf", f"fps=2,scale={W}:{H},format=gray", "-f", "rawvideo", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, H, W).astype(np.float32)


def sha(path):
    return hashlib.sha256(open(path, "rb").read()).hexdigest()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", default=".")
    ap.add_argument("--extra", action="append", default=[])
    a = ap.parse_args()
    lib = {}
    for d in [os.path.join(a.repo, "web/public/dentvideo/backgrounds"), *a.extra]:
        for f in sorted(os.listdir(d)):
            if f.endswith(".jpg") and f[:-4] not in lib:
                im = Image.open(os.path.join(d, f))
                lib[f[:-4]] = [prep(im, z) for z in (1.04, 1.08, 1.12)]
    root = os.path.join(a.repo, "web/public/dentvideo/samples")
    out = {}
    for loc in sorted(os.listdir(root)):
        if not os.path.isdir(os.path.join(root, loc)): continue
        for f in sorted(os.listdir(os.path.join(root, loc))):
            if not f.endswith(".mp4"): continue
            mp4 = os.path.join(root, loc, f); jpg = mp4[:-4] + ".jpg"
            counts, order = {}, []
            for fr in frames(mp4):
                c, k = best(fr, lib)
                if c < THRESHOLD: continue
                counts[k] = counts.get(k, 0) + 1
                if k not in order: order.append(k)
            photos = [k for k in order if counts[k] >= 2]
            is_frame = False
            if os.path.exists(jpg):
                poster = np.asarray(Image.open(jpg).convert("L").resize((W, H), Image.BILINEAR), dtype=np.float32)
                raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", "0.9", "-i", mp4, "-frames:v", "1", "-vf", f"scale={W}:{H},format=gray",
                                      "-f", "rawvideo", "-"], capture_output=True, check=True).stdout
                at = np.frombuffer(raw, np.uint8).reshape(H, W).astype(np.float32)
                is_frame = bool(np.abs(poster - at).mean() < 6)
            out[f"{loc}/{f[:-4]}"] = {"mp4": sha(mp4), "jpg": sha(jpg) if os.path.exists(jpg) else None, "photos": photos,
                                      "posterIsFrame": is_frame, "poster": photos[0] if is_frame and photos else None}
            print(f"{loc}/{f[:-4]}: {' '.join(photos)} | poster {out[f'{loc}/{f[:-4]}']['poster']} (frame {is_frame})")
    rec = {"method": __doc__.strip().split("\n\n")[1].replace("\n", " "), "threshold": THRESHOLD,
           "libraryPhotos": len(lib), "samples": out}
    path = os.path.join(a.repo, "scripts/dentvideo-backgrounds/sample-photos.json")
    json.dump(rec, open(path, "w"), indent=1, ensure_ascii=False)
    open(path, "a").write("\n")


if __name__ == "__main__":
    main()
