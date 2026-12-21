# LUMINA — Curated Visual Exhibition & Fine Art Gallery

A responsive, museum-grade interactive image gallery built with semantic HTML5, modular CSS design tokens, and zero-dependency ES Modules JavaScript — crafted for smooth hover micro-interactions, responsive multi-layout viewing, and an intuitive fullscreen lightbox studio.

## Highlights & Capabilities

- **Three Responsive Layout Modes**
  - **Masonry Flow**: Multi-column editorial cascade (`4 → 3 → 2 → 1` columns) preserving every artwork's natural aspect ratio (`3:4`, `1:1`, `4:3`, `16:9`).
  - **Editorial Grid**: Symmetrical CSS Grid (`repeat(auto-fill, minmax(...))`) with crisp aligned museum plaques.
  - **Showcase Carousel**: Inline featured stage with Next/Previous controls, color palette swatches, EXIF specs, and one-click lightbox expansion.
- **Interactive Fullscreen Lightbox**
  - Previous / Next edge navigation, keyboard shortcuts (`←` / `→` / `Esc` / `Space` / `I` / `F` / `+` / `-`), and touch swipe gestures on mobile.
  - `2.15×` Zoom & drag-to-pan inspection mode.
  - Scrollable bottom thumbnail filmstrip that tracks and centers the active work.
  - Auto-play slideshow mode with animated progress bar.
  - Deep-link URL hashing (`#work=<id>`) for direct sharing plus instant artwork download.
- **Categories, Search & Live Darkroom Studio (Bonus)**
  - Category filter pills (`All Works`, `Architecture`, `Landscapes`, `Botanical`, `Abstract`, `Street & Night`, `Favorites`) with live item counts.
  - Instant search across titles, artists, locations, camera gear, and tags (`/` shortcut).
  - Real-time CSS Optical Look presets (`Original`, `Noir B&W`, `Kodak Warm`, `Cine Teal`, `Silver Halide`, `Vivid Chrome`) plus fine-grained **Darkroom Tone Studio** sliders (Exposure, Contrast, Saturation, Sepia) inside the lightbox drawer.
  - Dual **Obsidian Dark** & **Alabaster Light** themes and Favorites persisted via `localStorage`.

## Project Structure

```text
lumina-gallery/
├── .nojekyll
├── index.html
├── LICENSE
├── README.md
├── assets/
│   ├── favicon.svg
│   └── images/
├── css/
│   ├── tokens.css        # Theme variables, fluid typography, easing curves
│   ├── layout.css        # Sticky header, hero, Masonry/Grid/Showcase breakpoints
│   ├── components.css    # Filter chips, artwork cards, hover scrims, toasts
│   └── lightbox.css      # Lightbox modal, filmstrip, darkroom studio drawer
└── js/
    ├── gallery-data.js   # Curated works metadata, EXIF specs & palettes
    ├── filters.js        # Filtering, sorting & CSS optical filter builder
    ├── lightbox.js       # Lightbox navigation, zoom/pan, swipe & slideshow
    └── app.js            # Application state, DOM rendering & persistence
```

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `/` | Focus search bar |
| `←` / `→` | Previous / Next work (Lightbox & Showcase) |
| `Space` | Play / Pause Lightbox slideshow |
| `I` | Toggle Info & Darkroom Studio drawer |
| `F` | Save / Remove Favorite |
| `+` / `-` | Zoom in / Reset zoom in Lightbox |
| `Esc` | Close Lightbox |

## Local Preview

Because the gallery uses native ES Modules (`<script type="module">`), serve the directory over a local static server:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080` in your browser.

## Live Demo

Hosted via GitHub Pages: **https://anuradha2805.github.io/lumina-gallery/**

## Exhibition Credits & Licenses

- Exhibition plates `01`–`11`: Original curated AI exhibition studies generated for Lumina Gallery.
- Exhibition plates `12`–`15`: Wikimedia Commons Featured Pictures:
  - *Harmonic Lissajous* (`12-nocturne-pendulum.jpg`) by Dietmar Rabich — CC BY-SA 4.0
  - *Kimono Lantern Walk* (`13-kimono-lanterns.jpg`) by Basile Morin — CC BY-SA 4.0
  - *Yasaka-dori at Dawn* (`14-yasaka-dawn.jpg`) by Basile Morin — CC BY-SA 4.0
  - *Holländaröd Fog Pier* (`15-silent-pier.jpg`) by W.carter — CC0 1.0 Public Domain
- Code & design system: [MIT License](LICENSE).
