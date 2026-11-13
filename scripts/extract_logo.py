#!/usr/bin/env python3
"""
Extract official vector SVG and high-resolution PNG logos for Hacettepe University
from the official Kurumsal Kimlik Guide PDF.

Usage:  python3 extract_logo.py [path/to/kurumsal_kimlik.pdf]

Outputs to ../assets/ and ../assets/svg/ :
  - hacettepe-logo.svg              (2-line official vector lockup: red emblem + dark text)
  - hacettepe-logo-white.svg        (2-line official vector lockup: white text & emblem)
  - hacettepe-logo-horizontal.svg   (1-line horizontal vector lockup)
  - hacettepe-logo-horizontal-white.svg
  - hacettepe-emblem.svg            (Hitit Geyiği emblem in Hacettepe red #B3141F)
  - hacettepe-emblem-white.svg      (Hitit Geyiği emblem in pure white)
  - hacettepe-logo.png              (High-res 360 DPI transparent PNG)
  - hacettepe-logo-transparent.png  (High-res transparent PNG)
  - hacettepe-emblem.png            (High-res transparent emblem PNG)
  - logo.b64                        (Base64 data URI of the vector SVG for CSS embedding)

Requires: pip install pymupdf pillow
"""
import base64
import pathlib
import sys
import fitz

ASSETS = pathlib.Path(__file__).resolve().parent.parent / "assets"
SVG_DIR = ASSETS / "svg"
ASSETS.mkdir(parents=True, exist_ok=True)
SVG_DIR.mkdir(parents=True, exist_ok=True)

pdf_path = sys.argv[1] if len(sys.argv) > 1 else "/tmp/hacettepe_kurumsal_kimlik.pdf"

if not pathlib.Path(pdf_path).exists():
    import urllib.request
    print(f"Downloading official Kurumsal Kimlik PDF from hacettepe.edu.tr...")
    url = "https://www.hacettepe.edu.tr/fs/hakkinda/kurumsalkimlikkilavuzu/kurumsal_kimlik.pdf"
    urllib.request.urlretrieve(url, pdf_path)

doc = fitz.open(pdf_path)
page = doc[8]  # Page 9 has vector marks


def extract_svg_paths(drawings, bbox):
    min_x, min_y = bbox.x0, bbox.y0
    paths = []
    for d in drawings:
        fill = d.get("fill")
        stroke = d.get("color")
        d_str = []
        curr_pt = None
        for it in d["items"]:
            op = it[0]
            if op == "l":
                p1, p2 = it[1], it[2]
                if curr_pt is None or abs(curr_pt.x - p1.x) > 0.001 or abs(curr_pt.y - p1.y) > 0.001:
                    if curr_pt is not None:
                        d_str.append("Z")
                    d_str.append(f"M {p1.x - min_x:.3f} {p1.y - min_y:.3f}")
                d_str.append(f"L {p2.x - min_x:.3f} {p2.y - min_y:.3f}")
                curr_pt = p2
            elif op == "c":
                p1, p2, p3, p4 = it[1], it[2], it[3], it[4]
                if curr_pt is None or abs(curr_pt.x - p1.x) > 0.001 or abs(curr_pt.y - p1.y) > 0.001:
                    if curr_pt is not None:
                        d_str.append("Z")
                    d_str.append(f"M {p1.x - min_x:.3f} {p1.y - min_y:.3f}")
                d_str.append(f"C {p2.x - min_x:.3f} {p2.y - min_y:.3f} {p3.x - min_x:.3f} {p3.y - min_y:.3f} {p4.x - min_x:.3f} {p4.y - min_y:.3f}")
                curr_pt = p4
            elif op == "re":
                r = it[1]
                x, y, w, h = r.x0 - min_x, r.y0 - min_y, r.width, r.height
                d_str.append(f"M {x:.3f} {y:.3f} H {x+w:.3f} V {y+h:.3f} H {x:.3f} Z")
                curr_pt = None
        if d_str and not d_str[-1].endswith("Z"):
            d_str.append("Z")
        paths.append({"d": " ".join(d_str), "fill": fill, "stroke": stroke})
    return paths


def build_svg(paths, width, height, red="#B3141F", dark="#0E2A1D", mode="color"):
    elements = []
    for p in paths:
        fill = p["fill"]
        if fill is None:
            color = "none"
        elif mode == "white":
            color = "#FFFFFF"
        elif fill[0] > 0.8 and fill[1] > 0.8 and fill[2] > 0.8:
            color = "#FFFFFF"
        elif fill[0] > 0.8:
            color = red
        else:
            color = dark
        elements.append(f'<path d="{p["d"]}" fill="{color}" fill-rule="evenodd"/>')

    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width:.3f} {height:.3f}" '
        f'width="{width:.3f}" height="{height:.3f}">\n'
        f'  {"".join(elements)}\n</svg>'
    )


# 1. 2-line lockup
bbox_2line = fitz.Rect(666.142, 153.700, 922.495, 213.228)
drawings_2line = [d for d in page.get_drawings() if bbox_2line.contains(d["rect"])]
paths_2line = extract_svg_paths(drawings_2line, bbox_2line)

svg_2line = build_svg(paths_2line, bbox_2line.width, bbox_2line.height)
svg_2line_w = build_svg(paths_2line, bbox_2line.width, bbox_2line.height, mode="white")

(ASSETS / "hacettepe-logo.svg").write_text(svg_2line)
(ASSETS / "hacettepe-logo-white.svg").write_text(svg_2line_w)
(SVG_DIR / "hacettepe-logo.svg").write_text(svg_2line)
(SVG_DIR / "hacettepe-logo-white.svg").write_text(svg_2line_w)

# 2. Standalone emblem
bbox_emblem = fitz.Rect(666.142, 153.700, 705.767, 213.228)
paths_emblem = extract_svg_paths(drawings_2line[:3], bbox_emblem)
svg_emblem = build_svg(paths_emblem, bbox_emblem.width, bbox_emblem.height)
svg_emblem_w = build_svg(paths_emblem, bbox_emblem.width, bbox_emblem.height, mode="white")

(ASSETS / "hacettepe-emblem.svg").write_text(svg_emblem)
(ASSETS / "hacettepe-emblem-white.svg").write_text(svg_emblem_w)
(SVG_DIR / "hacettepe-emblem.svg").write_text(svg_emblem)
(SVG_DIR / "hacettepe-emblem-white.svg").write_text(svg_emblem_w)

# 3. 1-line lockup
bbox_1line = fitz.Rect(74.675, 156.438, 279.704, 183.898)
drawings_1line = [d for d in page.get_drawings() if bbox_1line.contains(d["rect"])]
paths_1line = extract_svg_paths(drawings_1line, bbox_1line)
svg_1line = build_svg(paths_1line, bbox_1line.width, bbox_1line.height)
svg_1line_w = build_svg(paths_1line, bbox_1line.width, bbox_1line.height, mode="white")

(ASSETS / "hacettepe-logo-horizontal.svg").write_text(svg_1line)
(ASSETS / "hacettepe-logo-horizontal-white.svg").write_text(svg_1line_w)
(SVG_DIR / "hacettepe-logo-horizontal.svg").write_text(svg_1line)
(SVG_DIR / "hacettepe-logo-horizontal-white.svg").write_text(svg_1line_w)

# 4. Raster PNG exports (360 DPI)
page.get_pixmap(clip=bbox_2line, dpi=360, alpha=True).save(ASSETS / "hacettepe-logo.png")
page.get_pixmap(clip=bbox_2line, dpi=360, alpha=True).save(ASSETS / "hacettepe-logo-transparent.png")
page.get_pixmap(clip=bbox_emblem, dpi=360, alpha=True).save(ASSETS / "hacettepe-emblem.png")

# 5. Base64
b64_str = base64.b64encode(svg_2line.encode("utf-8")).decode("utf-8")
(ASSETS / "logo.b64").write_text(b64_str)

print("Successfully generated all official Hacettepe vector and raster assets!")
