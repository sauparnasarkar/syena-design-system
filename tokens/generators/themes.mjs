// Builds one theme: semantic colour roles, data palettes and the validation checks.
import {
  asThinLine, ok, hex, hex8, lch, contrast, hueDistance, distance, minViewDistance, viewNames,
  solveLightness, atContrast, ramp,
} from './colour.mjs';

const GEN = (value, description) => ({ $type: 'color', $value: value, ...(description ? { $description: description } : {}) });

/** Hues for the categorical slots, shared by all themes: outside every theme's reserved zones,
 *  the first slot at the mean accent hue of `anchorThemes` (the themes listed first, so adding a theme does not move the palette), each next slot as far as possible from those chosen. */
export function planCategoricalHues({ themes, D, count, step = 3, anchorThemes = themes }) {
  const zones = themes.flatMap((t) => [t.hp, t.hn]);
  const allowed = [];
  for (let h = 0; h < 360; h += step) if (zones.every((z) => hueDistance(h, z) >= D)) allowed.push(h);
  const accent = anchorThemes.reduce((a, t) => a + t.hb, 0) / anchorThemes.length;
  const chosen = [allowed.reduce((best, h) => (hueDistance(h, accent) < hueDistance(best, accent) ? h : best))];
  while (chosen.length < count) {
    chosen.push(allowed.reduce((best, h) => (Math.min(...chosen.map((c) => hueDistance(h, c))) > Math.min(...chosen.map((c) => hueDistance(best, c))) ? h : best)));
  }
  return chosen;
}

export function buildTheme({ name, polarity, seeds, rho, top, colourInputs, hues, seedRules = [] }) {
  const seed = (role) => (seeds[role] ? seeds[role].$value : undefined);
  const L0 = top;
  const dir = polarity === 'dark' ? 'lighter' : 'darker';
  const toward = polarity === 'dark' ? 1 : -1; // direction of "more emphasis" in lightness
  const checks = [];
  const note = {};
  const check = (id, foreground, background, target, kind = 'required') => {
    const ratio = contrast(foreground, background);
    checks.push({ theme: name, id, foreground: hex(foreground), background: hex(background), target, ratio: Number(ratio.toFixed(2)), pass: ratio >= target, kind });
  };

  // Pairs between seeds that the theme must keep, whatever the derived roles do.
  for (const rule of seedRules) {
    if (!seed(rule.foreground) || !seed(rule.background)) throw new Error(`${name}: seed rule "${rule.id}" names a seed the theme does not have`);
    check(rule.id, seed(rule.foreground), seed(rule.background), rule.target);
  }

  // Neutral hue and chroma come from the base surface.
  const base = lch(seed('surface-base'));
  const nh = base.h;
  const nc = base.c;
  const surfaceBase = ok(base.l, base.c, base.h);

  const raised = seed('surface-raised')
    ? lch(seed('surface-raised'))
    : { l: Math.min(L0, base.l * rho ** 0.5), c: nc / rho, h: nh };
  const surfaceRaised = ok(raised.l, raised.c, raised.h);
  const overlayL = polarity === 'dark' ? Math.min(L0, raised.l * rho ** 0.5) : raised.l;
  const surfaceOverlay = ok(overlayL, raised.c, raised.h);

  // Text. Highest-emphasis text sits half a type step beyond secondary text, capped at L0.
  const secondary = lch(seed('text-secondary'));
  const textSecondary = ok(secondary.l, secondary.c, secondary.h);
  const textMuted = ok(...Object.values(lch(seed('text-muted'))));
  const primary = seed('text-primary')
    ? lch(seed('text-primary'))
    : { l: Math.min(L0, secondary.l * rho ** 0.5), c: secondary.c, h: secondary.h };
  const textPrimary = ok(primary.l, primary.c, primary.h);

  // Sunken surface: the deepest of a half, quarter or eighth lightness step on which all
  // body-level text still reaches 4.5:1.
  let surfaceSunken;
  for (const exponent of [1 / 2, 1 / 4, 1 / 8]) {
    const candidate = ok(base.l * rho ** -exponent, nc, nh);
    const all = [textPrimary, textSecondary, textMuted].every((t) => contrast(t, candidate) >= 4.5);
    if (all) { surfaceSunken = candidate; note.sunkenExponent = exponent; break; }
  }
  if (!surfaceSunken) throw new Error(`${name}: no sunken depth keeps text legible`);
  const surfaces = [surfaceBase, surfaceRaised, surfaceSunken, surfaceOverlay];

  const inverseBase = polarity === 'dark' ? textSecondary : textPrimary;
  const surfaceInverse = inverseBase;
  const textInverse = polarity === 'dark' ? surfaceBase : surfaceRaised;

  // Accent
  const accent = lch(seed('accent-fill'));
  const accentFill = ok(accent.l, accent.c, accent.h);
  const accentHover = ok(accent.l * rho ** (toward * 0.25), accent.c, accent.h);
  const accentActive = ok(accent.l * rho ** (toward * 0.5), accent.c, accent.h);
  const tintL = (base.l + raised.l) / 2;
  const tint = (fill) => { const f = lch(fill); return ok(tintL, f.c / rho ** 4, f.h); };
  const accentTint = tint(accentFill);
  const accentText = solveLightness({ from: accentFill, direction: toward, backgrounds: [...surfaces, accentTint], target: 4.5 });
  const lightInk = ok(L0, nc / rho ** 2, nh);
  const darkInk = ok(L0 * rho ** -11, nc, nh);
  const textOnAccent = [lightInk, darkInk].sort((a, b) => contrast(b, accentFill) - contrast(a, accentFill))[0];
  const accentSecondary = ok(accent.l, accent.c, accent.h + 360 / 6);

  // Borders
  const bd = lch(seed('border-default'));
  const borderDefault = ok(bd.l, bd.c, bd.h);
  const borderSubtle = ok((base.l + bd.l) / 2, bd.c, bd.h);
  const borderEmphasis = solveLightness({ from: borderDefault, direction: toward, backgrounds: surfaces, target: 3 });

  // Signals
  const signalSeeds = {
    positive: seed('signal-positive-fill'),
    negative: seed('signal-negative-fill'),
    caution: seed('signal-caution-fill'),
  };
  const signals = {};
  for (const [kind, value] of Object.entries(signalSeeds)) {
    const f = lch(value);
    const fill = ok(f.l, f.c, f.h);
    const t = tint(fill);
    signals[kind] = {
      fill, tint: t,
      text: solveLightness({ from: fill, direction: toward, backgrounds: [...surfaces, t], target: 4.5 }),
    };
  }
  signals.info = { fill: accentFill, tint: accentTint, text: accentText };

  const focusRing = solveLightness({ from: accentFill, direction: toward, backgrounds: surfaces, target: 3 });
  const shadow = polarity === 'dark' ? ok(base.l * rho ** -3, nc, nh) : ok(primary.l, primary.c, primary.h);
  // Disabled text is quieter than text but must stay a legible label on every surface it can sit on: it takes the lightness at which the
  // canvas gives √4.5, then moves on in the same direction until each of the four surfaces gives at least that.
  const disabledFloor = Math.sqrt(4.5);
  const textDisabled = solveLightness({
    from: atContrast({ hue: nh, chroma: nc, background: surfaceBase, target: disabledFloor, direction: dir }),
    direction: toward, backgrounds: surfaces, target: disabledFloor,
  });

  // Data ground and neutrals
  const groundSeed = seed('data-surface');
  const ground = groundSeed
    ? (() => { const g = lch(groundSeed); return ok(g.l, g.c, g.h); })()
    : ok(base.l * rho ** -1, nc, nh);
  const gc = lch(hex(ground));
  const dataText = atContrast({ hue: gc.h, chroma: gc.c, background: ground, target: 7, direction: 'lighter' });
  const dataTextMuted = atContrast({ hue: gc.h, chroma: gc.c, background: ground, target: 4.5, direction: 'lighter' });
  const gridline = atContrast({ hue: gc.h, chroma: gc.c, background: ground, target: Math.sqrt(3), direction: 'lighter' });
  // Missing data is quieter than data: between the gridline (√3) and the 3:1 floor, tinted toward the ground's hue by a fraction of its chroma (never a
  // hue of its own). Its legend swatch is outlined.
  const noData = atContrast({ hue: gc.h, chroma: gc.c / rho ** 2, background: ground, target: Math.sqrt(Math.sqrt(3) * 3), direction: 'lighter' });
  const other = atContrast({ hue: gc.h, chroma: gc.c / 2, background: ground, target: 4.5, direction: 'lighter' });
  const unc = atContrast({ hue: gc.h, chroma: gc.c, background: ground, target: 7, direction: 'lighter' });
  // Annotations are neutral, never a hue a series can have: the contrast midway (geometric mean) between data text and the maximum.
  const annotation = atContrast({ hue: gc.h, chroma: gc.c, background: ground, target: Math.sqrt(7 * 21), direction: 'lighter' });
  const dataInkDark = ok(L0 * rho ** -11, gc.c, gc.h);
  const dataInkLight = ok(L0, gc.c / rho, gc.h);
  const uncertaintyAlpha = rho ** -8;

  // Reserved hue zones
  const D = 360 / colourInputs.zoneDivisions;
  const hp = lch(signalSeeds.positive).h;
  const hn = lch(signalSeeds.negative).h;
  const hb = accent.h;
  const inZone = (h) => hueDistance(h, hp) < D || hueDistance(h, hn) < D;
  const Ccap = Math.max(...Object.values(signalSeeds).map((v) => lch(v).c));
  const zoneRows = [
    { name: 'positive signal', hue: hp }, { name: 'negative signal', hue: hn },
    { name: 'accent', hue: hb }, { name: 'secondary accent', hue: accent.h + 60 },
  ].map((r) => ({
    ...r,
    distancePositive: Math.round(hueDistance(r.hue, hp) * 10) / 10,
    distanceNegative: Math.round(hueDistance(r.hue, hn) * 10) / 10,
    clear: r.name.includes('signal') ? true : !inZone(r.hue),
  }));

  // Categorical palette. Slot hues are shared by every theme (planCategoricalHues); each theme
  // chooses lightness and chroma per slot, farthest first, for fills and for thin dashed lines.
  const levels = [];
  for (let j = colourInputs.lightestSeriesStep; j <= 3.0001; j += 0.5) levels.push(L0 * rho ** -j);
  const duty = colourInputs.dashOn / (colourInputs.dashOn + colourInputs.dashOff);
  const line = (c) => asThinLine(c, ground, duty);
  const pairScore = (c, m, thin) => (thin ? Math.min(minViewDistance(c, m), minViewDistance(line(c), line(m))) : minViewDistance(c, m));
  const categorical = [];
  hues.forEach((h, slot) => {
    const pool = [];
    for (const L of levels) for (const C of [Ccap, Ccap / rho]) {
      const c = ok(L, C, h);
      if (contrast(c, ground) >= 3 && (slot >= colourInputs.lineSlots || contrast(line(c), ground) >= 3)) pool.push(c);
    }
    if (!pool.length) throw new Error(`${name}: no candidate for slot ${slot + 1}`);
    let best = pool[0];
    if (slot === 0) best = pool.reduce((x, c) => (distance(c, accentFill) < distance(x, accentFill) ? c : x));
    else {
      let bestScore = -1;
      for (const c of pool) {
        const score = Math.min(...categorical.map((m) => pairScore(c, m, slot < colourInputs.lineSlots)));
        if (score > bestScore) { best = c; bestScore = score; }
      }
    }
    categorical.push(best);
  });

  // Sequential ramp: brand hue rotating by one sixth of the circle toward higher hue angles.
  const n = colourInputs.sequentialSteps;
  const lowest = atContrast({ hue: hb, chroma: Ccap / rho, background: ground, target: 3, direction: 'lighter' });
  const lLow = lch(lowest).l;
  const lHigh = L0 * rho ** -0.5;
  // A step whose label would fall below 4.5:1 with both inks is moved along lightness by the
  // smallest amount that clears it.
  const labelled = (L, C, h) => {
    const best = (c) => Math.max(contrast(dataInkLight, c), contrast(dataInkDark, c));
    for (let k = 0; k < 200; k += 1) {
      for (const sign of [1, -1]) {
        const c = ok(L + sign * k * 0.002, C, h);
        if (best(c) >= 4.5) return c;
      }
    }
    throw new Error('no labelled step found');
  };
  const sequential = Array.from({ length: n }, (_, t) => labelled(lLow + ((lHigh - lLow) * t) / (n - 1), Ccap / rho, hb + (60 * t) / (n - 1)));

  // Heat ramp, for magnitudes drawn as heat (maps): pale yellow for low through deep red for high. It is
  // the one place a signal-adjacent hue carries no good or bad meaning, since the scale only orders magnitude.
  // Lightness falls linearly from the lightest sequential step to the lightest red that is still clearly apart
  // from the ground (the geometric mean of the 3:1 graphics floor and the 4.5:1 text floor); chroma rises as it
  // deepens; hue turns from the start hue to the end hue.
  const heatN = colourInputs.heatSteps;
  let heatTop = atContrast({ hue: colourInputs.heatHueTo, chroma: Ccap, background: ground, target: Math.sqrt(3 * 4.5), direction: 'lighter' });
  // Under protanopia a deep red darkens toward the no-data grey, so the deepest step is moved lighter, a little at a time,
  // until it is at least 2 JND from the no-data colour in every colour-vision view.
  for (let k = 0; k < 200 && minViewDistance(heatTop, noData) < 2.1 * colourInputs.jnd; k += 1) {
    heatTop = ok(lch(heatTop).l + 0.002, Ccap, colourInputs.heatHueTo);
  }
  const heatL0 = L0 * rho ** -0.5;
  const heatL1 = lch(heatTop).l;
  const heat = Array.from({ length: heatN }, (_, t) => ok(
    heatL0 + ((heatL1 - heatL0) * t) / (heatN - 1),
    Ccap * rho ** (-(heatN - 1 - t) / 2),
    colourInputs.heatHueFrom + ((colourInputs.heatHueTo - colourInputs.heatHueFrom) * t) / (heatN - 1),
  ));

  // Diverging ramp: cool side from the brand hue, warm side from the nearest hue outside the
  // reserved zone of the negative signal.
  const hw = (hn + D) % 360;
  const mid = atContrast({ hue: gc.h, chroma: gc.c, background: ground, target: 4.5, direction: 'lighter' });
  const lMid = lch(mid).l;
  const m = colourInputs.divergingSteps;
  const diverging = {};
  for (let i = -m; i <= m; i += 1) {
    const a = Math.abs(i);
    const L = lMid + ((lHigh - lMid) * a) / m;
    const C = (Ccap / rho) * (a / m);
    diverging[i] = i === 0 ? ok(lMid, gc.c, gc.h) : ok(L, C, i < 0 ? hb : hw);
  }

  // Change colours, the favourable one in the positive signal hue and the unfavourable one in the
  // negative: the calmest (lowest combined lightness) pair that is at least
  // changeSeparation JNDs apart under every colour-vision view and 3:1 against the ground.
  let change;
  let changeCost = Infinity;
  const changeFloor = colourInputs.changeSeparation * colourInputs.jnd;
  for (const Lf of levels) {
    for (const Lu of levels) {
      const favorable = ok(Lf, Ccap, hp);
      const unfavorable = ok(Lu, Ccap, hn);
      if (contrast(favorable, ground) < 3 || contrast(unfavorable, ground) < 3) continue;
      if (minViewDistance(favorable, unfavorable) < changeFloor) continue;
      if (Lf + Lu < changeCost) { changeCost = Lf + Lu; change = { favorable, unfavorable }; }
    }
  }
  if (!change) throw new Error(`${name}: no change pair clears ${changeFloor}`);
  const changeScore = minViewDistance(change.favorable, change.unfavorable);

  // Panel roles: the colour roles as they read on a dark data panel. A dark theme's own roles already read on dark, so they stand as
  // they are. A light theme solves each one again against the ground and the surfaces a panel can raise from it, in the same order of
  // steps as its own roles: text at its contrast targets, fills and lines at 3:1, tints between the ground and its first raise.
  const panelPaths = [
    ['surface', 'base'], ['surface', 'raised'], ['surface', 'sunken'], ['surface', 'overlay'], ['surface', 'inverse'],
    ['text', 'primary'], ['text', 'secondary'], ['text', 'muted'], ['text', 'disabled'], ['text', 'on-accent'], ['text', 'inverse'], ['text', 'link'],
    ['border', 'subtle'], ['border', 'default'], ['border', 'emphasis'],
    ['accent', 'fill'], ['accent', 'hover'], ['accent', 'active'], ['accent', 'text'], ['accent', 'tint'], ['accent', 'secondary'],
    ...['positive', 'negative', 'caution', 'info'].flatMap((k) => ['fill', 'text', 'tint'].map((part) => ['signal', k, part])),
    ['focus-ring'], ['shadow'],
  ];
  let panelColours;
  let panelSurfaces = [ground];
  if (polarity === 'light') {
    const pg = lch(hex(ground));
    const raisedP = ok(Math.min(L0, pg.l * rho ** 0.5), pg.c, pg.h);
    const sunkenP = ok(pg.l * rho ** -0.25, pg.c, pg.h);
    const overlayP = ok(Math.min(L0, lch(hex(raisedP)).l * rho ** 0.5), pg.c, pg.h);
    panelSurfaces = [ground, raisedP, sunkenP, overlayP];
    const textAt = (target) => atContrast({ hue: pg.h, chroma: pg.c, background: overlayP, target, direction: 'lighter' });
    const lighter = (from, backgrounds, target) => solveLightness({ from, direction: 1, backgrounds, target });
    const stepped = (color, exponent) => { const c = lch(hex(color)); return ok(c.l * rho ** exponent, c.c, c.h); };
    const pTint = (fill) => { const f = lch(hex(fill)); return ok((pg.l + lch(hex(raisedP)).l) / 2, f.c / rho ** 4, f.h); };
    // The fill is lifted until the dark ink reads on it and on its two raised steps (4.5:1), which also puts it past 3:1 on every panel surface.
    const lifted = lch(hex(lighter(accentFill, panelSurfaces, 3)));
    let fillL = lifted.l;
    const fillAt = (l) => ok(l, lifted.c, lifted.h);
    for (let i = 0; i < 600 && [0, 0.25, 0.5].some((e) => contrast(darkInk, stepped(fillAt(fillL), e)) < 4.5); i += 1) fillL += 0.002;
    const fill = fillAt(fillL);
    const tintA = pTint(fill);
    const fills = [fill, stepped(fill, 0.25), stepped(fill, 0.5)];
    const ink = darkInk;
    const accentTextP = lighter(accentFill, [...panelSurfaces, tintA], 4.5);
    const line = gridline;
    const afh = lch(hex(fill));
    const solved = {
      'surface-base': ground, 'surface-raised': raisedP, 'surface-sunken': sunkenP, 'surface-overlay': overlayP, 'surface-inverse': textAt(7),
      'text-primary': textAt(Math.sqrt(7 * 21)), 'text-secondary': textAt(7), 'text-muted': textAt(4.5),
      'text-disabled': lighter(atContrast({ hue: pg.h, chroma: pg.c, background: ground, target: disabledFloor, direction: 'lighter' }), panelSurfaces, disabledFloor),
      'text-on-accent': ink, 'text-inverse': ground, 'text-link': accentTextP,
      'border-subtle': ok((pg.l + lch(hex(line)).l) / 2, pg.c, pg.h), 'border-default': line, 'border-emphasis': lighter(line, panelSurfaces, 3),
      'accent-fill': fills[0], 'accent-hover': fills[1], 'accent-active': fills[2], 'accent-text': accentTextP, 'accent-tint': tintA,
      'accent-secondary': ok(afh.l, afh.c, afh.h + 360 / 6),
      'focus-ring': lighter(accentFill, panelSurfaces, 3), shadow,
      'signal-info-fill': fill, 'signal-info-text': accentTextP, 'signal-info-tint': tintA,
    };
    for (const k of ['positive', 'negative', 'caution']) {
      const f = lighter(signals[k].fill, panelSurfaces, 3);
      const tint = pTint(f);
      Object.assign(solved, { [`signal-${k}-fill`]: f, [`signal-${k}-tint`]: tint, [`signal-${k}-text`]: lighter(signals[k].fill, [...panelSurfaces, tint], 4.5) });
    }
    panelColours = solved;
  } else {
    panelColours = {
      'surface-base': surfaceBase, 'surface-raised': surfaceRaised, 'surface-sunken': surfaceSunken, 'surface-overlay': surfaceOverlay, 'surface-inverse': surfaceInverse,
      'text-primary': textPrimary, 'text-secondary': textSecondary, 'text-muted': textMuted, 'text-disabled': textDisabled, 'text-on-accent': textOnAccent, 'text-inverse': textInverse, 'text-link': accentText,
      'border-subtle': borderSubtle, 'border-default': borderDefault, 'border-emphasis': borderEmphasis,
      'accent-fill': accentFill, 'accent-hover': accentHover, 'accent-active': accentActive, 'accent-text': accentText, 'accent-tint': accentTint, 'accent-secondary': accentSecondary,
      ...Object.fromEntries(Object.entries(signals).flatMap(([k, v]) => [[`signal-${k}-fill`, v.fill], [`signal-${k}-text`, v.text], [`signal-${k}-tint`, v.tint]])),
      'focus-ring': focusRing, shadow,
    };
  }
  const panelTokens = Object.fromEntries(panelPaths.map((path) => [path.join('-'), GEN(polarity === 'light' ? hex(panelColours[path.join('-')]) : `{color.${path.join('.')}}`)]));

  // Tokens
  // Banded maps (choropleth with fixed bands, darker = more): the eight band colours are the same in both themes; the panel they sit on is a mid tone, so the
  // darkest bands read on it and the largest values are the most visible. The panel, borders, no-data fill and ink are per theme.
  const bandColours = ['#fbe7a3', '#f9cb73', '#f5a651', '#ec7f3d', '#da5a33', '#bb3a2e', '#8e2329', '#5c1424'];
  const mapColours = name === 'night'
    ? { panel: '#97a3b8', stroke: '#c3cbd8', noData: '#7b879c', ink: '#0d1628', inkMuted: '#1f2d47' }
    : { panel: '#c9d6dc', stroke: '#eef4f6', noData: '#a3b1b9', ink: '#071c24', inkMuted: '#2f4752' };

  // (The panel's ink only just reaches 7:1 on the Night panel, so no step is darker than the panel: its steps lift.)
  // The mid-tone map panel as a scope of its own, like the dark data panel's: every colour role as it reads ON the panel, in either theme, so a card whose body is that
  // panel (the year controls, buttons, the map and its legend) takes its colours from here. Dark ink on the panel; fills are the ink, text on them is the panel's colour;
  // lines are the ink mixed into the panel; signals are the theme's own hues, darkened until they read on the panel and its steps.
  const mapPanel = mapColours.panel;
  const mapL = lch(mapPanel);
  const mapSurfaces = [mapPanel, ok(Math.min(1, mapL.l + 0.025), mapL.c, mapL.h), ok(Math.min(1, mapL.l + 0.012), mapL.c, mapL.h), ok(Math.min(1, mapL.l + 0.045), mapL.c, mapL.h)];
  const mix = (color, duty) => asThinLine(color, mapPanel, duty);
  const darker = (from, backgrounds, target) => solveLightness({ from, direction: -1, backgrounds, target });
  const mapTint = mix(mapColours.ink, 0.08);
  const mapScope = {
    'surface-base': mapSurfaces[0], 'surface-raised': mapSurfaces[1], 'surface-sunken': mapSurfaces[2], 'surface-overlay': mapSurfaces[3], 'surface-inverse': mapColours.ink,
    'text-primary': mapColours.ink, 'text-secondary': mapColours.ink, 'text-muted': mapColours.inkMuted, 'text-disabled': darker(mix(mapColours.ink, 0.55), [...mapSurfaces, mapTint], disabledFloor),
    'text-on-accent': mapPanel, 'text-inverse': mapPanel, 'text-link': mapColours.ink,
    'border-subtle': mix(mapColours.ink, 0.18), 'border-default': mix(mapColours.ink, 0.45), 'border-emphasis': mapColours.inkMuted,
    'accent-fill': mapColours.ink, 'accent-hover': mix(mapColours.ink, 0.96), 'accent-active': mix(mapColours.ink, 0.92), 'accent-text': mapColours.ink, 'accent-tint': mapTint, 'accent-secondary': mapColours.inkMuted,
    'signal-info-fill': mapColours.ink, 'signal-info-text': mapColours.ink, 'signal-info-tint': mapTint,
    'focus-ring': mapColours.ink, shadow,
  };
  for (const k of ['positive', 'negative', 'caution']) {
    const f = darker(signals[k].fill, mapSurfaces, 3);
    const tint = mix(f, 0.14);
    Object.assign(mapScope, { [`signal-${k}-fill`]: f, [`signal-${k}-tint`]: tint, [`signal-${k}-text`]: darker(signals[k].fill, [...mapSurfaces, tint], 4.5) });
  }
  const mapScopeTokens = Object.fromEntries(panelPaths.map((path) => [path.join('-'), GEN(hex(mapScope[path.join('-')]))]));

  const t = {
    color: {
      surface: {
        base: GEN(hex(surfaceBase)), raised: GEN(hex(surfaceRaised)), sunken: GEN(hex(surfaceSunken)),
        overlay: GEN(hex(surfaceOverlay)), inverse: GEN(hex(surfaceInverse)),
      },
      text: {
        primary: GEN(hex(textPrimary)), secondary: GEN(hex(textSecondary)), muted: GEN(hex(textMuted)),
        disabled: GEN(hex(textDisabled)), 'on-accent': GEN(hex(textOnAccent)), inverse: GEN(hex(textInverse)),
        link: GEN(hex(accentText)),
      },
      border: { subtle: GEN(hex(borderSubtle)), default: GEN(hex(borderDefault)), emphasis: GEN(hex(borderEmphasis)) },
      accent: {
        fill: GEN(hex(accentFill)), hover: GEN(hex(accentHover)), active: GEN(hex(accentActive)),
        text: GEN(hex(accentText)), tint: GEN(hex(accentTint)), secondary: GEN(hex(accentSecondary)),
      },
      signal: Object.fromEntries(Object.entries(signals).map(([k, v]) => [k, {
        fill: GEN(hex(v.fill)), text: GEN(hex(v.text)), tint: GEN(hex(v.tint)),
      }])),
      'focus-ring': GEN(hex(focusRing)),
      shadow: GEN(hex(shadow)),
    },
    data: {
      band: Object.fromEntries(bandColours.map((c, i) => [String(i + 1), GEN(c)])),
      'map-panel': GEN(mapColours.panel),
      'map-stroke': GEN(mapColours.stroke),
      'map-no-data': GEN(mapColours.noData),
      'map-ink': GEN(mapColours.ink),
      'map-ink-muted': GEN(mapColours.inkMuted),
      surface: GEN(hex(ground)),
      text: GEN(hex(dataText)),
      'text-muted': GEN(hex(dataTextMuted)),
      gridline: GEN(hex(gridline)),
      'ink-dark': GEN(hex(dataInkDark)),
      'ink-light': GEN(hex(dataInkLight)),
      annotation: GEN(hex(annotation)),
      uncertainty: GEN(hex8(unc, Number(uncertaintyAlpha.toFixed(3)))),
      'no-data': GEN(hex(noData)),
      other: GEN(hex(other)),
      cat: Object.fromEntries(categorical.map((c, i) => [String(i + 1), GEN(hex(c))])),
      seq: Object.fromEntries(sequential.map((c, i) => [String(i + 1), GEN(hex(c))])),
      heat: Object.fromEntries(heat.map((c, i) => [String(i + 1), GEN(hex(c))])),
      div: Object.fromEntries(Object.entries(diverging).map(([i, c]) => [i < 0 ? `neg-${-i}` : i > 0 ? `pos-${i}` : 'mid', GEN(hex(c))])),
      change: { favorable: GEN(hex(change.favorable)), unfavorable: GEN(hex(change.unfavorable)) },
      panel: panelTokens,
      map: mapScopeTokens,
    },
  };

  // Checks
  const textRoles = { 'text-primary': [textPrimary, 7], 'text-secondary': [textSecondary, 4.5], 'text-muted': [textMuted, 4.5] };
  const surfaceNames = ['base', 'raised', 'sunken', 'overlay'];
  for (const [id, [foreground, target]] of Object.entries(textRoles)) surfaces.forEach((s, i) => check(`${id} on surface-${surfaceNames[i]}`, foreground, s, target));
  surfaces.forEach((s, i) => check(`text-link on surface-${surfaceNames[i]}`, accentText, s, 4.5));
  surfaces.forEach((s, i) => check(`text-disabled on surface-${surfaceNames[i]}`, textDisabled, s, disabledFloor));
  // On a data panel a light theme's disabled label is solved again against the panel's own surfaces; the same floor holds there.
  mapSurfaces.forEach((s, i) => check(`text-disabled on map panel surface-${surfaceNames[i]}`, mapScope['text-disabled'], s, disabledFloor));
  // A selected option that is disabled sits on the accent tint.
  check('text-disabled on accent-tint', textDisabled, accentTint, disabledFloor);
  check('text-disabled on map panel accent-tint', mapScope['text-disabled'], mapTint, disabledFloor);
  if (polarity === 'light') panelSurfaces.forEach((s, i) => check(`text-disabled on data panel surface-${surfaceNames[i]}`, panelColours['text-disabled'], s, disabledFloor));
  check('text-link on accent-tint', accentText, accentTint, 4.5);
  [accentFill, accentHover, accentActive].forEach((background, i) => check(`text-on-accent on accent-${['fill', 'hover', 'active'][i]}`, textOnAccent, background, 4.5));
  check('text-inverse on surface-inverse', textInverse, surfaceInverse, 4.5);
  for (const [k, v] of Object.entries(signals)) {
    surfaces.forEach((s, i) => check(`signal-${k}-text on surface-${surfaceNames[i]}`, v.text, s, 4.5));
    check(`signal-${k}-text on signal-${k}-tint`, v.text, v.tint, 4.5);
  }
  surfaces.forEach((s, i) => { check(`border-emphasis on surface-${surfaceNames[i]}`, borderEmphasis, s, 3); check(`focus-ring on surface-${surfaceNames[i]}`, focusRing, s, 3); });
  check('data-text on data-surface', dataText, ground, 7);
  check('data-text-muted on data-surface', dataTextMuted, ground, 4.5);
  check('data-annotation on data-surface', annotation, ground, 4.5);
  check('data-no-data on data-surface', noData, ground, Math.sqrt(Math.sqrt(3) * 3));
  check('text on data-no-data (data-ink-light)', dataInkLight, noData, 4.5);
  const bestInk = (mark) => (contrast(dataInkLight, mark) >= contrast(dataInkDark, mark) ? dataInkLight : dataInkDark);
  sequential.forEach((c, i) => check(`text on data-seq-${i + 1} (data-ink-light or data-ink-dark)`, bestInk(c), c, 4.5));
  Object.entries(diverging).forEach(([i, c]) => check(`text on data-div-${i} (data-ink-light or data-ink-dark)`, bestInk(c), c, 4.5));
  check('data-other on data-surface', other, ground, 3);
  check('data-gridline on data-surface', gridline, ground, 1.7, 'informational');
  categorical.forEach((c, i) => check(`data-cat-${i + 1} on data-surface`, c, ground, 3));
  sequential.forEach((c, i) => check(`data-seq-${i + 1} on data-surface`, c, ground, 3));
  // Country borders are drawn in the ground colour, so they stay visible exactly when the step reaches 3:1 against it.
  heat.forEach((c, i) => check(`data-heat-${i + 1} on data-surface (and the borders drawn in it)`, c, ground, 3));
  check('the deepest heat step on data-surface', heat[heatN - 1], ground, Math.sqrt(3 * 4.5));
  // Banded maps: the darkest band and the ink read on the map panel. The middle bands sit near the panel's luminance by design (they are told apart from it by hue and by
  // the border stroke), so they are recorded, not required: an accepted exception.
  check('data-band-8 on data-map-panel', bandColours[7], mapColours.panel, 5);
  check('data-map-ink on data-map-panel', mapColours.ink, mapColours.panel, 4.5);
  check('data-map-ink-muted on data-map-panel', mapColours.inkMuted, mapColours.panel, 4.5);
  bandColours.slice(0, 7).forEach((c, i) => check(`data-band-${i + 1} on data-map-panel (accepted exception: told apart by hue and the border stroke)`, c, mapColours.panel, 3, 'informational'));
  check('data-map-stroke on data-map-panel (the border drawn between countries)', mapColours.stroke, mapColours.panel, 1.1, 'informational');
  Object.entries(diverging).forEach(([i, c]) => check(`data-div-${i} on data-surface`, c, ground, 3));
  check('data-change-favorable on data-surface', change.favorable, ground, 3);
  check('data-change-unfavorable on data-surface', change.unfavorable, ground, 3);
  for (const [k, v] of Object.entries(signals)) check(`signal-${k}-fill on surface-base`, v.fill, surfaceBase, 3, 'informational');

  // Panel roles read on the ground and on every surface a panel can raise from it.
  const panelSurfaceNames = ['data-surface', 'data-panel-surface-raised', 'data-panel-surface-sunken', 'data-panel-surface-overlay'];
  const pc = panelColours;
  const panelTexts = { 'text-primary': 7, 'text-secondary': 4.5, 'text-muted': 4.5, 'text-link': 4.5, 'accent-text': 4.5, 'signal-positive-text': 4.5, 'signal-negative-text': 4.5, 'signal-caution-text': 4.5, 'signal-info-text': 4.5 };
  for (const [id, target] of Object.entries(panelTexts)) panelSurfaces.forEach((surface, i) => check(`data-panel-${id} on ${panelSurfaceNames[i]}`, pc[id], surface, target));
  for (const k of ['positive', 'negative', 'caution', 'info']) check(`data-panel-signal-${k}-text on data-panel-signal-${k}-tint`, pc[`signal-${k}-text`], pc[`signal-${k}-tint`], 4.5);
  check('data-panel-text-link on data-panel-accent-tint', pc['text-link'], pc['accent-tint'], 4.5);
  ['fill', 'hover', 'active'].forEach((part) => check(`data-panel-text-on-accent on data-panel-accent-${part}`, pc['text-on-accent'], pc[`accent-${part}`], 4.5));
  for (const id of ['border-emphasis', 'focus-ring', 'accent-fill', 'signal-positive-fill', 'signal-negative-fill', 'signal-caution-fill']) panelSurfaces.forEach((surface, i) => check(`data-panel-${id} on ${panelSurfaceNames[i]}`, pc[id], surface, 3));

  // The map panel scope: the same roles and targets as the dark data panel's, against the panel and the surfaces a card can raise from it.
  const mapSurfaceNames = ['data-map-panel', 'data-map-surface-raised', 'data-map-surface-sunken', 'data-map-surface-overlay'];
  const mapTexts = { 'text-primary': 7, 'text-secondary': 4.5, 'text-muted': 4.5, 'text-link': 4.5, 'accent-text': 4.5, 'signal-positive-text': 4.5, 'signal-negative-text': 4.5, 'signal-caution-text': 4.5, 'signal-info-text': 4.5 };
  for (const [id, target] of Object.entries(mapTexts)) mapSurfaces.forEach((surface, i) => check(`data-map-${id} on ${mapSurfaceNames[i]}`, mapScope[id], surface, target));
  for (const k of ['positive', 'negative', 'caution', 'info']) check(`data-map-signal-${k}-text on data-map-signal-${k}-tint`, mapScope[`signal-${k}-text`], mapScope[`signal-${k}-tint`], 4.5);
  check('data-map-text-link on data-map-accent-tint', mapScope['text-link'], mapScope['accent-tint'], 4.5);
  ['fill', 'hover', 'active'].forEach((part) => check(`data-map-text-on-accent on data-map-accent-${part}`, mapScope['text-on-accent'], mapScope[`accent-${part}`], 4.5));
  for (const id of ['border-emphasis', 'focus-ring', 'accent-fill', 'signal-positive-fill', 'signal-negative-fill', 'signal-caution-fill']) mapSurfaces.forEach((surface, i) => check(`data-map-${id} on ${mapSurfaceNames[i]}`, mapScope[id], surface, 3));

  // Hue-zone checks
  const hueChecks = [
    { id: 'accent hue clear of reserved zones', pass: !inZone(hb) },
    { id: 'secondary accent hue clear of reserved zones', pass: !inZone(accent.h + 60) },
    ...categorical.map((c, i) => ({ id: `data-cat-${i + 1} hue clear of reserved zones`, pass: !inZone(lch(c).h) })),
    ...categorical.map((c, i) => ({ id: `data-cat-${i + 1} keeps its shared hue`, pass: hueDistance(lch(c).h, hues[i]) <= 6 })),
  ];
  const firstSlots = hues.slice(0, colourInputs.lineSlots);
  const hueSeparation = Math.min(...firstSlots.flatMap((a, i) => firstSlots.slice(i + 1).map((b) => hueDistance(a, b))));
  hueChecks.push({ id: `first ${firstSlots.length} slots differ in hue by at least ${D}°`, pass: hueSeparation >= D });

  // Palette validation (distances in OKLab; JND = colourInputs.jnd)
  const jnd = colourInputs.jnd;
  const pairs = [];
  for (let a = 0; a < categorical.length; a += 1) for (let b = a + 1; b < categorical.length; b += 1) {
    pairs.push({ a: a + 1, b: b + 1, ...Object.fromEntries(viewNames.map((v) => [v, distance(categorical[a], categorical[b], v)])) });
  }
  const minByView = Object.fromEntries(viewNames.map((v) => [v, Math.min(...pairs.map((p) => p[v]))]));
  const linePairs = [];
  const lineSet = categorical.slice(0, colourInputs.lineSlots);
  for (let a = 0; a < lineSet.length; a += 1) for (let b = a + 1; b < lineSet.length; b += 1) {
    linePairs.push({ a: a + 1, b: b + 1, ...Object.fromEntries(viewNames.map((v) => [v, distance(line(lineSet[a]), line(lineSet[b]), v)])) });
  }
  const lineMinByView = Object.fromEntries(viewNames.map((v) => [v, Math.min(...linePairs.map((p) => p[v]))]));
  lineSet.forEach((c, i) => check(`data-cat-${i + 1} as a thin dashed line on data-surface`, line(c), ground, 3));
  const thresholds = { normal: 3 * jnd, protanopia: 2 * jnd, deuteranopia: 2 * jnd, tritanopia: 2 * jnd };
  const changeByView = Object.fromEntries(viewNames.map((v) => [v, distance(change.favorable, change.unfavorable, v)]));
  const heatSteps = heat.slice(1).map((c, i) => minViewDistance(c, heat[i]));
  const heatVsNoData = Math.min(...heat.map((c) => minViewDistance(c, noData)));
  const heatMonotone = heat.every((c, i) => i === 0 || lch(c).l < lch(heat[i - 1]).l);
  const seqSteps = sequential.slice(1).map((c, i) => minViewDistance(c, sequential[i]));
  const divSteps = Object.keys(diverging).map(Number).sort((a, b) => a - b).slice(1).map((k) => minViewDistance(diverging[k], diverging[k - 1]));
  const divAcross = {};
  viewNames.forEach((v) => { divAcross[v] = distance(diverging[-m], diverging[m], v); });

  const rampsOut = {
    neutral: ramp({ hue: nh, peak: nc, ratio: rho, top, steps: colourInputs.rampSteps }),
    brand: ramp({ hue: hb, peak: Math.max(accent.c, nc), ratio: rho, top, steps: colourInputs.rampSteps }),
  };

  return {
    tokens: t, checks, hueChecks, zoneRows, ramps: rampsOut,
    meta: {
      name, polarity, zoneHalfWidth: D, hp, hn, hb, hw, Ccap, sunkenExponent: note.sunkenExponent,
      uncertaintyAlpha, changeScore,
    },
    palette: {
      categorical: categorical.map((c) => hex(c)), pairs, minByView, thresholds, linePairs, lineMinByView, hues, hueSeparation, duty,
      change: { favorable: hex(change.favorable), unfavorable: hex(change.unfavorable), byView: changeByView },
      seqSteps, heatSteps, heatVsNoData, heatMonotone, divSteps, divAcross, jnd,
    },
  };
}
