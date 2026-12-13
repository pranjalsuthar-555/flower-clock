"""pixelize: turn any picture into Kenzan pixel art.

What it does, in plain words:
  1. Shrinks the picture to a small pixel grid that you choose (by averaging, so nothing is lost).
  2. Gives every pixel one of our 7 colours only, using a Bayer 4 by 4 dither: where a colour sits between two of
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

# The 7 colours of Kenzan, and nothing else (see CLAUDE.md).
PALETTE = {
    "cobalt blue": (0x2B, 0x59, 0xC3),
    "white": (0xFF, 0xFF, 0xFF),
    "paper cream": (0xF6, 0xF1, 0xE7),
    "sakura pink": (0xF4, 0xB6, 0xC8),
    "hot pink": (0xE8, 0x55, 0x9A),
    "deep navy": (0x1B, 0x21, 0x40),
    "leaf green": (0x4F, 0x8B, 0x4C),  # leaves and stems only
}
COLOURS = np.array(list(PALETTE.values()), dtype=np.float64)  # 7 x 3
BLUE = 0  # index of cobalt blue in COLOURS (skies only: flowers never use it)
GREEN = 6  # index of leaf green (leaves and stems only)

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
    """rgb: height x width x 3 (0..255). Returns height x width x 3 using only our 7 colours."""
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


# ---------------------------------------------------------------- flat sticker pictures (flowers, rooms)
NAVY = 5  # index of deep navy in COLOURS
OUTLINE_SHARE = 0.30  # a pixel that is at least this much navy becomes navy, so thin outlines never break up
BACKGROUND_REACH = 48  # how far from pure white still counts as background (flood-filled from the corners)


def cut_out(image, margin=0.04):
    """Make the plain background transparent (from the corners inwards) and crop to a square around what is left."""
    from PIL import ImageDraw

    img = image.convert("RGBA")
    w, h = img.size
    for corner in ((0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)):
        if img.getpixel(corner)[3] != 0:
            ImageDraw.floodfill(img, corner, (0, 0, 0, 0), thresh=BACKGROUND_REACH)
    box = img.getchannel("A").point(lambda a: 255 if a >= 128 else 0).getbbox()
    if box is None:
        raise ValueError("nothing is left after cutting out the background")
    left, top, right, bottom = box
    side = max(right - left, bottom - top)
    pad = round(side * margin)
    side += 2 * pad
    cx, cy = (left + right) / 2, (top + bottom) / 2
    x0, y0 = round(cx - side / 2), round(cy - side / 2)
    out = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    out.paste(img, (-x0, -y0))
    return out


def flatten(image, grid=64, scale=4, shade=0, allow_blue=False, allow_green=False):
    """image: a PIL image (already cut out). Every grid pixel takes the colour that covers most of it.

    shade: 0 keeps every area flat. 1 or more also softens the colours inside a shape over that many grid pixels and
    then dithers them with the Bayer 4 by 4 pattern, so changes of colour become square dots like the sky.
    Outlines stay solid navy. allow_blue: cobalt blue is for skies, so flowers skip it (it only appears from blurry edges).
    """
    if grid < 1 or scale < 1 or int(scale) != scale:
        raise ValueError("grid and scale must be whole numbers of at least 1")
    work = 8  # look at 8 x 8 source pixels for every grid pixel
    big = image.convert("RGBA").resize((grid * work, max(1, round(image.height * grid / image.width)) * work), Image.BOX)
    data = np.asarray(big)
    rgb = data[..., :3].astype(np.float64)
    gaps = np.stack([_distance(rgb, c) for c in COLOURS], axis=-1)
    if not allow_blue:
        gaps[..., BLUE] = np.inf
    if not allow_green:
        gaps[..., GREEN] = np.inf
    index = gaps.argmin(axis=-1)
    index = np.where(data[..., 3] < 128, len(COLOURS), index)  # len(COLOURS) means "transparent"
    height = index.shape[0] // work
    blocks = index.reshape(height, work, grid, work).transpose(0, 2, 1, 3).reshape(height, grid, work * work)
    counts = np.stack([(blocks == k).sum(axis=-1) for k in range(len(COLOURS) + 1)], axis=-1)
    total = work * work
    result = counts[..., : len(COLOURS)].argmax(axis=-1)
    result = np.where(counts[..., NAVY] >= OUTLINE_SHARE * total, NAVY, result)
    clear = counts[..., len(COLOURS)] > total / 2
    out = np.zeros((height, grid, 4), dtype=np.uint8)
    out[..., :3] = COLOURS[result].astype(np.uint8)
    if shade:
        weight = ((index != NAVY) & (index != len(COLOURS))).astype(np.float64)  # fill pixels only
        cells = (rgb * weight[..., None]).reshape(height, work, grid, work, 3).sum(axis=(1, 3))
        mass = weight.reshape(height, work, grid, work).sum(axis=(1, 3))
        soft_sum, soft_mass = np.zeros_like(cells), np.zeros_like(mass)
        padded_c = np.pad(cells, ((shade, shade), (shade, shade), (0, 0)))
        padded_m = np.pad(mass, shade)
        for dy in range(2 * shade + 1):
            for dx in range(2 * shade + 1):
                soft_sum += padded_c[dy : dy + height, dx : dx + grid]
                soft_mass += padded_m[dy : dy + height, dx : dx + grid]
        fill = soft_sum / np.maximum(soft_mass, 1)[..., None]
        dots = dither(np.clip(fill.round(), 0, 255).astype(np.uint8))
        use = (mass > 0) & (result != NAVY) & ~clear
        banned = np.zeros(dots.shape[:2], dtype=bool)  # dots must not bring in a colour this picture should not have
        for colour, allowed in ((BLUE, allow_blue), (GREEN, allow_green)):
            if not allowed:
                banned |= (dots == COLOURS[colour].astype(np.uint8)).all(axis=-1)
        use &= ~banned
        out[..., :3] = np.where(use[..., None], dots, out[..., :3])
    out[..., 3] = np.where(clear, 0, 255)
    out[clear, :3] = 0
    return Image.fromarray(out, "RGBA").resize((grid * scale, height * scale), Image.NEAREST)


def main(argv=None):
    parser = argparse.ArgumentParser(description="Turn a picture into Kenzan pixel art (7 colours, Bayer 4x4 dither).")
    parser.add_argument("picture")
    parser.add_argument("--grid", type=int, default=128)
    parser.add_argument("--scale", type=int, default=4)
    parser.add_argument("--out")
    parser.add_argument("--flat", action="store_true", help="sticker picture: cut out the background, keep outlines solid")
    parser.add_argument("--shade", type=int, default=1, help="with --flat: 0 = flat colours, 1 or 2 = Bayer dots where colours change (default 1)")
    parser.add_argument("--fit", type=float, default=0.92, help="with --flat: how much of the frame the picture fills, 0.2 to 1 (default 0.92). Use smaller values for buds so they grow from stage to stage")
    parser.add_argument("--blue", action="store_true", help="with --flat: allow cobalt blue (flowers do not need it)")
    parser.add_argument("--green", action="store_true", help="with --flat: allow leaf green (for leaves and stems)")
    args = parser.parse_args(argv)
    out = args.out or os.path.join("assets", os.path.splitext(os.path.basename(args.picture))[0] + ".png")
    os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
    picture = Image.open(args.picture)
    if args.flat:
        if not 0.2 <= args.fit <= 1:
            parser.error("--fit must be between 0.2 and 1")
        margin = (1 / args.fit - 1) / 2
        result = flatten(cut_out(picture, margin), args.grid, args.scale, args.shade, args.blue, args.green)
    else:
        result = pixelize(picture, args.grid, args.scale)
    result.save(out)
    print(f"saved {out}: {result.width} x {result.height} pixels ({args.grid} grid pixels wide, each drawn {args.scale} x {args.scale})")


if __name__ == "__main__":
    sys.exit(main())
