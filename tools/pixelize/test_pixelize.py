"""Tests for pixelize. Run:  python -m unittest discover -s tools/pixelize"""

import os
import sys
import unittest

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
import pixelize as px  # noqa: E402

SIX = {tuple(int(v) for v in c) for c in px.COLOURS}


def solid(rgb, size=(40, 24), alpha=255):
    return Image.new("RGBA", size, tuple(rgb) + (alpha,))


class PixelizeTests(unittest.TestCase):
    def test_only_our_six_colours_come_out(self):
        rng = np.random.default_rng(1)
        noise = Image.fromarray(rng.integers(0, 256, (60, 80, 3), dtype=np.uint8), "RGB")
        out = np.asarray(px.pixelize(noise, grid=40, scale=3))
        used = {tuple(p[:3]) for p in out.reshape(-1, 4)}
        self.assertTrue(used <= SIX, used - SIX)

    def test_the_six_colours_stay_themselves(self):
        for colour in SIX:
            out = np.asarray(px.pixelize(solid(colour), grid=20, scale=1))
            self.assertEqual({tuple(p[:3]) for p in out.reshape(-1, 4)}, {colour})

    def test_size_is_grid_times_scale_and_height_follows(self):
        out = px.pixelize(solid((100, 100, 100), size=(200, 100)), grid=50, scale=6)
        self.assertEqual(out.size, (300, 150))

    def test_every_pixel_is_a_crisp_square_block(self):
        rng = np.random.default_rng(2)
        photo = Image.fromarray(rng.integers(0, 256, (48, 64, 3), dtype=np.uint8), "RGB")
        scale = 5
        out = np.asarray(px.pixelize(photo, grid=16, scale=scale))
        for gy in range(out.shape[0] // scale):
            for gx in range(out.shape[1] // scale):
                block = out[gy * scale:(gy + 1) * scale, gx * scale:(gx + 1) * scale].reshape(-1, 4)
                self.assertTrue((block == block[0]).all())

    def test_a_shade_between_two_colours_becomes_a_dot_pattern_of_those_two(self):
        mid = tuple(int(v) for v in (px.COLOURS[0] + px.COLOURS[1]) / 2)  # halfway cobalt and white
        out = np.asarray(px.pixelize(solid(mid, size=(32, 32)), grid=32, scale=1))
        used = {tuple(p[:3]) for p in out.reshape(-1, 4)}
        self.assertEqual(used, {tuple(int(v) for v in px.COLOURS[0]), tuple(int(v) for v in px.COLOURS[1])})
        blue = (out[..., :3] == px.COLOURS[0].astype(np.uint8)).all(axis=-1)
        self.assertAlmostEqual(blue.mean(), 0.5, delta=0.15)

    def test_the_dots_repeat_every_4_pixels_like_a_halftone(self):
        mid = tuple(int(v) for v in (px.COLOURS[0] + px.COLOURS[1]) / 2)
        out = np.asarray(px.pixelize(solid(mid, size=(32, 32)), grid=32, scale=1))
        self.assertTrue((out[:28, :28] == out[4:32, 4:32]).all())

    def test_lighter_means_fewer_dark_dots(self):
        def dark(shade):
            out = np.asarray(px.pixelize(solid((shade,) * 3, size=(32, 32)), grid=32, scale=1))
            return (out[..., :3].sum(axis=-1) < 300).mean()
        self.assertGreater(dark(60), dark(140))
        self.assertGreater(dark(140), dark(230))

    def test_transparent_stays_transparent_and_is_not_dithered(self):
        img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
        img.paste(Image.new("RGBA", (8, 16), (232, 85, 154, 255)), (0, 0))
        out = np.asarray(px.pixelize(img, grid=16, scale=2))
        self.assertTrue((out[:, 16:, 3] == 0).all())
        self.assertTrue((out[:, :16, 3] == 255).all())

    def test_same_picture_gives_the_same_result(self):
        img = Image.fromarray(np.random.default_rng(3).integers(0, 256, (30, 40, 3), dtype=np.uint8), "RGB")
        self.assertTrue((np.asarray(px.pixelize(img, 20, 2)) == np.asarray(px.pixelize(img, 20, 2))).all())

    def test_bad_sizes_are_refused(self):
        with self.assertRaises(ValueError):
            px.pixelize(solid((0, 0, 0)), grid=0, scale=1)
        with self.assertRaises(ValueError):
            px.pixelize(solid((0, 0, 0)), grid=8, scale=1.5)


if __name__ == "__main__":
    unittest.main()
