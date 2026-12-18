import { anchorsToSvgPath, getResolvedSubpaths, pathObjectToSvgPath, shapeToAnchors } from './pathParser.js';
import { clamp } from './math.js';

export const LIQUID_GLASS_SUPPORTED_KINDS = new Set(['shape', 'path', 'text', 'image', 'group']);

export const DEFAULT_LIQUID_GLASS_CONFIG = {
  enabled: false,
  presetId: 'crystal',
  blur: 18,
  refraction: 18,
  dispersion: 0.36,
  saturation: 1.6,
  brightness: 1.08,
  tintColor: '#FFFFFF',
  tintOpacity: 0.16,
  specularIntensity: 0.74,
  specularAngle: -42,
  innerGlow: 0.68,
  frostGrain: 0.06,
  edgeThickness: 1.4,
  edgeColor: '#FFFFFF',
  edgeOpacity: 0.54,
  shadowOpacity: 0.26,
  shadowBlur: 18,
  shadowOffsetY: 10,
  keepObjectFill: false,
};

export const LIQUID_GLASS_PRESETS = [
  {
    id: 'crystal',
    name: 'Liquid Cristal',
    shortName: 'Cristal',
    swatch: 'linear-gradient(135deg, rgba(255,255,255,0.88), rgba(186,230,253,0.45) 55%, rgba(255,255,255,0.65))',
    config: {
      enabled: true,
      presetId: 'crystal',
      blur: 18,
      refraction: 20,
      dispersion: 0.38,
      saturation: 1.65,
      brightness: 1.1,
      tintColor: '#FFFFFF',
      tintOpacity: 0.15,
      specularIntensity: 0.78,
      specularAngle: -42,
      innerGlow: 0.72,
      frostGrain: 0.04,
      edgeThickness: 1.4,
      edgeColor: '#FFFFFF',
      edgeOpacity: 0.58,
      shadowOpacity: 0.26,
      shadowBlur: 20,
      shadowOffsetY: 10,
      keepObjectFill: false,
    },
  },
  {
    id: 'frosted',
    name: 'Vidro Fosco',
    shortName: 'Fosco',
    swatch: 'linear-gradient(135deg, rgba(248,250,252,0.92), rgba(203,213,225,0.68))',
    config: {
      enabled: true,
      presetId: 'frosted',
      blur: 28,
      refraction: 10,
      dispersion: 0.18,
      saturation: 1.42,
      brightness: 1.12,
      tintColor: '#F8FAFC',
      tintOpacity: 0.30,
      specularIntensity: 0.48,
      specularAngle: -35,
      innerGlow: 0.52,
      frostGrain: 0.24,
      edgeThickness: 1.2,
      edgeColor: '#FFFFFF',
      edgeOpacity: 0.48,
      shadowOpacity: 0.22,
      shadowBlur: 18,
      shadowOffsetY: 8,
      keepObjectFill: false,
    },
  },
  {
    id: 'obsidian',
    name: 'Obsidian Escuro',
    shortName: 'Obsidian',
    swatch: 'linear-gradient(135deg, rgba(30,41,59,0.92), rgba(15,23,42,0.85) 60%, rgba(148,163,184,0.38))',
    config: {
      enabled: true,
      presetId: 'obsidian',
      blur: 22,
      refraction: 16,
      dispersion: 0.32,
      saturation: 1.55,
      brightness: 0.86,
      tintColor: '#0B1020',
      tintOpacity: 0.48,
      specularIntensity: 0.66,
      specularAngle: -45,
      innerGlow: 0.54,
      frostGrain: 0.06,
      edgeThickness: 1.3,
      edgeColor: '#E2E8F0',
      edgeOpacity: 0.36,
      shadowOpacity: 0.42,
      shadowBlur: 24,
      shadowOffsetY: 12,
      keepObjectFill: false,
    },
  },
  {
    id: 'prism',
    name: 'Prisma Cromático',
    shortName: 'Prisma',
    swatch: 'linear-gradient(135deg, rgba(56,189,248,0.68), rgba(244,114,182,0.52) 50%, rgba(255,255,255,0.78))',
    config: {
      enabled: true,
      presetId: 'prism',
      blur: 14,
      refraction: 32,
      dispersion: 0.85,
      saturation: 1.95,
      brightness: 1.12,
      tintColor: '#E0F2FE',
      tintOpacity: 0.14,
      specularIntensity: 0.88,
      specularAngle: -50,
      innerGlow: 0.82,
      frostGrain: 0.02,
      edgeThickness: 1.6,
      edgeColor: '#FFFFFF',
      edgeOpacity: 0.68,
      shadowOpacity: 0.28,
      shadowBlur: 22,
      shadowOffsetY: 10,
      keepObjectFill: false,
    },
  },
  {
    id: 'polar',
    name: 'Gelo Polar',
    shortName: 'Gelo',
    swatch: 'linear-gradient(135deg, rgba(186,230,253,0.85), rgba(56,189,248,0.45))',
    config: {
      enabled: true,
      presetId: 'polar',
      blur: 24,
      refraction: 22,
      dispersion: 0.48,
      saturation: 1.5,
      brightness: 1.14,
      tintColor: '#7DD3FC',
      tintOpacity: 0.22,
      specularIntensity: 0.72,
      specularAngle: -40,
      innerGlow: 0.76,
      frostGrain: 0.16,
      edgeThickness: 1.5,
      edgeColor: '#BAE6FD',
      edgeOpacity: 0.62,
      shadowOpacity: 0.24,
      shadowBlur: 20,
      shadowOffsetY: 9,
      keepObjectFill: false,
    },
  },
  {
    id: 'amber',
    name: 'Âmbar Dourado',
    shortName: 'Âmbar',
    swatch: 'linear-gradient(135deg, rgba(253,230,138,0.85), rgba(245,158,11,0.48))',
    config: {
      enabled: true,
      presetId: 'amber',
      blur: 16,
      refraction: 20,
      dispersion: 0.42,
      saturation: 1.7,
      brightness: 1.1,
      tintColor: '#F59E0B',
      tintOpacity: 0.20,
      specularIntensity: 0.80,
      specularAngle: -38,
      innerGlow: 0.72,
      frostGrain: 0.06,
      edgeThickness: 1.5,
      edgeColor: '#FDE68A',
      edgeOpacity: 0.56,
      shadowOpacity: 0.30,
      shadowBlur: 20,
      shadowOffsetY: 10,
      keepObjectFill: false,
    },
  },
];

export function canObjectUseLiquidGlass(obj) {
  return Boolean(obj && LIQUID_GLASS_SUPPORTED_KINDS.has(obj.kind));
}

export function hasActiveLiquidGlass(obj) {
  return Boolean(obj && canObjectUseLiquidGlass(obj) && obj.liquidGlass?.enabled);
}

export function normalizeLiquidGlassConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const preset = LIQUID_GLASS_PRESETS.find((p) => p.id === src.presetId);
  const base = preset ? { ...DEFAULT_LIQUID_GLASS_CONFIG, ...preset.config } : { ...DEFAULT_LIQUID_GLASS_CONFIG };
  const num = (v, fb, lo, hi) => {
    const n = Number(v);
    return Number.isFinite(n) ? clamp(n, lo, hi) : fb;
  };
  return {
    enabled: Boolean(src.enabled),
    presetId: typeof src.presetId === 'string' && src.presetId ? src.presetId : base.presetId,
    blur: num(src.blur, base.blur, 0, 60),
    refraction: num(src.refraction, base.refraction, 0, 50),
    dispersion: num(src.dispersion, base.dispersion, 0, 1),
    saturation: num(src.saturation, base.saturation, 0.4, 3),
    brightness: num(src.brightness, base.brightness, 0.5, 1.8),
    tintColor: typeof src.tintColor === 'string' && src.tintColor.trim() ? src.tintColor.trim() : base.tintColor,
    tintOpacity: num(src.tintOpacity, base.tintOpacity, 0, 0.9),
    specularIntensity: num(src.specularIntensity, base.specularIntensity, 0, 1),
    specularAngle: num(src.specularAngle, base.specularAngle, -180, 180),
    innerGlow: num(src.innerGlow, base.innerGlow, 0, 1),
    frostGrain: num(src.frostGrain, base.frostGrain, 0, 0.5),
    edgeThickness: num(src.edgeThickness, base.edgeThickness, 0, 12),
    edgeColor: typeof src.edgeColor === 'string' && src.edgeColor.trim() ? src.edgeColor.trim() : base.edgeColor,
    edgeOpacity: num(src.edgeOpacity, base.edgeOpacity, 0, 1),
    shadowOpacity: num(src.shadowOpacity, base.shadowOpacity, 0, 0.9),
    shadowBlur: num(src.shadowBlur, base.shadowBlur, 0, 60),
    shadowOffsetY: num(src.shadowOffsetY, base.shadowOffsetY, -40, 50),
    keepObjectFill: Boolean(src.keepObjectFill),
  };
}

export function createLiquidGlassFromPreset(presetId = 'crystal', overrides = {}) {
  const preset = LIQUID_GLASS_PRESETS.find((p) => p.id === presetId) || LIQUID_GLASS_PRESETS[0];
  return normalizeLiquidGlassConfig({
    ...preset.config,
    ...overrides,
    enabled: overrides.enabled !== undefined ? overrides.enabled : true,
    presetId: preset.id,
  });
}

// =========================================================================
// Exact 2D Affine Matrix Math matching computeObjectTransformString
// Matrix form: [a, b, c, d, e, f] => x' = a*x + c*y + e, y' = b*x + d*y + f
// =========================================================================

export function multiplyAffine(m1, m2) {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

export function invertAffineMatrix(m) {
  const [a, b, c, d, e, f] = m;
  const det = a * d - b * c;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-10) {
    return [1, 0, 0, 1, 0, 0];
  }
  const invDet = 1 / det;
  return [
    d * invDet,
    -b * invDet,
    -c * invDet,
    a * invDet,
    (c * f - d * e) * invDet,
    (b * e - a * f) * invDet,
  ];
}

export function applyAffineToPoint(m, pt) {
  return {
    x: m[0] * pt.x + m[2] * pt.y + m[4],
    y: m[1] * pt.x + m[3] * pt.y + m[5],
  };
}

export function formatSvgMatrix(m, precision = 5) {
  const fmt = (n) => {
    const v = Math.abs(n) < 1e-9 ? 0 : n;
    return Number(v.toFixed(precision));
  };
  return `matrix(${fmt(m[0])}, ${fmt(m[1])}, ${fmt(m[2])}, ${fmt(m[3])}, ${fmt(m[4])}, ${fmt(m[5])})`;
}

export function buildObjectLocalMatrix(obj, offsetX = 0, offsetY = 0) {
  const tr = obj?.transform || {};
  const relX = (tr.x || 0) - offsetX;
  const relY = (tr.y || 0) - offsetY;
  const width = tr.width || 0;
  const height = tr.height || 0;
  const px = width * (tr.pivotX ?? 0.5);
  const py = height * (tr.pivotY ?? 0.5);

  let m = [1, 0, 0, 1, relX, relY];

  if (tr.rotation) {
    const rad = (tr.rotation * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    m = multiplyAffine(m, [1, 0, 0, 1, px, py]);
    m = multiplyAffine(m, [cos, sin, -sin, cos, 0, 0]);
    m = multiplyAffine(m, [1, 0, 0, 1, -px, -py]);
  }

  if (tr.skewX || tr.skewY) {
    m = multiplyAffine(m, [1, 0, 0, 1, px, py]);
    if (tr.skewX) {
      const tx = Math.tan((tr.skewX * Math.PI) / 180);
      m = multiplyAffine(m, [1, 0, tx, 1, 0, 0]);
    }
    if (tr.skewY) {
      const ty = Math.tan((tr.skewY * Math.PI) / 180);
      m = multiplyAffine(m, [1, ty, 0, 1, 0, 0]);
    }
    m = multiplyAffine(m, [1, 0, 0, 1, -px, -py]);
  }

  if (tr.flipX || tr.flipY) {
    const sx = tr.flipX ? -1 : 1;
    const sy = tr.flipY ? -1 : 1;
    const fx = tr.flipX ? width : 0;
    const fy = tr.flipY ? height : 0;
    m = multiplyAffine(m, [sx, 0, 0, sy, fx, fy]);
  }

  return m;
}

export function computeCumulativeWorldMatrix(obj, doc, rootOffsetX = 0, rootOffsetY = 0) {
  if (!obj) return [1, 0, 0, 1, 0, 0];
  const chain = [];
  const seen = new Set();
  let cur = obj;
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    chain.unshift(cur);
    cur = cur.parentId && doc?.objects ? doc.objects[cur.parentId] : null;
  }
  let m = [1, 0, 0, 1, 0, 0];
  for (let i = 0; i < chain.length; i++) {
    const node = chain[i];
    const parent = i > 0 ? chain[i - 1] : null;
    const ox = parent ? (parent.transform?.x || 0) : rootOffsetX;
    const oy = parent ? (parent.transform?.y || 0) : rootOffsetY;
    m = multiplyAffine(m, buildObjectLocalMatrix(node, ox, oy));
  }
  return m;
}

export function computeObjectWorldAabb(obj, doc, rootOffsetX = 0, rootOffsetY = 0, pad = 0) {
  const m = computeCumulativeWorldMatrix(obj, doc, rootOffsetX, rootOffsetY);
  const b = computeObjectLocalTightBox(obj, doc);
  const corners = [
    applyAffineToPoint(m, { x: b.minX, y: b.minY }),
    applyAffineToPoint(m, { x: b.maxX, y: b.minY }),
    applyAffineToPoint(m, { x: b.maxX, y: b.maxY }),
    applyAffineToPoint(m, { x: b.minX, y: b.maxY }),
  ];
  const minX = Math.min(...corners.map((p) => p.x)) - pad;
  const minY = Math.min(...corners.map((p) => p.y)) - pad;
  const maxX = Math.max(...corners.map((p) => p.x)) + pad;
  const maxY = Math.max(...corners.map((p) => p.y)) + pad;
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

export function aabbOverlaps(a, b, margin = 0) {
  if (!a || !b) return true;
  return !(
    a.maxX + margin < b.minX ||
    a.minX - margin > b.maxX ||
    a.maxY + margin < b.minY ||
    a.minY - margin > b.maxY
  );
}

/**
 * Tight local bounding box for filter regions and gradient endpoints.
 * Falls back gracefully to transform.width/height, and handles open/zero-thickness paths.
 */
export function computeObjectLocalTightBox(obj, doc = null) {
  const w = Math.max(0, obj?.transform?.width || 0);
  const h = Math.max(0, obj?.transform?.height || 0);
  let minX = 0;
  let minY = 0;
  let maxX = w;
  let maxY = h;

  if (obj?.kind === 'path' || obj?.kind === 'shape') {
    const subs = obj.kind === 'path' ? getResolvedSubpaths(obj) : [{ anchors: shapeToAnchors(obj).anchors }];
    let pMinX = Infinity;
    let pMinY = Infinity;
    let pMaxX = -Infinity;
    let pMaxY = -Infinity;
    subs.forEach((sp) => {
      (sp.anchors || []).forEach((a) => {
        pMinX = Math.min(pMinX, a.x);
        pMinY = Math.min(pMinY, a.y);
        pMaxX = Math.max(pMaxX, a.x);
        pMaxY = Math.max(pMaxY, a.y);
        if (a.inHandle) {
          pMinX = Math.min(pMinX, a.inHandle.x);
          pMinY = Math.min(pMinY, a.inHandle.y);
          pMaxX = Math.max(pMaxX, a.inHandle.x);
          pMaxY = Math.max(pMaxY, a.inHandle.y);
        }
        if (a.outHandle) {
          pMinX = Math.min(pMinX, a.outHandle.x);
          pMinY = Math.min(pMinY, a.outHandle.y);
          pMaxX = Math.max(pMaxX, a.outHandle.x);
          pMaxY = Math.max(pMaxY, a.outHandle.y);
        }
      });
    });
    if (Number.isFinite(pMinX)) {
      minX = Math.min(minX, pMinX);
      minY = Math.min(minY, pMinY);
      maxX = Math.max(maxX, pMaxX);
      maxY = Math.max(maxY, pMaxY);
    }
  } else if (obj?.kind === 'image') {
    const crop = obj.crop || { x: 0, y: 0, width: 1, height: 1 };
    minX = (crop.x || 0) * w;
    minY = (crop.y || 0) * h;
    maxX = minX + (crop.width ?? 1) * w;
    maxY = minY + (crop.height ?? 1) * h;
  } else if (obj?.kind === 'group' && doc?.objects && Array.isArray(obj.childIds) && obj.childIds.length > 0) {
    // Expand if children overflow group's nominal width/height
    let gMinX = 0;
    let gMinY = 0;
    let gMaxX = w;
    let gMaxY = h;
    obj.childIds.forEach((cid) => {
      const ch = doc.objects[cid];
      if (!ch || !ch.visible) return;
      const lm = buildObjectLocalMatrix(ch, obj.transform.x || 0, obj.transform.y || 0);
      const cb = computeObjectLocalTightBox(ch, doc);
      [
        { x: cb.minX, y: cb.minY },
        { x: cb.maxX, y: cb.minY },
        { x: cb.maxX, y: cb.maxY },
        { x: cb.minX, y: cb.maxY },
      ].forEach((pt) => {
        const tp = applyAffineToPoint(lm, pt);
        gMinX = Math.min(gMinX, tp.x);
        gMinY = Math.min(gMinY, tp.y);
        gMaxX = Math.max(gMaxX, tp.x);
        gMaxY = Math.max(gMaxY, tp.y);
      });
    });
    minX = gMinX;
    minY = gMinY;
    maxX = gMaxX;
    maxY = gMaxY;
  }

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

/**
 * Collects flattened vector path entries { d, fillRule, transformStr } for shapes/paths/images
 * inside a group so <clipPath> and glass edge overlays never contain invalid nested <g> or duplicate IDs.
 */
export function collectGroupClipShapes(groupObj, doc, parentMatrix = [1, 0, 0, 1, 0, 0], out = []) {
  if (!groupObj || !doc?.objects || !Array.isArray(groupObj.childIds)) return out;
  const startIdx = (groupObj.hasClipMask || groupObj.hasOpacityMask) && groupObj.childIds.length > 1 ? 1 : 0;
  for (let i = startIdx; i < groupObj.childIds.length; i++) {
    const child = doc.objects[groupObj.childIds[i]];
    if (!child || !child.visible) continue;
    const localM = buildObjectLocalMatrix(child, groupObj.transform?.x || 0, groupObj.transform?.y || 0);
    const mat = multiplyAffine(parentMatrix, localM);
    const trStr = formatSvgMatrix(mat, 4);
    if (child.kind === 'shape' || child.kind === 'path') {
      const d = child.kind === 'shape'
        ? (() => { const { anchors, closed } = shapeToAnchors(child); return anchorsToSvgPath(anchors, closed); })()
        : pathObjectToSvgPath(child);
      if (d) {
        out.push({
          kind: 'path',
          d,
          fillRule: child.fillRule || (child.subpaths && child.subpaths.length > 1 ? 'evenodd' : undefined),
          transform: trStr,
        });
      }
    } else if (child.kind === 'image') {
      const w = child.transform?.width || 0;
      const h = child.transform?.height || 0;
      const crop = child.crop || { x: 0, y: 0, width: 1, height: 1 };
      out.push({
        kind: 'rect',
        x: (crop.x || 0) * w,
        y: (crop.y || 0) * h,
        width: (crop.width ?? 1) * w,
        height: (crop.height ?? 1) * h,
        transform: trStr,
      });
    } else if (child.kind === 'group') {
      collectGroupClipShapes(child, doc, mat, out);
    }
  }
  return out;
}

/**
 * Computes SVG <filter> primitive specifications for the optical Liquid Glass backdrop & outer shadow.
 */
export function buildLiquidGlassFilterSpec(cfg, localBox, lowComplexity = false) {
  const c = normalizeLiquidGlassConfig(cfg);
  const stdDev = Number((c.blur * 0.55).toFixed(2));
  const refraction = lowComplexity ? 0 : c.refraction;
  const minDim = Math.max(40, Math.min(localBox.width, localBox.height));
  const baseFreq = Number(clamp(2.4 / minDim, 0.004, 0.026).toFixed(4));
  const margin = Math.ceil(c.blur * 1.8 + refraction * 1.4 + 28);

  const fx = Number((localBox.minX - margin).toFixed(2));
  const fy = Number((localBox.minY - margin).toFixed(2));
  const fw = Number((localBox.width + margin * 2).toFixed(2));
  const fh = Number((localBox.height + margin * 2).toFixed(2));

  const primitives = [];
  let lastResult = 'SourceGraphic';

  if (stdDev > 0.05) {
    primitives.push({
      tag: 'feGaussianBlur',
      attrs: {
        in: lastResult,
        stdDeviation: stdDev,
        edgeMode: 'duplicate',
        result: 'lg_blur',
      },
    });
    lastResult = 'lg_blur';
  }

  if (Math.abs(c.saturation - 1) > 0.01) {
    primitives.push({
      tag: 'feColorMatrix',
      attrs: {
        in: lastResult,
        type: 'saturate',
        values: Number(c.saturation.toFixed(3)),
        result: 'lg_sat',
      },
    });
    lastResult = 'lg_sat';
  }

  if (Math.abs(c.brightness - 1) > 0.01) {
    const slope = Number(c.brightness.toFixed(3));
    primitives.push({
      tag: 'feComponentTransfer',
      attrs: { in: lastResult, result: 'lg_bright' },
      children: [
        { tag: 'feFuncR', attrs: { type: 'linear', slope } },
        { tag: 'feFuncG', attrs: { type: 'linear', slope } },
        { tag: 'feFuncB', attrs: { type: 'linear', slope } },
      ],
    });
    lastResult = 'lg_bright';
  }

  if (refraction > 0.2) {
    primitives.push({
      tag: 'feTurbulence',
      attrs: {
        type: 'fractalNoise',
        baseFrequency: baseFreq,
        numOctaves: 2,
        seed: 7,
        result: 'lg_ripple',
      },
    });
    primitives.push({
      tag: 'feDisplacementMap',
      attrs: {
        in: lastResult,
        in2: 'lg_ripple',
        scale: Number(refraction.toFixed(2)),
        xChannelSelector: 'R',
        yChannelSelector: 'G',
        result: 'lg_disp',
      },
    });
    lastResult = 'lg_disp';
  }

  if (c.frostGrain > 0.01 && !lowComplexity) {
    const grainScale = Number((c.frostGrain * 26).toFixed(2));
    primitives.push({
      tag: 'feTurbulence',
      attrs: {
        type: 'fractalNoise',
        baseFrequency: '0.68',
        numOctaves: 1,
        seed: 19,
        result: 'lg_grain_noise',
      },
    });
    primitives.push({
      tag: 'feDisplacementMap',
      attrs: {
        in: lastResult,
        in2: 'lg_grain_noise',
        scale: grainScale,
        xChannelSelector: 'R',
        yChannelSelector: 'B',
        result: 'lg_grain',
      },
    });
    lastResult = 'lg_grain';
  }

  // Fallback no-op if all sliders are zeroed so <filter> remains valid
  if (primitives.length === 0) {
    primitives.push({
      tag: 'feOffset',
      attrs: { in: 'SourceGraphic', dx: 0, dy: 0, result: 'lg_noop' },
    });
  }

  return {
    filterAttrs: {
      filterUnits: 'userSpaceOnUse',
      x: fx,
      y: fy,
      width: fw,
      height: fh,
      'color-interpolation-filters': 'sRGB',
    },
    primitives,
    worldPadBounds: { x: fx - 24, y: fy - 24, width: fw + 48, height: fh + 48 },
    margin,
  };
}

export function computeSpecularGradientEndpoints(angleDeg = -42) {
  const rad = ((angleDeg || 0) * Math.PI) / 180;
  const cx = 50;
  const cy = 50;
  const dx = 50 * Math.cos(rad);
  const dy = 50 * Math.sin(rad);
  return {
    x1: `${Number((cx - dx).toFixed(1))}%`,
    y1: `${Number((cy - dy).toFixed(1))}%`,
    x2: `${Number((cx + dx).toFixed(1))}%`,
    y2: `${Number((cy + dy).toFixed(1))}%`,
  };
}
