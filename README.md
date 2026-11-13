# GC27 Conference Website Package, Assets & Scientific Event References

Open `gc27.html` in any modern web browser. It is a clean, responsive single-file webpage designed for the **2nd International Conference on Green Chemistry & Sustainable Technologies (GC27)** hosted by Hacettepe University (August 28–30, 2027, Beytepe Campus, Ankara, Turkey).

All styling, responsive breakpoints, chemistry SVG glyphs, dynamic topographical contour generators, countdown timers, and the **official Hacettepe University vector logos** are included.

---

## Directory Structure

```
gc27-package/
├── gc27.html                         # Complete conference landing page (HTML5 + CSS3 + vanilla JS)
├── README.md                         # Project documentation, brand colors, and asset references
├── original-content/                 # Original promotional content provided for the conference
│   ├── gc27-original-flyer.jpg       # Original graphic poster / flyer (tracks, dates, venue)
│   └── README.md                     # Breakdown of original text, tracks, and metadata
├── assets/
│   ├── hacettepe-logo-en.svg         # Official English lockup: red shield + dark text (#1A1A1A)
│   ├── hacettepe-logo-en-white.svg   # Official English lockup: red shield + white text (#FFFFFF)
│   ├── hacettepe-logo-tr.svg         # Official Turkish lockup: red shield + dark text
│   ├── hacettepe-logo-tr-white.svg   # Official Turkish lockup: red shield + white text
│   ├── hacettepe-logo.svg            # Alias to default English logo
│   ├── hacettepe-logo-white.svg      # Alias to white English logo
│   ├── hacettepe-emblem.svg          # Isolated Hitit Geyiği emblem in red shield
│   ├── hacettepe-emblem-white.svg    # Isolated Hitit Geyiği emblem (all-white)
│   ├── gc27-original-flyer.jpg       # Copy of original flyer in assets
│   └── svg/                          # Vector chemistry glyphs, benzene rings, topographical contours
├── previews/
│   ├── desktop-first-screen.png      # 1440x1000 desktop viewport
│   ├── desktop-full.png              # 1440x5350 full desktop page render
│   ├── mobile-first-screen.png       # 390x844 mobile viewport
│   └── mobile-full.png               # 390x6800 full mobile page render
├── references/                       # Global scientific event sites & benchmarks (2026–2027)
│   ├── README.md                     # Directory index categorized by region & discipline
│   ├── (US events: ACS GC&E, AAAS, APS, AGU, GRC, MRS, Biophysical Society, CSHL, SfN)
│   ├── (European events: EuChemS, IUPAC, EMBL, FEBS, Lindau Nobel, Heidelberg, ICM)
│   ├── (Asian/Chinese events: CAST, Chinese Chemical Society, CSH Asia, ICBS, WYSS)
│   └── (Hacettepe University official department & campus reference pages)
└── scripts/
    ├── build_svgs.py                 # Generates optimized vector geometry for chemistry glyphs
    ├── extract_logo.py               # Logo raster/vector processing utility
    └── screenshot.py                 # High-resolution headless browser preview generator
```

---

## Design & Brand Standard Details

1. **Official Hacettepe Red (`#EC1C24`)**:
   - Sourced directly from Hacettepe University Corporate Identity (Pantone 186 C / `#EC1C24`).
   - Deep hover state tone set to `#C81017`.

2. **Official English & Turkish Vector Logos**:
   - Primary site lockup uses the official English typography: **HACETTEPE UNIVERSITY** in Interstate-Black with the iconic Hitit Geyiği emblem inside the red shield.
   - All Turkish variants (**HACETTEPE ÜNİVERSİTESİ**) are fully preserved in `assets/`.
   - Header displays the dark-text English logo on a crisp white background.
   - Footer displays the white-text English logo directly on the dark forest green background (`#0E2A1D`) with seamless transparency (no white box plate).

3. **Navigation & Button Ergonomics**:
   - Editorial content links (`About`, `Focus Tracks`, `Important Dates`, `Keynote Speakers`, `Contact`) are centered in the navbar and mobile drawer.
   - `Registration` is positioned on the far right alongside the primary action button (`Submit Abstract`) in the dedicated user/action area.
   - Primary CTA buttons feature smooth 8px rounded corners (`border-radius: 8px`) with balanced padding (`8px 16px; font-size: 0.86rem`).
