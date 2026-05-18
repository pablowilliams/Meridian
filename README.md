# Meridian

An interactive essay on map projections — why every flat map of the Earth is wrong, and how mapmakers choose which kind of wrong to be. Five pages, each pairing a rotatable globe with a flat map carrying a graticule and Tissot's indicatrix.

**Live:** https://pablowilliams.github.io/Meridian/

## What is here

Five parts, one impossibility.

1. **The impossible problem.** Gauss's *Theorema Egregium* and why a sphere can never be flattened without distortion. Tissot's indicatrix introduced as the instrument that makes distortion visible.
2. **Cylindrical.** The Mercator projection keeps every angle true — its indicatrices are perfect circles — at the cost of areas that balloon toward the poles.
3. **Conic.** A cone resting on the globe along two standard parallels maps a mid-latitude band with little distortion. A slider aims the low-distortion band.
4. **Azimuthal.** A plane touching the globe at one point keeps every direction — and, in the equidistant form, every distance — true from that point.
5. **Equal-area.** The Mollweide projection holds every region's true size and spends shape fidelity instead — the honest choice for maps of distribution.

Each demo computes Tissot's indicatrix the rigorous way: a small circle on the sphere is run through the projection and drawn as the ellipse it becomes. Area scale and angular distortion at the probe are measured numerically from the projection's local scale factors.

## Accessibility

Built to WCAG 2.2 AA, with an accessibility pattern set produced ahead of writing the code.

- The globe and the flat map are each `<canvas role="img">` with an accessible name and a description; the map's description updates, debounced, as the probe moves.
- The globe rotates by drag **or** by arrow keys when focused; the flat map carries a keyboard-movable probe. One `role="status"` region announces distortion, debounced — never on every frame.
- Every figure has a non-canvas data fallback: a `<table>` of area scale and angular distortion sampled along the central meridian.
- The conic page's standard-parallel control is a native labelled slider.
- Indicatrices and the probe are distinguished by shape and outline, not colour alone, and named in the legend. All text meets 4.5:1 contrast; controls and focus indicators meet 3:1. Light and dark themes both verified.

## Stack

Vanilla HTML, CSS and JavaScript. No build step, no frameworks, no dependencies. One shared stylesheet and one shared engine (`app.js`) holding the five projection functions, the orthographic globe, the graticule and Tissot renderer, and the numerical distortion measure.

## Run locally

```bash
git clone https://github.com/pablowilliams/Meridian.git
cd Meridian
open index.html
```

## Sources

Gauss, 1827. *Disquisitiones generales circa superficies curvas.*

Tissot, 1881. *Mémoire sur la représentation des surfaces et les projections des cartes géographiques.*

Snyder, 1987. *Map Projections — A Working Manual.* USGS Professional Paper 1395.

Snyder, 1993. *Flattening the Earth: Two Thousand Years of Map Projections.* University of Chicago Press.
