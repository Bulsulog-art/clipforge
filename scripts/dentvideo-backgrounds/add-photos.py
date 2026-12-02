#!/usr/bin/env python3
"""
Adds reviewed photos to the shipped library without rebuilding v1 (whose raw images are gone;
build-library.py would drop every v1 photo).

Round 2, generated stills (prompts.v2.json / prompts.v2b.json):

    python3 -I scripts/dentvideo-backgrounds/add-photos.py --raw <dir1> --raw <dir2> --approved id,id,... [--repo .]

Round 3, real stock photos (pexels.v3.json: Pexels id, crop, provenance, reviewer's note):

    python3 -I scripts/dentvideo-backgrounds/add-photos.py --pexels scripts/dentvideo-backgrounds/pexels.v3.json \
        --raw <dir with px-<pexelsId>.jpg> [--repo .]

The originals are the public CDN's 2400x3600 files (no API key; URL in pexels.v3.json "download").
Same output as build-library.py: 1080x1920 (9:16), progressive JPEG <= 90 KB. A Pexels photo is 2:3,
so the 9:16 window is cut around the reviewer's xCentre (after keepTop, if set) and scaled down.
Appends to manifest.json and to both library.ts mirrors. Idempotent: an id already in the manifest
is skipped.
"""
import argparse, io, json, os, re, sys
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
import importlib.util
spec = importlib.util.spec_from_file_location("bl", os.path.join(os.path.dirname(__file__), "build-library.py"))
bl = importlib.util.module_from_spec(spec); spec.loader.exec_module(bl)

def crop_916(src, x_centre, keep_top=1.0):
    """The 9:16 window of a portrait photo around x_centre (0..1), from its top keep_top part, at 1080x1920."""
    w, h = src.size
    ch = round(h * keep_top)
    cw = round(ch * bl.W / bl.H)
    assert cw <= w, "the photo is narrower than 9:16"
    left = min(max(round(x_centre * w - cw / 2), 0), w - cw)
    return src.crop((left, 0, left + cw, ch)).resize((bl.W, bl.H), Image.LANCZOS)

def generated(a, here, out_dir, have):
    specs = [json.load(open(os.path.join(here, f))) for f in ("prompts.v2.json", "prompts.v2b.json")]
    cat_tags = {}
    for s in specs:
        for k, c in s["categories"].items(): cat_tags[k] = c["tags"]
    results = {}
    for r in a.raw:
        for k, v in json.load(open(os.path.join(r, "results.json"))).items(): results[k] = (r, v)
    added = []
    for image_id in a.approved.split(","):
        if image_id in have: continue
        raw, r = results[image_id]
        src = Image.open(os.path.join(raw, f"{image_id}.jpg")).convert("RGB")
        assert src.size[1] == 1920, image_id
        left = (src.size[0] - bl.W) // 2
        im = src.crop((left, 0, left + bl.W, bl.H))
        data, q = bl.encode(im)
        open(os.path.join(out_dir, f"{image_id}.jpg"), "wb").write(data)
        mean, p95 = bl.luminance_stats(im)
        tags = sorted(set(cat_tags[r["category"]]) | set(r.get("tags", [])))
        added.append({"id": image_id, "category": r["category"], "tags": tags, "subject": r["subject"], "prompt": r["prompt"],
                      "seed": r["seed"], "model": specs[0]["model"], "promptsVersion": 2, "width": bl.W, "height": bl.H,
                      "bytes": len(data), "quality": q, "luminance": mean, "luminanceP95": p95, "approved": True,
                      "src": f"/dentvideo/backgrounds/{image_id}.jpg"})
    return added

def pexels(a, here, out_dir, have):
    spec = json.load(open(a.pexels))
    cat_tags = {k: c["tags"] for k, c in json.load(open(os.path.join(here, "prompts.v1.json")))["categories"].items()}
    added = []
    for p in spec["photos"]:
        if p["id"] in have or p.get("retired"): continue  # retired after review: never added again
        assert re.fullmatch(r"[a-z]+-\d{2}", p["id"]), p["id"]
        assert 0.42 <= p["xCentre"] <= 0.58, p["id"]
        src = Image.open(os.path.join(a.raw[0], f"px-{p['pexelsId']}.jpg")).convert("RGB")
        assert src.size[0] * 3 == src.size[1] * 2, (p["id"], src.size)
        keep_top = p.get("keepTop", 1.0)
        im = crop_916(src, p["xCentre"], keep_top)
        data, q = bl.encode(im)
        open(os.path.join(out_dir, f"{p['id']}.jpg"), "wb").write(data)
        mean, p95 = bl.luminance_stats(im)
        added.append({"id": p["id"], "category": p["category"], "tags": sorted(set(cat_tags[p["category"]]) | set(p["extraTags"])),
                      "subject": p["subject"], "source": spec["source"], "pexelsId": p["pexelsId"], "photographer": p["photographer"],
                      "url": p["url"], "licence": spec["licence"], "alt": p["alt"],
                      "crop": {"xCentre": p["xCentre"], "keepTop": keep_top, "from": f"{src.size[0]}x{src.size[1]}"},
                      "promptsVersion": spec["version"], "width": bl.W, "height": bl.H, "bytes": len(data), "quality": q,
                      "luminance": mean, "luminanceP95": p95, "approved": True, "src": f"/dentvideo/backgrounds/{p['id']}.jpg"})
    return added

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw", action="append", required=True)
    ap.add_argument("--approved")
    ap.add_argument("--pexels")
    ap.add_argument("--repo", default=".")
    a = ap.parse_args()
    if bool(a.approved) == bool(a.pexels): ap.error("give --approved (generated) or --pexels (stock), not both")
    here = os.path.join(a.repo, "scripts/dentvideo-backgrounds")
    mpath = os.path.join(here, "manifest.json")
    man = json.load(open(mpath)); have = {i["id"] for i in man["images"]}
    out_dir = os.path.join(a.repo, "web/public/dentvideo/backgrounds"); os.makedirs(out_dir, exist_ok=True)
    added = pexels(a, here, out_dir, have) if a.pexels else generated(a, here, out_dir, have)
    man["images"] = sorted(man["images"] + added, key=lambda i: i["id"])
    json.dump(man, open(mpath, "w"), indent=1, ensure_ascii=False)
    lines = ["// GENERATED by scripts/dentvideo-backgrounds/build-library.py and add-photos.py — do not edit by hand.",
             "// Identical copies live in worker/src/dentvid/backgrounds/library.ts and",
             "// web/src/lib/dentvid/backgrounds/library.ts (a test keeps them in step).", "",
             "export type LibraryImage = { id: string; category: string; tags: string[]; luminance: number };", "",
             "export const BACKGROUND_LIBRARY: LibraryImage[] = ["]
    for m in man["images"]:
        lines.append(f"  {{ id: {json.dumps(m['id'])}, category: {json.dumps(m['category'])}, tags: {json.dumps(m['tags'])}, luminance: {m['luminance']} }},")
    lines += ["];", ""]
    for p in ("worker/src/dentvid/backgrounds/library.ts", "web/src/lib/dentvid/backgrounds/library.ts"):
        open(os.path.join(a.repo, p), "w").write("\n".join(lines))
    for x in added: print(f"  {x['id']}: q{x['quality']} {x['bytes'] // 1024} KB, luminance {x['luminance']}")
    print(f"added {len(added)}, library now {len(man['images'])}, new bytes {sum(x['bytes'] for x in added)//1024} KB")
if __name__ == "__main__": main()
