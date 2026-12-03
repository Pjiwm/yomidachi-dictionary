"""Regenerate every icon in site/public from the one mark below.

Needs rsvg-convert (librsvg) and magick (ImageMagick 7) on PATH.
Run from anywhere: python3 site/scripts/make_icons.py
"""

import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path

PUBLIC_DIR = Path(__file__).resolve().parent.parent / "public"
ICONS_DIR = PUBLIC_DIR / "icons"

ACCENT = "#b83a2c"
INK = "#ffffff"
CANVAS = 1024

# The book outline and the hiragana yo, drawn on the 1024 canvas and centred on it.
BOOK = '<rect x="108" y="78" width="808" height="868" rx="44" fill="none" stroke="{ink}" stroke-width="{stroke}"/>'
SPINE = '<line x1="238" y1="78" x2="238" y2="946" stroke="{ink}" stroke-width="{stroke}"/>'
YO = (
    '<path fill="{ink}" d="M559.8 600.8L560.3 625.8C560.3 659.8 544.8 675.8 510.3 675.8C467.8 675.8 441.3 663.3 441.3 '
    "637.3C441.3 611.8 467.8 596.3 514.3 596.3C529.8 596.3 544.8 597.8 559.8 600.8ZM608.8 300.8L548.8 300.8C551.8 "
    "311.8 553.3 333.8 553.8 354.8C553.8 376.3 554.3 412.3 554.3 441.8C554.3 470.3 556.3 514.8 557.8 554.3C545.8 "
    "553.3 533.3 552.3 520.8 552.3C432.3 552.3 390.3 590.8 390.3 639.3C390.3 700.8 444.8 723.3 514.8 723.3C588.8 "
    "723.3 612.8 685.3 612.8 642.8L612.3 616.3C660.8 635.3 703.3 666.8 733.8 697.3L763.8 650.3C728.8 617.8 673.8 "
    "582.8 609.8 564.8C607.8 523.8 604.8 477.8 604.8 445.8C645.3 444.8 707.3 442.3 750.8 437.8L748.8 390.8C705.8 "
    '395.8 644.8 398.3 604.8 398.8L604.8 354.8C605.3 337.8 606.8 313.3 608.8 300.8Z"/>'
)


@dataclass(frozen=True)
class Tile:
    """An accent square with the mark on it."""

    mark_scale: float
    corner_radius: int = 0
    stroke: int = 46

    def svg(self) -> str:
        half = CANVAS / 2
        mark = (BOOK + SPINE + YO).format(ink=INK, stroke=self.stroke)
        return (
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {CANVAS} {CANVAS}">'
            "<title>Yomidachi Dictionary</title>"
            f'<rect width="{CANVAS}" height="{CANVAS}" rx="{self.corner_radius}" fill="{ACCENT}"/>'
            f'<g transform="translate({half} {half}) scale({self.mark_scale}) translate(-{half} -{half})">{mark}</g>'
            "</svg>"
        )


# Desktop browsers and operating systems show the "any" icon as is, so it
# carries its own corners like a native app icon.
DESKTOP = Tile(mark_scale=0.58, corner_radius=200)
# Phone launchers do their own rounding and set a transparent icon on a white
# tile, so these are opaque squares. Android may crop to the central 80% circle.
MASKABLE = Tile(mark_scale=0.44)
# iOS rounds the corners itself and never crops further.
APPLE_TOUCH = Tile(mark_scale=0.58)
# A browser tab shows the file as is, so only these carry their own corners.
FAVICON = Tile(mark_scale=0.66, corner_radius=224)
# At 16px a 46-unit stroke is under one pixel and the book outline vanishes.
FAVICON_SMALL = Tile(mark_scale=0.7, corner_radius=224, stroke=72)

OPAQUE_ICONS: list[tuple[str, Tile, int]] = [
    ("icon-192-maskable.png", MASKABLE, 192),
    ("icon-512-maskable.png", MASKABLE, 512),
    ("apple-touch-icon.png", APPLE_TOUCH, 180),
]
ROUNDED_ICONS: list[tuple[str, Tile, int]] = [
    ("icon-192.png", DESKTOP, 192),
    ("icon-512.png", DESKTOP, 512),
]
FAVICON_PNGS: list[tuple[str, Tile, int]] = [
    ("favicon-16x16.png", FAVICON_SMALL, 16),
    ("favicon-32x32.png", FAVICON_SMALL, 32),
    ("favicon-48x48.png", FAVICON, 48),
]


def rasterize(tile: Tile, size: int, target: Path) -> None:
    subprocess.run(
        ["rsvg-convert", "--width", str(size), "--height", str(size), "--output", str(target)],
        input=tile.svg().encode(),
        check=True,
    )


def drop_alpha(target: Path) -> None:
    """Some launchers treat any alpha channel as transparency, even a fully opaque one."""
    subprocess.run(
        ["magick", str(target), "-background", ACCENT, "-alpha", "remove", "-alpha", "off", str(target)],
        check=True,
    )


def main() -> None:
    ICONS_DIR.mkdir(parents=True, exist_ok=True)

    for name, tile, size in OPAQUE_ICONS:
        rasterize(tile, size, ICONS_DIR / name)
        drop_alpha(ICONS_DIR / name)

    for name, tile, size in ROUNDED_ICONS + FAVICON_PNGS:
        rasterize(tile, size, ICONS_DIR / name)

    (ICONS_DIR / "favicon.svg").write_text(FAVICON.svg() + "\n", encoding="utf-8")

    # Browsers and crawlers ask for /favicon.ico unprompted, so it sits at the site root.
    with tempfile.TemporaryDirectory() as scratch:
        layers = []
        for _, tile, size in FAVICON_PNGS:
            layer = Path(scratch) / f"{size}.png"
            rasterize(tile, size, layer)
            layers.append(str(layer))
        subprocess.run(["magick", *layers, str(PUBLIC_DIR / "favicon.ico")], check=True)

    print(f"Wrote icons to {ICONS_DIR} and {PUBLIC_DIR / 'favicon.ico'}")


if __name__ == "__main__":
    main()
