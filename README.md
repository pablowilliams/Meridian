# Meridian

An interactive monograph on map projections. A single long-form page that develops the subject from Gauss's theorem through Tissot's indicatrix to the cylindrical, conic, azimuthal and equal-area families. Five live figures and a literature review.

**Live:** https://pablowilliams.github.io/Meridian/

## What is here

Eight sections on one continuous-scroll page:

1. The impossible problem — Gauss's *Theorema Egregium*
2. **A history of map projections: a literature review** — Ptolemy and Mercator, Lambert's systematic theory, Gauss's proof that distortion is necessary, Tissot's indicatrix, Snyder's catalogue, and the compromise projections; each traced to the limitation it answered
3. Tissot's indicatrix
4. Cylindrical projections
5. Conic projections
6. Azimuthal projections
7. Equal-area projections
8. Conclusion

Five interactive figures, each pairing a rotatable orthographic globe with a flat map carrying a graticule and Tissot's indicatrix. Seven references.

## Accessibility

Built to WCAG 2.2 AA. The globe and the flat map are each `<canvas role="img">` with an accessible name and a debounced description; the globe rotates by drag or arrow keys, the flat map carries a keyboard-movable probe; each figure has a non-canvas data table; one `role="status"` region announces results. The table of contents uses in-page anchor links; the reading-progress bar is decorative and `aria-hidden`. All text meets 4.5:1 contrast; controls and focus indicators meet 3:1.

## Stack

Vanilla HTML, CSS and JavaScript. No build step, no frameworks, no dependencies. One stylesheet and one engine (`app.js`) holding the five projection functions, the orthographic globe, and the numerical distortion measure.

## Run locally

```bash
git clone https://github.com/pablowilliams/Meridian.git
cd Meridian
open index.html
```

## Sources

The literature review cites seven works; full details are in the References section of the page. The principal sources are Mercator (1569), Lambert (1772), Gauss (1827), Tissot (1881) and Snyder (1987).
