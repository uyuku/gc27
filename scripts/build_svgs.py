#!/usr/bin/env python3
"""
Generate every standalone SVG used on the GC27 page.

Writes into ../assets/svg/ :
  atom.svg drop.svg naphthalene.svg chain.svg flask.svg cycle.svg leaf.svg
  turbine.svg benzene.svg            (one drawing each, transparent background)
  topo.svg                           (topographic contour lines)
  hero-background.svg                (forest green + contours + all drawings, 1200x800)
  footer-frieze.svg                  (the row of icons in the footer, 1200x120)

All strokes use currentColor, and each file sets color="#A3DBAB" (light green)
on its root element, so recolour a file by editing that one attribute.

Run:  python3 build_svgs.py
"""
import math
import pathlib

OUT = pathlib.Path(__file__).resolve().parent.parent / "assets" / "svg"
OUT.mkdir(parents=True, exist_ok=True)

LIGHT = "#A3DBAB"   # new-growth green
LEAF = "#2B7A4B"    # leaf green
FOREST = "#0E2A1D"  # forest green
FONT = "Source Serif 4, Source Serif Pro, Georgia, serif"
TXT = f'font-family="{FONT}" fill="currentColor" stroke="none"'

# --------------------------------------------------------------------------
# drawings: (viewBox, markup).  Coordinates are centred on 0,0.
# --------------------------------------------------------------------------
BENZENE = (
    '<path d="M0,-44 L38.1,-22 L38.1,22 L0,44 L-38.1,22 L-38.1,-22Z"/>'
    '<path d="M0,-30 L26,-15 M26,15 L0,30 M-26,15 L-26,-15"/>'
)

NAPH = (
    BENZENE
    + f'<g transform="translate(76.2,0)">{BENZENE}</g>'
    + '<path d="M114.3,22 L140,37"/>'
    + f'<text x="146" y="48" font-size="16" font-style="italic" {TXT}>OH</text>'
)

CHAIN = (
    '<path d="M0,0 L40,-24 L80,0 L120,-24 L160,0 M40,-24 L40,-72 M120,-24 L120,-72 M80,0 L80,44"/>'
    + "".join(
        f'<circle cx="{x}" cy="{y}" r="{r}" fill="{FOREST}"/>'
        for x, y, r in [(0, 0, 5), (40, -24, 5), (80, 0, 5), (120, -24, 5), (160, 0, 5),
                        (40, -72, 10), (120, -72, 10), (80, 44, 10)]
    )
    + f'<text x="40" y="-67.5" text-anchor="middle" font-size="12" {TXT}>O</text>'
    + f'<text x="120" y="-67.5" text-anchor="middle" font-size="12" {TXT}>O</text>'
    + f'<text x="80" y="48.5" text-anchor="middle" font-size="12" {TXT}>H</text>'
)

FLASK = (
    '<path d="M-14,-70 V-22 L-52,40 Q-60,54 -44,54 H44 Q60,54 52,40 L14,-22 V-70 M-20,-70 H20"/>'
    '<path d="M-40,24 Q-20,16 0,24 T40,24"/>'
    '<path d="M0,46 C-15,40 -13,24 0,17 C13,24 15,40 0,46Z M0,46 V22"/>'
    '<circle cx="6" cy="-10" r="4"/><circle cx="-4" cy="-34" r="3"/><circle cx="7" cy="-54" r="2.5"/>'
)

CYCLE = (
    '<path d="M8,-45.3 A46,46 0 0 1 43.2,15.7 M35.2,29.6 A46,46 0 0 1 -35.2,29.6 '
    'M-43.2,15.7 A46,46 0 0 1 -8,-45.3"/>'
    '<path d="M52.2,8.4 L43.2,15.7 L41,4.2 M-33.4,41.2 L-35.2,29.6 L-24.2,33.4 '
    'M-18.9,-49.5 L-8,-45.3 L-16.8,-37.7"/>'
    '<path d="M0,14 C-12,8 -10,-8 0,-16 C10,-8 12,8 0,14Z M0,14 V-10"/>'
)

LEAF_D = (
    '<path d="M0,64 C-44,44 -48,-22 0,-64 C48,-22 44,44 0,64Z M0,64 V-50 '
    'M0,28 L-22,10 M0,6 L22,-12 M0,-16 L-16,-30 M0,40 L22,24"/>'
)

ATOM = (
    '<ellipse rx="54" ry="19"/>'
    '<ellipse rx="54" ry="19" transform="rotate(60)"/>'
    '<ellipse rx="54" ry="19" transform="rotate(120)"/>'
    '<circle r="5" fill="currentColor"/>'
    '<circle cx="54" cy="0" r="3.5" fill="currentColor"/>'
    '<g transform="rotate(60)"><circle cx="-9.4" cy="18.7" r="3.5" fill="currentColor"/></g>'
    '<g transform="rotate(120)"><circle cx="-50.7" cy="-6.5" r="3.5" fill="currentColor"/></g>'
)

DROP = (
    '<path d="M0,-44 C22,-14 30,-2 30,14 A30,30 0 0 1 -30,14 C-30,-2 -22,-14 0,-44Z"/>'
    f'<text x="0" y="20" text-anchor="middle" font-size="15" font-style="italic" {TXT}>H₂O</text>'
)

TURBINE = (
    '<path d="M0,0 V96 M-14,96 H14 M0,0 L0,-52 M0,0 L45,26 M0,0 L-45,26"/>'
    '<circle r="4.5"/>'
)

SYMBOLS = {
    "benzene":     ("-50 -50 100 100", BENZENE),
    "naphthalene": ("-50 -55 230 110", NAPH),
    "chain":       ("-15 -90 190 150", CHAIN),
    "flask":       ("-65 -75 130 135", FLASK),
    "cycle":       ("-60 -60 120 120", CYCLE),
    "leaf":        ("-55 -70 110 140", LEAF_D),
    "atom":        ("-60 -60 120 120", ATOM),
    "drop":        ("-36 -50 72 100", DROP),
    "turbine":     ("-50 -58 100 160", TURBINE),
}

STYLE = ('fill="none" stroke="currentColor" stroke-width="{sw}" '
         'stroke-linecap="round" stroke-linejoin="round"')


def svg_open(viewbox, width, height, color=LIGHT, sw=1.5):
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" '
        f'viewBox="{viewbox}" width="{width}" height="{height}" color="{color}" '
        + STYLE.format(sw=sw) + ">\n"
    )


def write(name, text):
    (OUT / name).write_text(text, encoding="utf-8")
    print("wrote", name)


# ---- one file per drawing -------------------------------------------------
for name, (vb, markup) in SYMBOLS.items():
    x, y, w, h = (float(v) for v in vb.split())
    write(f"{name}.svg",
          svg_open(vb, round(w * 2), round(h * 2)) + markup + "\n</svg>\n")


def defs_block():
    return "<defs>\n" + "\n".join(
        f'  <g id="c-{n}">{m}</g>' for n, (_, m) in SYMBOLS.items()
    ) + "\n</defs>\n"


# ---- topographic contours (same maths as the JS in gc27.html) -------------
def ring(cx, cy, r, seed, sq):
    pts = []
    n = 140
    for i in range(n + 1):
        a = i / n * math.pi * 2
        k = (math.sin(3 * a + r * .004 + seed) * .5
             + math.sin(5 * a - r * .006 + seed * 1.7) * .3
             + math.sin(2 * a + r * .002 + seed * .6) * .2)
        rr = r * (1 + .16 * k)
        pts.append(f"{cx + math.cos(a) * rr * 1.35:.1f},{cy + math.sin(a) * rr * sq:.1f}")
    return "M" + "L".join(pts) + "Z"


def topo_group(cx, cy, start, stop, step, seed, sq, stroke, opacity):
    paths = []
    r, i = start, 0
    while r <= stop:
        w = ' stroke-width="2"' if i % 4 == 3 else ""
        paths.append(f'    <path d="{ring(cx, cy, r, seed, sq)}"{w}/>')
        r += step
        i += 1
    return (f'  <g fill="none" stroke="{stroke}" stroke-opacity="{opacity}" stroke-width="1.2">\n'
            + "\n".join(paths) + "\n  </g>\n")


TOPO = (
    topo_group(930, 430, 30, 640, 34, 1.3, .82, LEAF, .4)
    + topo_group(80, 760, 30, 380, 34, 4.1, .8, LEAF, .3)
    + topo_group(930, 430, 64, 640, 136, 1.3, .82, LIGHT, .2)
)

write("topo.svg",
      '<?xml version="1.0" encoding="UTF-8"?>\n'
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800" width="1200" height="800">\n'
      + TOPO + "</svg>\n")

# ---- hero background (poster / banner use) ---------------------------------
HERO_USES = [
    ("atom",  "translate(1105,105)",                  .50),
    ("drop",  "translate(1152,226) scale(.8)",        .45),
    ("naphthalene", "translate(1000,335) scale(1.05)", .42),
    ("leaf",  "translate(1150,452) rotate(24) scale(.72)", .40),
    ("flask", "translate(1030,560) scale(1.5)",       .45),
    ("cycle", "translate(790,605) scale(1.25)",       .42),
    ("chain", "translate(655,62)",                    .32),
]
hero = (
    svg_open("0 0 1200 800", 1200, 800)
    + defs_block()
    + f'<rect width="1200" height="800" fill="{FOREST}" stroke="none"/>\n'
    + TOPO
    + "".join(f'<use xlink:href="#c-{n}" href="#c-{n}" transform="{t}" opacity="{o}"/>\n'
              for n, t, o in HERO_USES)
    + "</svg>\n"
)
write("hero-background.svg", hero)

# ---- footer frieze ---------------------------------------------------------
FRIEZE = [
    ("atom",  "translate(70,60) scale(.62)"),
    ("drop",  "translate(205,66) scale(.62)"),
    ("naphthalene", "translate(345,60) scale(.62)"),
    ("flask", "translate(515,60) scale(.62)"),
    ("cycle", "translate(640,60) scale(.66)"),
    ("leaf",  "translate(755,60) rotate(24) scale(.5)"),
    ("chain", "translate(830,72) scale(.62)"),
    ("turbine", "translate(1010,34) scale(.52)"),
    ("benzene", "translate(1130,60) scale(.62)"),
]
frieze = (
    svg_open("0 0 1200 120", 1200, 120, sw=2)
    + defs_block()
    + "".join(f'<use xlink:href="#c-{n}" href="#c-{n}" transform="{t}"/>\n' for n, t in FRIEZE)
    + "</svg>\n"
)
write("footer-frieze.svg", frieze)
