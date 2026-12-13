"""Tests for pixelize. Run:  python -m unittest discover -s tools/pixelize"""

import os
import sys
import unittest

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
import pixelize as px  # noqa: E402

COLOUR_SET = {tuple(int(v) for v in c) for c in px.COLOURS}


def solid(rgb, size=(40, 24), alpha=255):
    return Image.new("RGBA", size, tuple(rgb) + (alpha,))


class PixelizeTests(unittest.TestCase):
    def test_only_our_seven_colours_come_out(self):
        rng = np.random.default_rng(1)
        noise = Image.fromarray(rng.integers(0, 256, (60, 80, 3), dtype=np.uint8), "RGB")
        out = np.asarray(px.pixelize(noise, grid=40, scale=3))
        used = {tuple(p[:3]) for p in out.reshape(-1, 4)}
        self.assertTrue(used <= COLOUR_SET, used - COLOUR_SET)

    def test_the_seven_colours_stay_themselves(self):
        for colour in COLOUR_SET:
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


class FlatStickerTests(unittest.TestCase):
    def sticker(self):
        """white page, a hot pink square with a thin navy outline, a green stem below it."""
        img = Image.new("RGBA", (200, 200), (255, 255, 255, 255))
        from PIL import ImageDraw
        d = ImageDraw.Draw(img)
        d.rectangle((40, 30, 160, 130), fill=(27, 33, 64, 255))
        d.rectangle((46, 36, 154, 124), fill=(232, 85, 154, 255))
        d.rectangle((95, 130, 105, 180), fill=(79, 139, 76, 255))
        return img

    def test_background_becomes_transparent_and_the_picture_is_cropped_square(self):
        cut = px.cut_out(self.sticker())
        self.assertEqual(cut.width, cut.height)
        self.assertLess(cut.width, 200)
        a = np.asarray(cut)[..., 3]
        self.assertEqual(a[0, 0], 0)
        self.assertEqual(a[a.shape[0] // 2, a.shape[1] // 2], 255)

    def test_only_our_colours_and_outline_stays_solid_navy(self):
        out = np.asarray(px.flatten(px.cut_out(self.sticker()), grid=32, scale=1))
        used = {tuple(p[:3]) for p in out.reshape(-1, 4) if p[3] == 255}
        self.assertTrue(used <= COLOUR_SET, used - COLOUR_SET)
        navy = np.array(px.COLOURS[px.NAVY], dtype=np.uint8)
        opaque = out[..., 3] == 255
        rows = np.where(opaque.any(axis=1))[0]
        top = out[rows[0]]
        self.assertTrue(((top[..., :3] == navy).all(axis=-1) | (top[..., 3] == 0)).all())

    def test_corners_are_transparent_and_scale_makes_square_blocks(self):
        out = np.asarray(px.flatten(px.cut_out(self.sticker()), grid=24, scale=4))
        self.assertEqual(out[0, 0, 3], 0)
        for gy in range(out.shape[0] // 4):
            for gx in range(out.shape[1] // 4):
                block = out[gy * 4:(gy + 1) * 4, gx * 4:(gx + 1) * 4].reshape(-1, 4)
                self.assertTrue((block == block[0]).all())

    def test_an_empty_picture_is_refused(self):
        with self.assertRaises(ValueError):
            px.cut_out(Image.new("RGBA", (20, 20), (255, 255, 255, 255)))


class ShadeTests(unittest.TestCase):
    def petal(self):
        """A white page with a pink-to-hot-pink petal inside a navy outline."""
        img = Image.new("RGB", (80, 80), (255, 255, 255))
        for y in range(10, 70):
            for x in range(10, 70):
                edge = x in (10, 69) or y in (10, 69)
                t = (y - 10) / 60
                pink = tuple(round(a + (b - a) * t) for a, b in zip((0xF4, 0xB6, 0xC8), (0xE8, 0x55, 0x9A)))
                img.putpixel((x, y), (0x1B, 0x21, 0x40) if edge else pink)
        return img

    def test_the_palette_has_seven_colours_including_leaf_green(self):
        self.assertEqual(len(px.COLOURS), 7)
        self.assertIn((0x4F, 0x8B, 0x4C), COLOUR_SET)

    def test_shading_makes_dots_from_our_colours_only(self):
        out = np.asarray(px.flatten(px.cut_out(self.petal()), grid=32, scale=1, shade=1))
        colours = {tuple(int(v) for v in c[:3]) for c in out.reshape(-1, 4) if c[3]}
        self.assertTrue(colours <= COLOUR_SET)
        self.assertGreaterEqual(len(colours), 3)  # navy plus a pink fade made of at least two pinks

    def test_flowers_never_get_blue_or_green_unless_asked(self):
        out = np.asarray(px.flatten(px.cut_out(self.petal()), grid=32, scale=1, shade=1))
        colours = {tuple(int(v) for v in c[:3]) for c in out.reshape(-1, 4) if c[3]}
        self.assertNotIn((0x2B, 0x59, 0xC3), colours)
        self.assertNotIn((0x4F, 0x8B, 0x4C), colours)

    def test_fit_makes_a_small_picture_stay_small(self):
        big = np.asarray(px.flatten(px.cut_out(self.petal(), 0.04), grid=40, scale=1))
        small = np.asarray(px.flatten(px.cut_out(self.petal(), 1.0), grid=40, scale=1))
        self.assertLess((small[..., 3] > 0).sum(), (big[..., 3] > 0).sum())


if __name__ == "__main__":
    unittest.main()
