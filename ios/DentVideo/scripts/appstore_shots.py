#!/usr/bin/env python3
"""App Store screenshots for DentVideo: the real app screens (simulator, demo mode, the fictional
"Sample Dental Practice" clinic in each language) in a drawn device frame under a short headline,
in dentvideo.com's style (paper background, Instrument Serif headline in ink, a teal rule).

Structure borrowed from how store pages of established productivity and healthcare apps are built
(one benefit per screenshot, a short headline above the real screen, the screen inside a device so
it reads as an app, a consistent family across the set, the strongest screens first because the
first three appear in search results). Nothing borrowed but the structure: the frame is drawn here
(no Apple or third-party artwork), the screens are our own app.

No claims, no prices, no ratings, no "best", no invented people: the headline says what the screen
shows. Captions live in CAPTIONS below; docs/APP_STORE_LISTING_DENTVIDEO.md repeats them and
scripts/dentvideo-appstore-listing-check.py fails if the two differ.

Input: the "store" artifact of the iOS DentVideo workflow (ios/DentVideo/scripts/screens.sh):
    <in>/phone/<lang>/<screen>.png   1320 x 2868 (iPhone 6.9", iPhone 17 Pro Max simulator)
    <in>/ipad/en/<screen>.png        2064 x 2752 (iPad 13", iPad Pro 13-inch simulator)
Output: <out>/<lang>/<n>-<screen>.png (iPhone) and <out>/ipad-en/<n>-<screen>.png, at exactly the
sizes App Store Connect accepts (developer.apple.com, "Screenshot specifications": iPhone with
Dynamic Island, large display, and iPad 13"), RGB without alpha. With --sheets, also
<out>/_sheets/<folder>.jpg: every image of a folder side by side, for looking at (not for upload).

Usage: python3 appstore_shots.py <in> <out> [--fonts DIR] [--sheets]
Fonts: Instrument Serif from --fonts (default: the repository's web/assets/fonts, OFL); Japanese
and Arabic headlines use Noto Serif CJK JP and Noto Naskh Arabic, found with fc-match (Debian /
Ubuntu: fonts-noto-cjk, fonts-noto-core). A missing font is an error, never a silent fallback that
would print empty boxes. Needs Pillow with libraqm for Arabic shaping (checked).
"""
import argparse
import os
import re
import subprocess
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont, features

# The store set, in order. The first three carry the weekly routine (what a dentist does every
# Monday); four is Practice's second language, five the voice choice; six and seven recording.
ORDER = ["week-full", "video-review", "post-ready", "video-version", "voices", "camera-live", "record"]
LANGS = ["en", "tr", "de", "es", "fr", "ja", "ar", "pl"]

CAPTIONS = {
    "en": ["Your week’s videos, ready on Monday", "Watch, then approve or decline", "Saved and copied, ready to post",
           "Every video in two languages, on Practice", "Hear both voices, then choose yours",
           "Record with your talking points on screen", "A filming card for every topic"],
    "tr": ["Haftanın videoları pazartesi hazır", "İzleyin, sonra onaylayın ya da reddedin", "Kaydedildi, kopyalandı, paylaşıma hazır",
           "Practice’te her video iki dilde", "İki sesi de dinleyin, sonra seçin",
           "Konuşma maddeleri ekranda, siz kayıtta", "Her konu için bir çekim kartı"],
    "de": ["Ihre Wochenvideos, fertig am Montag", "Ansehen, dann freigeben oder ablehnen", "Gesichert und kopiert, bereit zum Posten",
           "Mit Practice jedes Video in zwei Sprachen", "Beide Stimmen anhören, dann wählen",
           "Aufnehmen mit den Stichpunkten im Bild", "Eine Drehkarte für jedes Thema"],
    "es": ["Los vídeos de tu semana, listos el lunes", "Míralo y apruébalo o recházalo", "Guardado y copiado, listo para publicar",
           "Con Practice, cada vídeo en dos idiomas", "Escucha las dos voces y elige la tuya",
           "Graba con tus puntos clave en pantalla", "Una tarjeta de grabación por tema"],
    "fr": ["Les vidéos de la semaine, prêtes le lundi", "Regardez, puis validez ou refusez", "Enregistrée et copiée, prête à publier",
           "Avec Practice, chaque vidéo en deux langues", "Écoutez les deux voix, puis choisissez",
           "Filmez avec vos points clés à l’écran", "Une fiche de tournage par sujet"],
    # Japanese has no spaces: the line breaks are set by hand at phrase boundaries.
    "ja": ["今週の動画は\n月曜日に届きます", "見て、承認または見送り", "保存とコピーが完了、\nすぐに投稿",
           "Practiceなら\n動画を二つの言語で", "二つの声を聞いて、\n選ぶだけ",
           "話すポイントを\n画面に表示して撮影", "テーマごとの撮影カード"],
    "ar": ["فيديوهات أسبوعك جاهزة يوم الاثنين", "شاهد، ثم وافق أو ارفض", "تم الحفظ والنسخ، جاهز للنشر",
           "مع Practice، كل فيديو بلغتين", "استمع إلى الصوتين ثم اختر صوتك",
           "سجّل والنقاط الرئيسية على الشاشة", "بطاقة تصوير لكل موضوع"],
    "pl": ["Filmy na ten tydzień, gotowe w poniedziałek", "Obejrzyj, potem zaakceptuj lub odrzuć", "Zapisane i skopiowane, gotowe do publikacji",
           "W planie Practice każdy film w dwóch językach", "Posłuchaj obu głosów i wybierz swój",
           "Nagrywaj z punktami wypowiedzi na ekranie", "Karta nagrania do każdego tematu"],
}

PAPER = (250, 247, 242)   # #faf7f2, the site's paper
SAND = (245, 239, 230)    # #f5efe6
INK = (20, 33, 31)        # #14211f
TEAL = (15, 92, 92)       # #0f5c5c
BODY = (24, 26, 28)       # the device: graphite
EDGE = (70, 74, 78)       # its polished rim
SIZES = {"phone": (1320, 2868), "ipad": (2064, 2752)}
REPO_FONTS = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "web", "assets", "fonts"))


def fc(name):
    try:
        out = subprocess.run(["fc-match", "-f", "%{file}|%{family}", name], capture_output=True, text=True, check=True).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        return "", ""
    path, _, family = out.partition("|")
    return path, family


class Fonts:
    """The three faces the headlines use, checked once up front."""

    def __init__(self, fonts_dir):
        self.serif = os.path.join(fonts_dir or REPO_FONTS, "InstrumentSerif-Regular.ttf")
        if not os.path.exists(self.serif):
            sys.exit(f"Instrument Serif not found at {self.serif} (pass --fonts DIR)")
        self.cjk, fam = fc("Noto Serif CJK JP")
        if "Noto Serif CJK" not in fam:
            sys.exit(f"Noto Serif CJK JP not installed (fc-match gave '{fam}'): apt-get install fonts-noto-cjk")
        self.arabic, fam = fc("Noto Naskh Arabic")
        if "Noto Naskh Arabic" not in fam:
            sys.exit(f"Noto Naskh Arabic not installed (fc-match gave '{fam}'): apt-get install fonts-noto-core")
        if not features.check("raqm"):
            sys.exit("Pillow has no libraqm: Arabic headlines would not be shaped (pip install pillow; apt-get install libraqm0)")

    def get(self, lang, size):
        if lang == "ja":
            # The JP face inside the collection.
            for i in range(16):
                try:
                    f = ImageFont.truetype(self.cjk, size, index=i)
                except OSError:
                    break
                if "JP" in " ".join(f.getname()):
                    return f
            return ImageFont.truetype(self.cjk, size)
        if lang == "ar":
            return ImageFont.truetype(self.arabic, size, layout_engine=ImageFont.Layout.RAQM)
        return ImageFont.truetype(self.serif, size)


def text_kw(lang):
    return {"direction": "rtl", "language": "ar"} if lang == "ar" else {}


LATIN = re.compile(r"[A-Za-z][A-Za-z’']*")


def runs(line, lang):
    """An Arabic headline that names the plan ("Practice") has a Latin run, which Noto Naskh Arabic
    cannot draw (it has no Latin letters): split it into (text, is_latin) runs in reading order."""
    if lang != "ar" or not LATIN.search(line):
        return [(line, False)]
    out, pos = [], 0
    for m in LATIN.finditer(line):
        if m.start() > pos:
            out.append((line[pos:m.start()], False))
        out.append((m.group(0), True))
        pos = m.end()
    if pos < len(line):
        out.append((line[pos:], False))
    return out


def line_width(draw, line, lang, font, latin):
    return sum(draw.textlength(t, font=latin if is_latin else font, **({} if is_latin else text_kw(lang))) for t, is_latin in runs(line, lang))


def draw_line(draw, line, lang, font, latin, centre_x, baseline):
    """One headline line, centred, on a common baseline. Right to left for Arabic: the runs are
    laid from the right edge in reading order (each Latin word is one left-to-right run)."""
    parts = runs(line, lang)
    total = line_width(draw, line, lang, font, latin)
    if lang != "ar":
        draw.text((centre_x - total / 2, baseline), line, font=font, fill=INK, anchor="ls")
        return
    x = centre_x + total / 2
    for t, is_latin in parts:
        f = latin if is_latin else font
        kw = {} if is_latin else text_kw(lang)
        w = draw.textlength(t, font=f, **kw)
        draw.text((x, baseline), t, font=f, fill=INK, anchor="rs", **kw)
        x -= w


def wrap(draw, text, font, width, lang, latin):
    """Hand breaks win; else one line if it fits, else the most balanced two lines, else greedy."""
    if "\n" in text:
        return text.split("\n")
    units = list(text) if lang == "ja" else text.split(" ")
    sep = "" if lang == "ja" else " "
    measure = lambda t: line_width(draw, t, lang, font, latin)
    if measure(text) <= width:
        return [text]
    best, best_diff = None, None
    for i in range(1, len(units)):
        a, b = sep.join(units[:i]), sep.join(units[i:])
        wa, wb = measure(a), measure(b)
        if wa <= width and wb <= width and (best_diff is None or abs(wa - wb) < best_diff):
            best, best_diff = [a, b], abs(wa - wb)
    if best:
        return best
    lines, cur = [], ""
    for u in units:
        t = (cur + sep + u) if cur else u
        if measure(t) <= width:
            cur = t
        else:
            lines.append(cur)
            cur = u
    lines.append(cur)
    return lines


def rounded_mask(size, radius):
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, size[0] - 1, size[1] - 1), radius=radius, fill=255)
    return m


def device(shot, kind, screen_w):
    """The screen inside a drawn device: graphite body, polished rim, side buttons, and for the
    iPhone the Dynamic Island (the simulator's screenshot leaves its place empty). Returns an RGBA
    image and the body's box inside it (buttons stick out a little)."""
    sw = screen_w
    sh = round(shot.height * sw / shot.width)
    screen = shot.resize((sw, sh), Image.LANCZOS)
    if kind == "phone":
        bezel = round(sw * 0.030)
        r_screen = round(sw * 0.125)
    else:
        bezel = round(sw * 0.036)
        r_screen = round(sw * 0.032)
    bw, bh = sw + 2 * bezel, sh + 2 * bezel
    r_body = r_screen + bezel
    pad = round(sw * 0.012)  # room for the side buttons
    img = Image.new("RGBA", (bw + 2 * pad, bh + 2 * pad), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    x0, y0 = pad, pad
    # Side buttons first, so the body covers their inner half.
    btn = (44, 47, 50, 255)
    t = max(4, round(sw * 0.008))
    if kind == "phone":
        for top, length in ((0.165, 0.055), (0.245, 0.10), (0.365, 0.10)):  # action, volume up, volume down
            yy = y0 + round(bh * top)
            d.rounded_rectangle((x0 - t, yy, x0 + t, yy + round(bh * length)), radius=t, fill=btn)
        for top, length in ((0.255, 0.135), (0.62, 0.07)):  # side button, camera control
            yy = y0 + round(bh * top)
            d.rounded_rectangle((x0 + bw - t, yy, x0 + bw + t, yy + round(bh * length)), radius=t, fill=btn)
    else:
        d.rounded_rectangle((x0 + bw - round(bw * 0.17), y0 - t, x0 + bw - round(bw * 0.07), y0 + t), radius=t, fill=btn)  # top button
        for top in (0.12, 0.19):  # volume
            yy = y0 + round(bh * top)
            d.rounded_rectangle((x0 + bw - t, yy, x0 + bw + t, yy + round(bh * 0.055)), radius=t, fill=btn)
    # Body, rim, and a hairline of black where glass meets metal.
    d.rounded_rectangle((x0, y0, x0 + bw - 1, y0 + bh - 1), radius=r_body, fill=BODY + (255,))
    rim = max(3, round(sw * 0.004))
    d.rounded_rectangle((x0, y0, x0 + bw - 1, y0 + bh - 1), radius=r_body, outline=EDGE + (255,), width=rim)
    d.rounded_rectangle((x0 + rim, y0 + rim, x0 + bw - 1 - rim, y0 + bh - 1 - rim), radius=r_body - rim, outline=(8, 9, 10, 255), width=max(2, rim // 2))
    sx, sy = x0 + bezel, y0 + bezel
    img.paste(screen, (sx, sy), rounded_mask((sw, sh), r_screen))
    if kind == "phone":
        # Dynamic Island: about 126 x 37 pt on a 440 pt wide screen, 11 pt from the top.
        iw, ih = round(sw * 0.286), round(sw * 0.084)
        iy = sy + round(sw * 0.025)
        d.rounded_rectangle((sx + (sw - iw) // 2, iy, sx + (sw + iw) // 2, iy + ih), radius=ih // 2, fill=(0, 0, 0, 255))
    else:
        # Front camera on the long edge (iPad Pro, portrait: the right-hand bezel).
        cr = max(5, round(bezel * 0.16))
        cx, cy = x0 + bw - bezel // 2, y0 + bh // 2
        d.ellipse((cx - cr, cy - cr, cx + cr, cy + cr), fill=(14, 16, 18, 255))
    return img, (x0, y0, bw, bh, r_body)


def looks_unfinished(shot_path):
    """A capture taken before the screen was drawn: the launch screen is almost only paper. Real
    store screens are at most about half paper (measured on every screen of a run)."""
    im = Image.open(shot_path).convert("RGB").resize((132, 287))
    paper = sum(1 for p in im.getdata() if abs(p[0] - PAPER[0]) < 6 and abs(p[1] - PAPER[1]) < 6 and abs(p[2] - PAPER[2]) < 6)
    return paper / (132 * 287) > 0.85


def compose(shot_path, caption, lang, kind, fonts):
    W, H = SIZES[kind]
    canvas = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(canvas)
    # A wide sand field behind the lower part, so the device sits on something, not in a void.
    d.ellipse((-int(W * 0.6), int(H * 0.52), int(W * 1.6), int(H * 1.6)), fill=SAND)

    # Headline: the serif, ink, centred, at most two lines (three only where set by hand).
    margin = int(W * (0.075 if kind == "phone" else 0.11))
    size = int(W * (0.080 if kind == "phone" else 0.054))
    if lang == "ja":
        size = int(size * 0.84)
    font, latin = fonts.get(lang, size), fonts.get("en", size)
    lines = wrap(d, caption, font, W - 2 * margin, lang, latin)
    while "\n" not in caption and len(lines) > 2 and size > 48:
        size -= 4
        font, latin = fonts.get(lang, size), fonts.get("en", size)
        lines = wrap(d, caption, font, W - 2 * margin, lang, latin)
    line_h = int(size * (1.30 if lang in ("ja", "ar") else 1.12))
    first = int(H * 0.058) + int(size * 0.92)
    rule_gap = int(size * (0.75 if lang == "ar" else 0.55))
    rule_w, rule_h = int(W * 0.055), max(6, int(H * 0.0028))
    # Every screenshot of a set keeps its device at the same height, whether its headline has one
    # line or two (side by side in the store, the devices line up): a one-line headline sits in
    # the middle of the two-line space.
    two_line_rule = first + line_h + rule_gap
    baseline = first + (line_h // 2 if len(lines) == 1 else 0)
    for line in lines:
        draw_line(d, line, lang, font, latin, W / 2, baseline)
        baseline += line_h
    # The site's section rule under the headline.
    ry = baseline - line_h + rule_gap
    d.rounded_rectangle(((W - rule_w) / 2, ry, (W + rule_w) / 2, ry + rule_h), radius=rule_h // 2, fill=TEAL)

    # The device under it, as large as the space allows, never cut off.
    shot = Image.open(shot_path).convert("RGB")
    dev_top = max(two_line_rule, ry) + rule_h + int(H * 0.034)
    bottom = int(H * 0.035)
    avail_h = H - dev_top - bottom
    avail_w = W - 2 * int(W * (0.10 if kind == "phone" else 0.09))
    ratio = shot.height / shot.width
    bezel_k = 0.030 if kind == "phone" else 0.036
    # body height = screen_w * (ratio + 2 * bezel_k); body width = screen_w * (1 + 2 * bezel_k)
    screen_w = int(min(avail_h / (ratio + 2 * bezel_k), avail_w / (1 + 2 * bezel_k)))
    dev, (bx, by, bw, bh, br) = device(shot, kind, screen_w)
    x = (W - dev.width) // 2
    yd = dev_top - by
    # One soft shadow under the body, as the site's cards.
    shadow = Image.new("L", (W, H), 0)
    off = int(H * 0.008)
    ImageDraw.Draw(shadow).rounded_rectangle((x + bx, yd + by + off, x + bx + bw, yd + by + bh + off), radius=br, fill=95)
    shadow = shadow.filter(ImageFilter.GaussianBlur(int(W * 0.03)))
    canvas.paste(Image.new("RGB", (W, H), (58, 48, 38)), (0, 0), shadow)
    canvas.paste(dev, (x, yd), dev)
    return canvas


def sheet(paths, out):
    thumbs = [Image.open(p).convert("RGB") for p in paths]
    h = 1100
    thumbs = [t.resize((int(t.width * h / t.height), h), Image.LANCZOS) for t in thumbs]
    gap = 24
    w = sum(t.width for t in thumbs) + gap * (len(thumbs) + 1)
    s = Image.new("RGB", (w, h + 2 * gap), (200, 200, 200))
    x = gap
    for t in thumbs:
        s.paste(t, (x, gap))
        x += t.width + gap
    s.save(out, quality=82)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("inp")
    ap.add_argument("out")
    ap.add_argument("--fonts", default="")
    ap.add_argument("--sheets", action="store_true", help="also write contact sheets to <out>/_sheets (for review, not for upload)")
    a = ap.parse_args()
    fonts = Fonts(a.fonts)
    for lang in LANGS:
        assert len(CAPTIONS[lang]) == len(ORDER), lang
    made, missing, unfinished = 0, [], []
    jobs = [("phone", lang, lang) for lang in LANGS] + [("ipad", "en", "ipad-en")]
    for kind, lang, folder in jobs:
        src = os.path.join(a.inp, kind, lang)
        if not os.path.isdir(src):
            print(f"skip {kind}/{lang}: no input")
            continue
        os.makedirs(os.path.join(a.out, folder), exist_ok=True)
        written = []
        for n, screen in enumerate(ORDER, 1):
            p = os.path.join(src, f"{screen}.png")
            if not os.path.exists(p):
                missing.append(f"{kind}/{lang}/{screen}")
                continue
            if looks_unfinished(p):
                unfinished.append(f"{kind}/{lang}/{screen}")
            img = compose(p, CAPTIONS[lang][n - 1], lang, kind, fonts)
            assert img.size == SIZES[kind] and img.mode == "RGB"
            dst = os.path.join(a.out, folder, f"{n}-{screen}.png")
            img.save(dst, optimize=True)
            written.append(dst)
            made += 1
        if a.sheets and written:
            os.makedirs(os.path.join(a.out, "_sheets"), exist_ok=True)
            sheet(written, os.path.join(a.out, "_sheets", f"{folder}.jpg"))
    for m in missing:
        print(f"missing {m}")
    for u in unfinished:
        print(f"ERROR: {u} looks like the launch screen (captured before the screen was drawn)")
    if unfinished:
        with open(os.path.join(a.out, "_problems.txt"), "w") as f:
            f.write("\n".join(f"launch screen: {u}" for u in unfinished) + "\n")
    print(f"{made} screenshots written to {a.out}")
    return 1 if made == 0 or unfinished else 0


if __name__ == "__main__":
    sys.exit(main())
