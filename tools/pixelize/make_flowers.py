"""make_flowers: draw the water lily's 6 growth stages for the 3 widget sizes (Small, Medium, Large) on every common screen scale.

Why many sets: the window is 280, 360 or 440 points wide, and every pixel must be a whole-number square on the real
screen. At 125 percent Windows scaling Medium is 450 real pixels, which is 150 x 3, and so on. The raw AI pictures (in references/generated, not in git)
are cleaned again for each size, so nothing is lost and no credits are used.

  python tools/pixelize/make_flowers.py
"""

import os
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
import pixelize as px  # noqa: E402

RAW = "references/generated"
OUT = "src/assets/flowers"
# stage number: (raw picture, how much of the frame it fills)  -- the bud is small and grows
STAGES = {
    1: ("lily-bud1-raw.jpg", 0.40),
    2: ("lily-bud2-raw.jpg", 0.52),
    3: ("lily-bud3-raw.jpg", 0.58),
    4: ("lily-bud4-raw.jpg", 0.74),
    5: ("lily-bud5-raw.jpg", 0.86),
    6: ("lily-nb-raw.jpg", 0.96),
}
# every (grid, scale) the app can ask for: Small 280, Medium 360, Large 440 points at Windows scales 100, 125, 150, 200 percent.
# Keep in step with WIDGET_SIZES in src/profile.ts.
SETS = [(140, 2), (175, 2), (140, 3), (140, 4), (120, 3), (150, 3), (135, 4), (120, 6), (110, 4), (110, 5), (110, 6), (110, 8)]


def main():
    os.makedirs(OUT, exist_ok=True)
    for stage, (raw, fit) in STAGES.items():
        picture = Image.open(os.path.join(RAW, raw))
        cut = px.cut_out(picture, (1 / fit - 1) / 2)
        for grid, scale in SETS:
            path = os.path.join(OUT, f"lily-{stage}-{grid}x{scale}.png")
            px.flatten(cut, grid, scale, shade=1).save(path)
            print("saved", path)


if __name__ == "__main__":
    main()
