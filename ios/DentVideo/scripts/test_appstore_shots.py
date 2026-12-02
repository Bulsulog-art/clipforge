#!/usr/bin/env python3
"""Checks for appstore_shots.py, run by the CI job store-frames before it composes the real set.

    python3 ios/DentVideo/scripts/test_appstore_shots.py

A synthetic screen goes through the same compose() as the store set: exact App Store sizes, RGB
without alpha, a headline in the top band, the device below it and never cut off, Arabic headlines
that name the plan drawn as Arabic and Latin runs, and the captions' house rules (one per screen in
every language, no digits, no em dash, no claims).
"""
import os
import re
import sys
import tempfile
import unittest

from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import appstore_shots as shots  # noqa: E402


class AppStoreShotsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fonts = shots.Fonts("")
        cls.tmp = tempfile.mkdtemp()

    def screen(self, kind):
        w, h = shots.SIZES[kind]
        img = Image.new("RGB", (w, h), (250, 247, 242))
        # A red bar at the very top and bottom of the screen: both must survive the framing.
        d = ImageDraw.Draw(img)
        d.rectangle((0, 0, w, 40), fill=(200, 30, 30))
        d.rectangle((0, h - 40, w, h), fill=(200, 30, 30))
        p = os.path.join(self.tmp, f"{kind}.png")
        img.save(p)
        return p

    def test_sizes_mode_headline_and_device(self):
        for kind in ("phone", "ipad"):
            for lang in ("en", "ja", "ar", "pl"):
                img = shots.compose(self.screen(kind), shots.CAPTIONS[lang][3], lang, kind, self.fonts)
                w, h = shots.SIZES[kind]
                self.assertEqual(img.size, (w, h), (kind, lang))
                self.assertEqual(img.mode, "RGB")
                # Headline: ink pixels in the top band.
                top = img.crop((0, 0, w, int(h * 0.17))).convert("L")
                self.assertLess(top.getextrema()[0], 80, f"{kind} {lang}: no headline")
                # The screen's red bars, top and bottom, are inside the canvas: nothing cut off.
                reds = [y for y in range(h) if img.getpixel((w // 2, y))[0] > 150 and img.getpixel((w // 2, y))[1] < 80]
                self.assertTrue(reds, f"{kind} {lang}: screen not drawn")
                self.assertGreater(min(reds), int(h * 0.15), "the device starts under the headline")
                self.assertLess(max(reds), h - int(h * 0.02), "the device ends above the bottom edge")

    def test_a_launch_screen_capture_is_caught(self):
        w, h = shots.SIZES["phone"]
        blank = Image.new("RGB", (w, h), shots.PAPER)
        ImageDraw.Draw(blank).rounded_rectangle((w // 2 - 120, h // 2 - 120, w // 2 + 120, h // 2 + 120), radius=50, fill=shots.TEAL)
        p = os.path.join(self.tmp, "launch.png")
        blank.save(p)
        self.assertTrue(shots.looks_unfinished(p))
        busy = Image.new("RGB", (w, h), (255, 255, 255))
        ImageDraw.Draw(busy).rectangle((0, 0, w, h // 2), fill=shots.TEAL)
        q = os.path.join(self.tmp, "busy.png")
        busy.save(q)
        self.assertFalse(shots.looks_unfinished(q))

    def test_arabic_plan_name_is_a_latin_run(self):
        self.assertEqual(shots.runs("مع Practice، كل فيديو بلغتين", "ar"), [("مع ", False), ("Practice", True), ("، كل فيديو بلغتين", False)])
        self.assertEqual(shots.runs("Your week", "en"), [("Your week", False)])
        self.assertEqual(shots.runs("شاهد، ثم وافق أو ارفض", "ar"), [("شاهد، ثم وافق أو ارفض", False)])

    def test_captions_follow_the_house_rules(self):
        banned = re.compile(r"\bbest\b|#1|\bfree\b|guarantee|discount|en iyi|ücretsiz|kostenlos|gratis|gratuit|無料|مجان|darmow|najlepsz|meilleur|mejor", re.I)
        for lang in shots.LANGS:
            caps = shots.CAPTIONS[lang]
            self.assertEqual(len(caps), len(shots.ORDER), lang)
            for c in caps:
                self.assertIsNone(re.search(r"\d", c), f"{lang}: digit in '{c}'")
                self.assertNotIn("—", c, f"{lang}: em dash")
                self.assertIsNone(banned.search(c), f"{lang}: claim in '{c}'")
            # Screenshot 4 is Practice's: its headline names the plan in every language.
            self.assertIn("Practice", caps[3], lang)


if __name__ == "__main__":
    unittest.main(verbosity=2)
