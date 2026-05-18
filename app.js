/* Meridian — shared engine for an interactive essay on map projections.
   Vanilla JS, no dependencies. A rotatable orthographic globe paired with a
   flat map carrying a graticule and Tissot's indicatrix. Built against a
   WCAG 2.2 AA pattern set: canvases have accessible names + descriptions,
   keyboard-movable controls, a single debounced live region, data fallback. */
(function (global) {
  "use strict";

  var PI = Math.PI, HALFPI = PI / 2, D2R = PI / 180, R2D = 180 / PI;
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function el(tag, cls) { var e = document.createElement(tag); if (cls) e.className = cls; return e; }
  function btn(cls, t) { var b = el("button", cls); b.type = "button"; b.textContent = t; return b; }
  function debounce(fn, ms) {
    var t = null;
    return function () { var a = arguments; if (t) clearTimeout(t);
      t = setTimeout(function () { fn.apply(null, a); }, ms); };
  }
  var seq = 0;

  /* ---- projections ---------------------------------------------------- *
   * Each takes latitude phi and longitude lam (both radians, lam relative
   * to the central meridian) and returns {x, y} in an abstract plane, or
   * null when the point cannot be shown.                                  */
  function makeProjection(name, opts) {
    opts = opts || {};
    if (name === "equirect") {
      return { aspect: "wide", fn: function (phi, lam) { return { x: lam, y: phi }; },
               trueLat: 0, label: "equirectangular" };
    }
    if (name === "mercator") {
      var LIM = 84 * D2R;
      return { aspect: "wide", trueLat: 0, label: "Mercator",
        fn: function (phi, lam) {
          if (phi > LIM) phi = LIM; if (phi < -LIM) phi = -LIM;
          return { x: lam, y: Math.log(Math.tan(PI / 4 + phi / 2)) };
        } };
    }
    if (name === "mollweide") {
      return { aspect: "wide", trueLat: 0, label: "Mollweide",
        fn: function (phi, lam) {
          var theta = phi;
          for (var i = 0; i < 12; i++) {
            var dt = (2 * theta + Math.sin(2 * theta) - PI * Math.sin(phi)) /
                     (2 + 2 * Math.cos(2 * theta));
            theta -= dt; if (Math.abs(dt) < 1e-9) break;
          }
          return { x: (2 * Math.SQRT2 / PI) * lam * Math.cos(theta),
                   y: Math.SQRT2 * Math.sin(theta) };
        } };
    }
    if (name === "azimuthal") {
      // polar azimuthal equidistant, centred on the north pole.
      // The reference is taken just shy of the pole — the pole itself is a
      // coordinate singularity where the parallel scale is undefined.
      return { aspect: "tall", trueLat: 89 * D2R, label: "azimuthal equidistant",
        fn: function (phi, lam) {
          var rho = HALFPI - phi;
          return { x: rho * Math.sin(lam), y: -rho * Math.cos(lam) };
        } };
    }
    // equidistant conic with two standard parallels
    var p1 = (opts.parallel != null ? opts.parallel : 25) * D2R;
    var p2 = p1 + 35 * D2R;
    var n = Math.abs(p2 - p1) < 1e-6 ? Math.sin(p1)
          : (Math.cos(p1) - Math.cos(p2)) / (p2 - p1);
    if (Math.abs(n) < 1e-6) n = 0.5;
    var G = Math.cos(p1) / n + p1;
    return { aspect: "tall", trueLat: p1, label: "equidistant conic",
      fn: function (phi, lam) {
        var rho = G - phi, theta = n * lam;
        return { x: rho * Math.sin(theta), y: (G - 0) - rho * Math.cos(theta) };
      } };
  }

  /* ---- widget --------------------------------------------------------- */
  function initMap(config) {
    var mount = typeof config.mount === "string"
      ? document.querySelector(config.mount) : config.mount;
    if (!mount) return;
    var uid = "mer" + (++seq);
    var proj = makeProjection(config.projection, { parallel: config.parallel });

    var view = { lon0: 0, lat0: 18 * D2R };          // globe rotation
    var probe = { phi: 30 * D2R, lam: 40 * D2R };     // point on the flat map

    /* ---- DOM ---------------------------------------------------------- */
    var fig = el("div", "figure");
    var controls = el("div", "controls");
    controls.setAttribute("role", "group");
    controls.setAttribute("aria-label", "Map projection controls");

    var stage = el("div", "grid-stage");
    var stack = el("div", "map-stack");
    var row = el("div", "map-row");

    // globe
    var globeCell = el("figure", "globe-cell");
    var gh = el("p", "cell-head"); gh.textContent = "The globe";
    var globe = el("canvas", "figure-canvas globe");
    globe.width = 240; globe.height = 240;
    globe.id = uid + "-globe"; globe.tabIndex = 0;
    globe.setAttribute("role", "img");
    globe.setAttribute("aria-describedby", uid + "-ghelp");
    var ghelp = el("p", "sr-only"); ghelp.id = uid + "-ghelp";
    ghelp.textContent = "An orthographic globe. Drag it, or focus it and use the " +
      "arrow keys, to rotate. It shows the world before any projection.";
    globeCell.append(gh, globe, ghelp);

    // flat map
    var mapCell = el("figure", "map-cell");
    var mh = el("p", "cell-head"); mh.textContent = "The " + proj.label + " map";
    var map = el("canvas", "figure-canvas map" + (proj.aspect === "tall" ? " tall" : ""));
    if (proj.aspect === "tall") { map.width = 440; map.height = 440; }
    else { map.width = 560; map.height = 300; }
    map.id = uid + "-map"; map.tabIndex = 0;
    map.setAttribute("role", "img");
    map.setAttribute("aria-describedby", uid + "-mdesc " + uid + "-mhelp");
    var mhelp = el("p", "sr-only"); mhelp.id = uid + "-mhelp";
    mhelp.textContent = "The flattened map. Focus it and use the arrow keys to move " +
      "a probe; the distortion at the probe is reported below. Each ellipse is a " +
      "Tissot indicatrix — a circle on the globe, drawn as the projection renders it.";
    var mdesc = el("p", "sr-only"); mdesc.id = uid + "-mdesc";
    mapCell.append(mh, map, mhelp, mdesc);

    row.append(globeCell, mapCell);
    stack.appendChild(row);
    stage.appendChild(stack);

    var legend = el("ul", "legend");
    legend.setAttribute("aria-label", "Figure legend");
    legend.append(
      legItem("grat", "Graticule — meridians and parallels every 30°"),
      legItem("tissot", "Tissot's indicatrix — a true circle on the globe"),
      legItem("probe", "The probe"));

    var stats = el("div", "stats");
    var stProbe = stat("probe"), stArea = stat("area scale"), stAngle = stat("angular distortion");
    stats.append(stProbe.wrap, stArea.wrap, stAngle.wrap);

    var status = el("div", "status");
    status.id = uid + "-status";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    status.textContent = "Drag the globe to rotate it; move the probe to read distortion.";

    var fallback = el("details", "data-fallback");
    var fbSum = el("summary", ""); fbSum.textContent = "Show distortion as data";
    var fbBody = el("div", "data-body");
    fallback.append(fbSum, fbBody);

    var cap = el("figcaption", "figure-cap");
    cap.innerHTML = config.caption || "";

    fig.append(controls, stage, legend, stats, status, fallback, cap);

    /* ---- controls ----------------------------------------------------- */
    var reset = btn("btn", "Reset view");
    reset.addEventListener("click", function () {
      view.lon0 = 0; view.lat0 = 18 * D2R;
      probe.phi = 30 * D2R; probe.lam = 40 * D2R;
      renderAll(); announce();
      status.textContent = "View reset.";
    });
    var cg = el("div", "control-group"); cg.appendChild(reset);
    controls.appendChild(cg);

    var parInput = null;
    if (config.projection === "conic") {
      var pf = el("div", "field");
      var pl = el("label", ""); pl.htmlFor = uid + "-par";
      pl.textContent = "Standard parallel";
      parInput = el("input", "");
      parInput.type = "range"; parInput.id = uid + "-par";
      parInput.min = "-10"; parInput.max = "55"; parInput.step = "5";
      parInput.value = String(config.parallel != null ? config.parallel : 25);
      var pout = el("output", ""); pout.setAttribute("for", uid + "-par");
      pout.setAttribute("aria-live", "off");
      pout.textContent = parInput.value + "°";
      parInput.setAttribute("aria-valuetext", "lower standard parallel " + parInput.value + " degrees");
      parInput.addEventListener("input", function () {
        pout.textContent = parInput.value + "°";
        parInput.setAttribute("aria-valuetext", "lower standard parallel " + parInput.value + " degrees");
        proj = makeProjection("conic", { parallel: parseFloat(parInput.value) });
        renderAll(); liveAnnounce();
      });
      pf.append(pl, parInput, pout);
      var cg2 = el("div", "control-group sep"); cg2.appendChild(pf);
      controls.appendChild(cg2);
    }

    /* ---- globe rendering --------------------------------------------- */
    var gctx = globe.getContext("2d");
    function renderGlobe() {
      var W = globe.width, R = W / 2 - 14, cx = W / 2, cy = W / 2;
      gctx.clearRect(0, 0, W, W);
      gctx.fillStyle = readVar("--bg-sunk");
      gctx.beginPath(); gctx.arc(cx, cy, R, 0, 2 * PI); gctx.fill();
      gctx.strokeStyle = readVar("--rule"); gctx.lineWidth = 1.5;
      gctx.stroke();
      function pt(phi, lam) {
        var lr = lam - view.lon0;
        var cosc = Math.sin(view.lat0) * Math.sin(phi) +
                   Math.cos(view.lat0) * Math.cos(phi) * Math.cos(lr);
        if (cosc <= 0) return null;
        return { x: cx + R * Math.cos(phi) * Math.sin(lr),
                 y: cy - R * (Math.cos(view.lat0) * Math.sin(phi) -
                              Math.sin(view.lat0) * Math.cos(phi) * Math.cos(lr)) };
      }
      gctx.strokeStyle = readVar("--visited-d"); gctx.lineWidth = 1;
      var lat, lon, first, p;
      for (lat = -60; lat <= 60; lat += 30) {
        gctx.beginPath(); first = true;
        for (lon = -180; lon <= 180; lon += 6) {
          p = pt(lat * D2R, lon * D2R);
          if (!p) { first = true; continue; }
          if (first) { gctx.moveTo(p.x, p.y); first = false; } else gctx.lineTo(p.x, p.y);
        }
        gctx.stroke();
      }
      for (lon = -180; lon < 180; lon += 30) {
        gctx.beginPath(); first = true;
        for (lat = -90; lat <= 90; lat += 4) {
          p = pt(lat * D2R, lon * D2R);
          if (!p) { first = true; continue; }
          if (first) { gctx.moveTo(p.x, p.y); first = false; } else gctx.lineTo(p.x, p.y);
        }
        gctx.stroke();
      }
      // equator emphasised
      gctx.strokeStyle = readVar("--accent"); gctx.lineWidth = 1.8;
      gctx.beginPath(); first = true;
      for (lon = -180; lon <= 180; lon += 6) {
        p = pt(0, lon * D2R);
        if (!p) { first = true; continue; }
        if (first) { gctx.moveTo(p.x, p.y); first = false; } else gctx.lineTo(p.x, p.y);
      }
      gctx.stroke();
      // probe marker
      var pp = pt(probe.phi, probe.lam);
      if (pp) {
        gctx.fillStyle = readVar("--path");
        gctx.strokeStyle = "#fff"; gctx.lineWidth = 1.5;
        gctx.beginPath(); gctx.arc(pp.x, pp.y, 5, 0, 2 * PI);
        gctx.fill(); gctx.stroke();
      }
      globe.setAttribute("aria-label", "Orthographic globe rotated to longitude " +
        Math.round(view.lon0 * R2D) + " degrees, tilt " + Math.round(view.lat0 * R2D) +
        " degrees. A graticule of meridians and parallels every 30 degrees, the " +
        "equator highlighted.");
    }

    /* ---- flat-map rendering ------------------------------------------ */
    var mctx = map.getContext("2d");
    var fit = { s: 1, ox: 0, oy: 0 };
    function computeFit() {
      var minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
      for (var la = -90; la <= 90; la += 10) {
        for (var lo = -180; lo <= 180; lo += 10) {
          var q = proj.fn(la * D2R, lo * D2R);
          if (!q) continue;
          if (q.x < minx) minx = q.x; if (q.x > maxx) maxx = q.x;
          if (q.y < miny) miny = q.y; if (q.y > maxy) maxy = q.y;
        }
      }
      var pad = 26;
      var sx = (map.width - 2 * pad) / (maxx - minx);
      var sy = (map.height - 2 * pad) / (maxy - miny);
      fit.s = Math.min(sx, sy);
      fit.ox = map.width / 2 - fit.s * (minx + maxx) / 2;
      fit.oy = map.height / 2 + fit.s * (miny + maxy) / 2;
    }
    function toPx(phi, lam) {
      var q = proj.fn(phi, lam);
      if (!q) return null;
      return { x: fit.ox + fit.s * q.x, y: fit.oy - fit.s * q.y };
    }
    function poly(ctx, pts) {
      ctx.beginPath();
      var started = false, prev = null;
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i];
        if (!p) { started = false; continue; }
        if (!started) { ctx.moveTo(p.x, p.y); started = true; }
        else if (prev && Math.hypot(p.x - prev.x, p.y - prev.y) > map.width * 0.5) {
          ctx.moveTo(p.x, p.y);            // break across a seam
        } else ctx.lineTo(p.x, p.y);
        prev = p;
      }
      ctx.stroke();
    }
    function renderMap() {
      computeFit();
      var W = map.width, H = map.height;
      mctx.clearRect(0, 0, W, H);
      mctx.fillStyle = readVar("--bg-sunk");
      mctx.fillRect(0, 0, W, H);
      var lat, lon, pts;
      // parallels
      mctx.strokeStyle = readVar("--visited-d"); mctx.lineWidth = 1;
      for (lat = -60; lat <= 60; lat += 30) {
        pts = []; for (lon = -180; lon <= 180; lon += 3) pts.push(toPx(lat * D2R, lon * D2R));
        poly(mctx, pts);
      }
      // meridians
      for (lon = -180; lon <= 180; lon += 30) {
        pts = []; for (lat = -90; lat <= 90; lat += 3) pts.push(toPx(lat * D2R, lon * D2R));
        poly(mctx, pts);
      }
      // equator
      mctx.strokeStyle = readVar("--accent"); mctx.lineWidth = 1.8;
      pts = []; for (lon = -180; lon <= 180; lon += 3) pts.push(toPx(0, lon * D2R));
      poly(mctx, pts);
      // Tissot indicatrices
      for (lat = -60; lat <= 60; lat += 30) {
        for (lon = -150; lon <= 150; lon += 60) drawTissot(lat * D2R, lon * D2R, false);
      }
      drawTissot(probe.phi, probe.lam, true);
      mdesc.textContent = describeMap();
      map.setAttribute("aria-label", "A " + proj.label + " map with a 30-degree " +
        "graticule and Tissot indicatrix ellipses. " + describeMap());
    }
    function drawTissot(phi, lam, isProbe) {
      var eps = 7 * D2R, pts = [], i, b;
      var cphi = Math.max(Math.cos(phi), 0.04);
      for (i = 0; i <= 40; i++) {
        b = i / 40 * 2 * PI;
        var dphi = eps * Math.cos(b), dlam = eps * Math.sin(b) / cphi;
        pts.push(toPx(clamp(phi + dphi, -HALFPI + 0.01, HALFPI - 0.01), lam + dlam));
      }
      mctx.beginPath();
      var ok = true;
      for (i = 0; i < pts.length; i++) {
        if (!pts[i]) { ok = false; break; }
        if (i === 0) mctx.moveTo(pts[i].x, pts[i].y); else mctx.lineTo(pts[i].x, pts[i].y);
      }
      if (!ok) return;
      mctx.closePath();
      mctx.fillStyle = isProbe ? hexA(readVar("--path"), 0.32) : hexA(readVar("--accent"), 0.22);
      mctx.strokeStyle = isProbe ? readVar("--path") : readVar("--accent-d");
      mctx.lineWidth = isProbe ? 2.4 : 1.3;
      mctx.fill(); mctx.stroke();
    }

    /* ---- distortion measure ------------------------------------------ */
    function scaleFactors(phi, lam) {
      var d = 0.4 * D2R;
      var a = proj.fn(phi + d, lam), b = proj.fn(phi - d, lam);
      var c = proj.fn(phi, lam + d), e = proj.fn(phi, lam - d);
      var h = Math.hypot(a.x - b.x, a.y - b.y) / (2 * d);
      var k = Math.hypot(c.x - e.x, c.y - e.y) / (2 * d * Math.max(Math.cos(phi), 0.02));
      return { h: h, k: k };
    }
    var refSF = null;
    function reference() {
      if (!refSF || config.projection === "conic") refSF = scaleFactors(proj.trueLat, 0);
      return refSF;
    }
    function distortionAt(phi, lam) {
      var sf = scaleFactors(phi, lam), ref = reference();
      var refProd = ref.h * ref.k;
      var area = refProd > 1e-9 ? (sf.h * sf.k) / refProd : sf.h * sf.k;
      if (!isFinite(area)) area = 999;
      area = clamp(area, 0, 999);
      var ratio = Math.max(sf.h, sf.k) / Math.max(Math.min(sf.h, sf.k), 1e-6);
      var omega = 2 * Math.asin(clamp(Math.abs(sf.h - sf.k) / (sf.h + sf.k), 0, 1));
      return { area: area, omega: omega * R2D, ratio: ratio };
    }

    /* ---- descriptions & fallback ------------------------------------- */
    function describeMap() {
      var d = distortionAt(probe.phi, probe.lam);
      return "Probe at latitude " + Math.round(probe.phi * R2D) + " degrees, longitude " +
        Math.round(probe.lam * R2D) + " degrees: area scale " + d.area.toFixed(2) +
        " times, angular distortion " + Math.round(d.omega) + " degrees.";
    }
    function paintStats() {
      var d = distortionAt(probe.phi, probe.lam);
      stProbe.set(Math.round(probe.phi * R2D) + "°, " + Math.round(probe.lam * R2D) + "°");
      stArea.set("×" + d.area.toFixed(2));
      stAngle.set(Math.round(d.omega) + "°");
    }
    function buildFallback() {
      fbBody.textContent = "";
      var p = el("p", "");
      p.textContent = "Distortion of the " + proj.label +
        " projection, sampled along the central meridian:";
      fbBody.appendChild(p);
      var tbl = el("table", "");
      var thead = el("tr", "");
      ["Latitude", "Area scale", "Angular distortion"].forEach(function (t) {
        var th = document.createElement("th"); th.scope = "col"; th.textContent = t;
        thead.appendChild(th);
      });
      tbl.appendChild(thead);
      for (var lat = -60; lat <= 60; lat += 30) {
        var d = distortionAt(lat * D2R, 0);
        var tr = el("tr", "");
        cellTxt(tr, lat + "°"); cellTxt(tr, "×" + d.area.toFixed(2));
        cellTxt(tr, Math.round(d.omega) + "°");
        tbl.appendChild(tr);
      }
      fbBody.appendChild(tbl);
    }
    function cellTxt(tr, t) { var td = document.createElement("td"); td.textContent = t; tr.appendChild(td); }

    var liveAnnounce = debounce(function () {
      status.textContent = describeMap();
      buildFallback();
    }, 420);
    function announce() { status.textContent = describeMap(); buildFallback(); }

    function renderAll() { renderGlobe(); renderMap(); paintStats(); }

    /* ---- globe interaction ------------------------------------------- */
    var gdrag = false, glast = null;
    globe.addEventListener("pointerdown", function (e) {
      gdrag = true; glast = { x: e.clientX, y: e.clientY }; globe.focus(); e.preventDefault();
    });
    globe.addEventListener("pointermove", function (e) {
      if (!gdrag) return;
      view.lon0 += (e.clientX - glast.x) * 0.012;
      view.lat0 = clamp(view.lat0 - (e.clientY - glast.y) * 0.012, -HALFPI + 0.1, HALFPI - 0.1);
      glast = { x: e.clientX, y: e.clientY };
      renderGlobe();
    });
    global.addEventListener("pointerup", function () { gdrag = false; });
    globe.addEventListener("keydown", function (e) {
      var step = 12 * D2R, h = true;
      if (e.key === "ArrowLeft") view.lon0 -= step;
      else if (e.key === "ArrowRight") view.lon0 += step;
      else if (e.key === "ArrowUp") view.lat0 = clamp(view.lat0 + step, -HALFPI + 0.1, HALFPI - 0.1);
      else if (e.key === "ArrowDown") view.lat0 = clamp(view.lat0 - step, -HALFPI + 0.1, HALFPI - 0.1);
      else h = false;
      if (h) { e.preventDefault(); renderGlobe();
        status.textContent = "Globe rotated to longitude " + Math.round(view.lon0 * R2D) + " degrees."; }
    });

    /* ---- probe interaction ------------------------------------------- */
    function moveProbe(dphi, dlam) {
      probe.phi = clamp(probe.phi + dphi, -80 * D2R, 80 * D2R);
      probe.lam = clamp(probe.lam + dlam, -170 * D2R, 170 * D2R);
      renderMap(); paintStats(); liveAnnounce();
    }
    map.addEventListener("keydown", function (e) {
      var s = (e.shiftKey ? 20 : 8) * D2R, h = true;
      if (e.key === "ArrowLeft") moveProbe(0, -s);
      else if (e.key === "ArrowRight") moveProbe(0, s);
      else if (e.key === "ArrowUp") moveProbe(s, 0);
      else if (e.key === "ArrowDown") moveProbe(-s, 0);
      else h = false;
      if (h) e.preventDefault();
    });
    map.addEventListener("pointerdown", function (e) {
      map.focus();
      var rect = map.getBoundingClientRect();
      var px = (e.clientX - rect.left) / rect.width * map.width;
      var py = (e.clientY - rect.top) / rect.height * map.height;
      // search the graticule space for the nearest lat/lon (coarse then fine)
      var best = null, bd = 1e9;
      for (var la = -80; la <= 80; la += 4) {
        for (var lo = -170; lo <= 170; lo += 4) {
          var q = toPx(la * D2R, lo * D2R);
          if (!q) continue;
          var dd = (q.x - px) * (q.x - px) + (q.y - py) * (q.y - py);
          if (dd < bd) { bd = dd; best = { la: la, lo: lo }; }
        }
      }
      if (best) { probe.phi = best.la * D2R; probe.lam = best.lo * D2R;
        renderMap(); paintStats(); liveAnnounce(); }
      e.preventDefault();
    });

    /* ---- legend helper ----------------------------------------------- */
    function legItem(kind, label) {
      var li = el("li", "");
      var sw = el("span", "swatch"); sw.setAttribute("aria-hidden", "true");
      if (kind === "grat") { sw.style.background = readVar("--visited-d"); }
      else if (kind === "tissot") {
        sw.style.background = hexA(readVar("--accent"), 0.3);
        sw.style.boxShadow = "inset 0 0 0 2px " + readVar("--accent-d");
        sw.style.borderRadius = "50%";
      } else {
        sw.style.background = hexA(readVar("--path"), 0.35);
        sw.style.boxShadow = "inset 0 0 0 2px " + readVar("--path");
        sw.style.borderRadius = "50%";
      }
      li.append(sw, document.createTextNode(label));
      return li;
    }

    /* ---- go ----------------------------------------------------------- */
    mount.appendChild(fig);
    renderAll();
    buildFallback();
  }

  /* ---- colour helpers ------------------------------------------------- */
  function readVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#888";
  }
  function hexA(hex, a) {
    hex = hex.replace("#", "");
    if (hex.length === 3) hex = hex[0]+hex[0]+hex[1]+hex[1]+hex[2]+hex[2];
    var r = parseInt(hex.substr(0,2),16), g = parseInt(hex.substr(2,2),16), b = parseInt(hex.substr(4,2),16);
    if (isNaN(r)) return "rgba(120,120,120," + a + ")";
    return "rgba(" + r + "," + g + "," + b + "," + a + ")";
  }
  function stat(label) {
    var wrap = document.createElement("span"); wrap.className = "stat";
    var b = document.createElement("b"); b.textContent = "—";
    wrap.append(b, document.createTextNode(label));
    return { wrap: wrap, set: function (v) { b.textContent = v; } };
  }

  global.Meridian = { initMap: initMap };
})(window);
