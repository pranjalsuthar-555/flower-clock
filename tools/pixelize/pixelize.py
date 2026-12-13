"""pixelize: turn any picture into Kenzan pixel art.

What it does, in plain words:
  1. Shrinks the picture to a small pixel grid that you choose (by averaging, so nothing is lost).
  2. Gives every pixel one of our 6 colours only, using a Bayer 4 by 4 dither: where a colour sits between two of
     our colours, the two are mixed as a fixed pattern of square dots, like a halftone print. No blur, no gradients.
  3. Scales the grid back up with nearest neighbour, so every pixel is a crisp square.
  4. Saves a PNG (in assets/ unless you say otherwise). Transparent parts of the picture stay transparent.

Use it:
  python tools/pixelize/pixelize.py references/sky.png --grid 160 --scale 6
  python tools/pixelize/pixelize.py flower.png --grid 64 --scale 4 --out assets/bud-1.png

  --grid N    width of the pixel grid in pixels (the height follows the picture). Default 128.
  --scale N   how many screen pixels each grid pixel becomes, a whole number. Default 4.
  --out FILE  where to save. Default: assets/<picture name>.png
"""

import argparse
import itertools
import os
import sys

import numpy as np
from PIL import Image

# The 6 colours of Kenzan, and nothing else (see CLAUDE.md).
PALETTE = {
    "cobalt blue": (0x2B, 0x59, 0xC3),
    "white": (0xFF, 0xFF, 0xFF),
    "paper cream": (0xF6, 0xF1, 0xE7),
    "sakura pink": (0xF4, 0xB6, 0xC8),
    "hot pink": (0xE8, 0x55, 0x9A),
    "deep navy": (0x1B, 0x21, 0x40),
}
COLOURS = np.array(list(PALETTE.values()), dtype=np.float64)  # 6 x 3

# Bayer 4 by 4: the order in which dots switch on as a colour gets lighter.
BAYER4 = np.array(
    [
        [0, 8, 2, 10],
        [12, 4, 14, 6],
        [3, 11, 1, 9],
        [15, 7, 13, 5],
    ]
)
LEVELS = 16  # a mix of two colours has 16 steps, one per Bayer value
TIDY = 2  # a mix with 2 steps or fewer of the second colour is not worth a lone speckle: it stays one colour

QUANT = 32  # the lookup table remembers 32 shades per channel
SNAP = 40  # a pixel this close to one of our colours (or closer) simply becomes that colour: flat areas stay flat


def _distance(a, b):
    """How different two colours look (weights follow how the eye sees red, green and blue)."""
    d = a - b
    return 0.30 * d[..., 0] ** 2 + 0.59 * d[..., 1] ** 2 + 0.11 * d[..., 2] ** 2


def build_table():
    """For every shade, find the best two of our colours and how much of the second (0..16) to mix in."""
    steps = (np.arange(QUANT) + 0.5) * (256 / QUANT)
    grid = np.stack(np.meshgrid(steps, steps, steps, indexing="ij"), axis=-1).reshape(-1, 3)
    best_err = np.full(len(grid), np.inf)
    first = np.zeros(len(grid), dtype=np.int64)
    second = np.zeros(len(grid), dtype=np.int64)
    level = np.zeros(len(grid), dtype=np.int64)
    for i, j in itertools.combinations(range(len(COLOURS)), 2):
        for k in range(LEVELS + 1):
            mix = COLOURS[i] * (1 - k / LEVELS) + COLOURS[j] * (k / LEVELS)
            err = _distance(grid, mix)
            better = err < best_err
            best_err = np.where(better, err, best_err)
            first = np.where(better, i, first)
            second = np.where(better, j, second)
            level = np.where(better, k, level)
    level = np.where(level <= TIDY, 0, np.where(level >= LEVELS - TIDY, LEVELS, level))
    return first, second, level


_TABLE = None


def dither(rgb):
    """rgb: height x width x 3 (0..255). Returns height x width x 3 using only our 6 colours."""
    global _TABLE
    if _TABLE is None:
        _TABLE = build_table()
    first, second, level = _TABLE
    q = np.clip((rgb.astype(np.int64) * QUANT) // 256, 0, QUANT - 1)
    index = (q[..., 0] * QUANT + q[..., 1]) * QUANT + q[..., 2]
    h, w = index.shape
    bayer = BAYER4[np.arange(h)[:, None] % 4, np.arange(w)[None, :] % 4]
    use_second = level[index] > bayer
    chosen = np.where(use_second, second[index], first[index])
    # flat areas that are already (nearly) one of our colours stay that colour, with no dots
    gaps = np.stack([_distance(rgb.astype(np.float64), c) for c in COLOURS], axis=-1)
    nearest = gaps.argmin(axis=-1)
    chosen = np.where(gaps.min(axis=-1) <= SNAP, nearest, chosen)
    return COLOURS[chosen].astype(np.uint8)


def pixelize(image, grid=128, scale=4):
    """image: a PIL image. Returns a new RGBA PIL image of size (grid*scale) x (height*scale)."""
    if grid < 1 or scale < 1 or int(scale) != scale:
        raise ValueError("grid and scale must be whole numbers of at least 1")
    img = image.convert("RGBA")
    height = max(1, round(img.height * grid / img.width))
    small = img.resize((grid, height), Image.BOX)  # averaging, no blur halo
    data = np.asarray(small)
    colour = dither(data[..., :3])
    out = np.zeros((height, grid, 4), dtype=np.uint8)
    out[..., :3] = colour
    out[..., 3] = np.where(data[..., 3] >= 128, 255, 0)  # a pixel is either there or not
    out[out[..., 3] == 0, :3] = 0
    big = Image.fromarray(out, "RGBA").resize((grid * scale, height * scale), Image.NEAREST)
    return big


def main(argv=None):
    parser = argparse.ArgumentParser(description="Turn a picture into Kenzan pixel art (6 colours, Bayer 4x4 dither).")
    parser.add_argument("picture")
    parser.add_argument("--grid", type=int, default=128)
    parser.add_argument("--scale", type=int, default=4)
    parser.add_argument("--out")
    args = parser.parse_args(argv)
    out = args.out or os.path.join("assets", os.path.splitext(os.path.basename(args.picture))[0] + ".png")
    os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
    result = pixelize(Image.open(args.picture), args.grid, args.scale)
    result.save(out)
    print(f"saved {out}: {result.width} x {result.height} pixels ({args.grid} grid pixels wide, each drawn {args.scale} x {args.scale})")


if __name__ == "__main__":
    sys.exit(main())
