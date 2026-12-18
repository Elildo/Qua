import { svgEl } from '../core/dom.js';
import {
  buildLiquidGlassFilterSpec,
  collectGroupClipShapes,
  computeCumulativeWorldMatrix,
  computeObjectLocalTightBox,
  computeSpecularGradientEndpoints,
  formatSvgMatrix,
  hasActiveLiquidGlass,
  invertAffineMatrix,
  normalizeLiquidGlassConfig,
} from '../geometry/liquidGlassEngine.js';
import { anchorsToSvgPath, pathObjectToSvgPath, shapeToAnchors } from '../geometry/pathParser.js';
import { getTrimmedObjectSvgPath, hasActiveStrokeTrim } from '../geometry/strokeEndingsEngine.js';
import { layoutTextBox, resolveStyledSegments } from '../typography/textRenderer.js';

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtAttrVal(v) {
  if (typeof v === 'number') return String(Number(v.toFixed(4)));
  return String(v);
}

function serializeSvgTag(tag, attrs = {}, children = []) {
  const attrParts = [];
  Object.entries(attrs).forEach(([k, v]) => {
    if (v === undefined || v === null || v === false) return;
    attrParts.push(`${k}="${escapeXml(fmtAttrVal(v))}"`);
  });
  const open = attrParts.length > 0 ? `<${tag} ${attrParts.join(' ')}` : `<${tag}`;
  if (!children || children.length === 0) return `${open}/>`;
  return `${open}>${children.join('')}</${tag}>`;
}

function serializeSpecNode(spec) {
  const children = Array.isArray(spec.children) ? spec.children.map(serializeSpecNode) : [];
  return serializeSvgTag(spec.tag, spec.attrs, children);
}

function domSpecNode(spec) {
  const children = Array.isArray(spec.children) ? spec.children.map(domSpecNode) : [];
  return svgEl(spec.tag, spec.attrs || {}, children);
}

/**
 * Extracts flattened <text> clip elements for SVG <clipPath> compatibility
 * (avoiding nested <g> or <defs> inside <clipPath>).
 */
function buildTextClipSpecs(obj, doc) {
  const t = obj.text;
  if (!t) return [];
  const { width, height } = obj.transform || { width: 100, height: 40 };

  if (t.textPathId && doc?.objects?.[t.textPathId]) {
    const segs = resolveStyledSegments(t, 1);
    const fullStr = segs.map((s) => (s.text || '').replace(/\n+/g, ' ')).join('');
    if (!fullStr) return [];
    const lead = segs[0] || {};
    return [
      {
        tag: 'text',
        attrs: {
          x: 0,
          y: lead.effectiveFontSize || t.fontSize || 24,
          'font-family': lead.fontFamily || t.fontFamily || 'Inter',
          'font-size': lead.effectiveFontSize || t.fontSize || 24,
          'font-weight': lead.fontWeight || t.fontWeight || 600,
          'font-style': lead.fontStyle || (lead.italic ? 'italic' : 'normal'),
        },
        textContent: fullStr,
      },
    ];
  }

  const { lines } = layoutTextBox(t, width, height);
  const out = [];
  lines.forEach((line) => {
    line.segments.forEach((seg) => {
      if (!seg.text) return;
      const sx = (seg.scaleX ?? 100) / 100;
      const sy = (seg.scaleY ?? 100) / 100;
      const sk = seg.skewX || 0;
      const segY = line.y + (seg.baselineDy || 0);
      const txParts = [];
      if (Math.abs(sk) > 0.1 || Math.abs(sx - 1) > 0.001 || Math.abs(sy - 1) > 0.001) {
        txParts.push(`translate(${seg.x}, ${segY})`);
        if (Math.abs(sk) > 0.1) txParts.push(`skewX(${-sk})`);
        if (Math.abs(sx - 1) > 0.001 || Math.abs(sy - 1) > 0.001) txParts.push(`scale(${sx}, ${sy})`);
      }
      out.push({
        tag: 'text',
        attrs: {
          x: txParts.length > 0 ? 0 : seg.x,
          y: txParts.length > 0 ? 0 : segY,
          transform: txParts.length > 0 ? txParts.join(' ') : undefined,
          'text-anchor': 'start',
          'xml:space': 'preserve',
          'font-family': seg.fontFamily,
          'font-size': seg.effectiveFontSize,
          'font-weight': seg.fontWeight,
          'font-style': seg.fontStyle || (seg.italic ? 'italic' : 'normal'),
          'font-variant': seg.smallCaps ? 'small-caps' : 'normal',
          'letter-spacing': (seg.letterSpacing || 0) / Math.max(0.1, sx),
          'word-spacing': (seg.wordSpacing || 0) / Math.max(0.1, sx),
        },
        textContent: seg.text,
      });
    });
  });
  return out;
}

function getGeometryDescriptor(obj, doc) {
  const { width = 100, height = 100 } = obj.transform || {};
  if (obj.kind === 'shape' || obj.kind === 'path') {
    const d = obj.kind === 'shape'
      ? (() => { const { anchors, closed } = shapeToAnchors(obj); return anchorsToSvgPath(anchors, closed); })()
      : pathObjectToSvgPath(obj);
    const fillRule = obj.fillRule || (obj.subpaths && obj.subpaths.length > 1 ? 'evenodd' : undefined);
    const shapes = d ? [{ kind: 'path', d, fillRule }] : [];
    return { mode: 'vector', shapes, isOpenStrokeOnly: false };
  }
  if (obj.kind === 'image') {
    const crop = obj.crop || { x: 0, y: 0, width: 1, height: 1 };
    const cx = (crop.x || 0) * width;
    const cy = (crop.y || 0) * height;
    const cw = (crop.width ?? 1) * width;
    const ch = (crop.height ?? 1) * height;
    return {
      mode: 'vector',
      shapes: [{ kind: 'rect', x: cx, y: cy, width: cw, height: ch }],
    };
  }
  if (obj.kind === 'group') {
    const shapes = collectGroupClipShapes(obj, doc);
    if (shapes.length === 0) {
      shapes.push({ kind: 'rect', x: 0, y: 0, width: Math.max(1, width), height: Math.max(1, height) });
    }
    return { mode: 'group', shapes };
  }
  if (obj.kind === 'text') {
    return {
      mode: 'text',
      textSpecs: buildTextClipSpecs(obj, doc),
    };
  }
  return { mode: 'vector', shapes: [] };
}

function renderShapeDom(shape, attrs = {}) {
  if (shape.kind === 'rect') {
    return svgEl('rect', {
      x: shape.x,
      y: shape.y,
      width: shape.width,
      height: shape.height,
      transform: shape.transform,
      ...attrs,
    });
  }
  return svgEl('path', {
    d: shape.d,
    'fill-rule': shape.fillRule,
    transform: shape.transform,
    ...attrs,
  });
}

function renderShapeMarkup(shape, attrs = {}) {
  if (shape.kind === 'rect') {
    return serializeSvgTag('rect', {
      x: shape.x,
      y: shape.y,
      width: shape.width,
      height: shape.height,
      transform: shape.transform,
      ...attrs,
    });
  }
  return serializeSvgTag('path', {
    d: shape.d,
    'fill-rule': shape.fillRule,
    transform: shape.transform,
    ...attrs,
  });
}

function buildShadowFilterSpec(cfg, filterAttrs) {
  const stdDev = Number((cfg.shadowBlur * 0.5).toFixed(2));
  return {
    filterAttrs: {
      ...filterAttrs,
      'color-interpolation-filters': 'sRGB',
    },
    primitives: [
      { tag: 'feOffset', attrs: { in: 'SourceAlpha', dx: 0, dy: cfg.shadowOffsetY, result: 'sh_off' } },
      { tag: 'feGaussianBlur', attrs: { in: 'sh_off', stdDeviation: stdDev, result: 'sh_blur' } },
      { tag: 'feFlood', attrs: { 'flood-color': '#020617', 'flood-opacity': Number(cfg.shadowOpacity.toFixed(3)), result: 'sh_col' } },
      { tag: 'feComposite', attrs: { in: 'sh_col', in2: 'sh_blur', operator: 'in', result: 'sh_drop' } },
      { tag: 'feComposite', attrs: { in: 'sh_drop', in2: 'SourceAlpha', operator: 'out', result: 'sh_outer' } },
    ],
  };
}

function prepareLiquidGlassDescriptors(obj, doc, idBase, options = {}) {
  const cfg = normalizeLiquidGlassConfig(obj.liquidGlass);
  const lowComplexity = Boolean(options.lowComplexity);
  const lgBackdrop = options.lgBackdrop || {};
  const rootOffsetX = lgBackdrop.rootOffsetX || 0;
  const rootOffsetY = lgBackdrop.rootOffsetY || 0;

  const localBox = computeObjectLocalTightBox(obj, doc);
  const padMargin = Math.max(40, Math.ceil(cfg.blur * 2 + cfg.refraction * 1.5 + cfg.shadowBlur * 2 + Math.abs(cfg.shadowOffsetY) + 32));
  const paddedFilterBox = {
    minX: localBox.minX - padMargin,
    minY: localBox.minY - padMargin,
    width: localBox.width + padMargin * 2,
    height: localBox.height + padMargin * 2,
  };

  const filterSpec = buildLiquidGlassFilterSpec(cfg, localBox, lowComplexity);
  const shadowSpec = (!lowComplexity && cfg.shadowOpacity > 0.01)
    ? buildShadowFilterSpec(cfg, {
        filterUnits: 'userSpaceOnUse',
        x: paddedFilterBox.minX,
        y: paddedFilterBox.minY,
        width: paddedFilterBox.width,
        height: paddedFilterBox.height,
      })
    : null;

  const specEnds = computeSpecularGradientEndpoints(cfg.specularAngle);
  const rimEnds = computeSpecularGradientEndpoints(cfg.specularAngle);

  const worldMat = lgBackdrop.objectWorldMatrix || computeCumulativeWorldMatrix(obj, doc, rootOffsetX, rootOffsetY);
  const invWorldMat = invertAffineMatrix(worldMat);

  const artboards = Array.isArray(lgBackdrop.artboards) && lgBackdrop.artboards.length > 0
    ? lgBackdrop.artboards
    : (doc?.artboards || []).map((a) => ({
        x: (a.x || 0) - rootOffsetX,
        y: (a.y || 0) - rootOffsetY,
        width: a.width || 800,
        height: a.height || 600,
        background: a.background || '#FFFFFF',
      }));

  const priorEntries = Array.isArray(lgBackdrop.priorEntries) ? lgBackdrop.priorEntries : [];
  const geom = getGeometryDescriptor(obj, doc);

  return {
    cfg,
    lowComplexity,
    localBox,
    filterSpec,
    shadowSpec,
    specEnds,
    rimEnds,
    invWorldTransform: formatSvgMatrix(invWorldMat, 5),
    artboards,
    canvasBgColor: lgBackdrop.canvasBgColor || artboards[0]?.background || '#0C0E14',
    priorEntries,
    geom,
    ids: {
      clipId: `lgclip_${idBase}`,
      fltId: `lgflt_${idBase}`,
      shFltId: `lgsh_${idBase}`,
      specGradId: `lgspec_${idBase}`,
      rimGradId: `lgrim_${idBase}`,
    },
  };
}

/**
 * Renders an editable Liquid Glass object into live SVG DOM nodes (appended to host <g>).
 */
export function appendLiquidGlassDomNodes(hostG, obj, doc, context = {}) {
  if (!hasActiveLiquidGlass(obj)) return false;
  const {
    lowComplexity = false,
    lgBackdrop = {},
    fillAttr = 'none',
    fillOpacityVal = 1,
    resolvedStrokeColor = '#E2E8F0',
    dashArray,
    startMarkerId,
    endMarkerId,
    renderKeepOriginalContent,
    renderTextShadowedStroke,
  } = context;

  const d = prepareLiquidGlassDescriptors(obj, doc, obj.id, { lowComplexity, lgBackdrop });
  const { cfg, ids, geom, localBox, filterSpec, shadowSpec, specEnds, rimEnds } = d;

  // 1. Defs for Liquid Glass (ClipPath, Optical Filter, Outer Shadow Filter, Specular & Rim Gradients)
  const defs = svgEl('defs');

  // ClipPath
  const clipEl = svgEl('clipPath', { id: ids.clipId });
  if (geom.mode === 'text') {
    geom.textSpecs.forEach((ts) => {
      clipEl.appendChild(svgEl('text', ts.attrs, ts.textContent));
    });
  } else {
    geom.shapes.forEach((sh) => clipEl.appendChild(renderShapeDom(sh)));
  }
  defs.appendChild(clipEl);

  // Backdrop Filter
  const fltEl = svgEl('filter', { id: ids.fltId, ...filterSpec.filterAttrs });
  filterSpec.primitives.forEach((p) => fltEl.appendChild(domSpecNode(p)));
  defs.appendChild(fltEl);

  // Outer-Only Shadow Filter
  if (shadowSpec) {
    const shEl = svgEl('filter', { id: ids.shFltId, ...shadowSpec.filterAttrs });
    shadowSpec.primitives.forEach((p) => shEl.appendChild(domSpecNode(p)));
    defs.appendChild(shEl);
  }

  // Directional Specular Gloss Gradient
  const si = cfg.specularIntensity;
  const specGrad = svgEl('linearGradient', { id: ids.specGradId, ...specEnds }, [
    svgEl('stop', { offset: '0%', 'stop-color': '#FFFFFF', 'stop-opacity': Number((0.56 * si).toFixed(3)) }),
    svgEl('stop', { offset: '26%', 'stop-color': '#FFFFFF', 'stop-opacity': Number((0.14 * si).toFixed(3)) }),
    svgEl('stop', { offset: '55%', 'stop-color': '#FFFFFF', 'stop-opacity': 0 }),
    svgEl('stop', { offset: '82%', 'stop-color': '#FFFFFF', 'stop-opacity': Number((0.04 * si).toFixed(3)) }),
    svgEl('stop', { offset: '100%', 'stop-color': '#FFFFFF', 'stop-opacity': Number((0.28 * si).toFixed(3)) }),
  ]);
  defs.appendChild(specGrad);

  // Caustic Inner Rim Gradient
  const rimGrad = svgEl('linearGradient', { id: ids.rimGradId, ...rimEnds }, [
    svgEl('stop', { offset: '0%', 'stop-color': '#FFFFFF', 'stop-opacity': 0.95 }),
    svgEl('stop', { offset: '36%', 'stop-color': '#FFFFFF', 'stop-opacity': 0.25 }),
    svgEl('stop', { offset: '68%', 'stop-color': '#FFFFFF', 'stop-opacity': 0.12 }),
    svgEl('stop', { offset: '100%', 'stop-color': '#FFFFFF', 'stop-opacity': 0.65 }),
  ]);
  defs.appendChild(rimGrad);

  hostG.appendChild(defs);

  // 2. Outer-only Elevation Drop Shadow (underneath glass)
  if (shadowSpec) {
    const shGroup = svgEl('g', { filter: `url(#${ids.shFltId})`, style: { pointerEvents: 'none' } });
    if (geom.mode === 'text') {
      geom.textSpecs.forEach((ts) => {
        shGroup.appendChild(svgEl('text', { ...ts.attrs, fill: '#000000', stroke: 'none' }, ts.textContent));
      });
    } else {
      geom.shapes.forEach((sh) => {
        shGroup.appendChild(renderShapeDom(sh, {
          fill: '#000000',
          stroke: '#000000',
          'stroke-width': Math.max(1, cfg.edgeThickness),
        }));
      });
    }
    hostG.appendChild(shGroup);
  }

  // 3. Clipped Optical Glass Stack
  const clippedG = svgEl('g', { 'clip-path': `url(#${ids.clipId})` });

  // 3a. Optical Backdrop (Canvas base rect + World Space artboards & prior objects)
  const backdropWorldG = svgEl('g', {
    'data-lg-world': obj.id,
    transform: d.invWorldTransform,
  });
  d.artboards.forEach((art) => {
    backdropWorldG.appendChild(svgEl('rect', {
      x: art.x,
      y: art.y,
      width: art.width,
      height: art.height,
      fill: art.background || '#FFFFFF',
    }));
  });
  d.priorEntries.forEach((entry) => {
    if (!entry?.nodeId) return;
    const useEl = svgEl('use', {
      href: `#${entry.nodeId}`,
      transform: entry.extraTransform || undefined,
    });
    const needsLayerWrap = (entry.layerOpacity !== undefined && entry.layerOpacity < 0.9999)
      || (entry.layerBlendMode && entry.layerBlendMode !== 'normal');
    if (needsLayerWrap) {
      backdropWorldG.appendChild(svgEl('g', {
        opacity: entry.layerOpacity ?? 1,
        style: entry.layerBlendMode && entry.layerBlendMode !== 'normal' ? { mixBlendMode: entry.layerBlendMode } : undefined,
      }, [useEl]));
    } else {
      backdropWorldG.appendChild(useEl);
    }
  });

  const filterHostG = svgEl('g', { filter: `url(#${ids.fltId})` }, [
    // Always-opaque fallback background in local filter space prevents edge alpha darkening when dragged anywhere
    svgEl('rect', {
      x: filterSpec.worldPadBounds.x,
      y: filterSpec.worldPadBounds.y,
      width: filterSpec.worldPadBounds.width,
      height: filterSpec.worldPadBounds.height,
      fill: d.canvasBgColor,
    }),
    backdropWorldG,
  ]);
  clippedG.appendChild(filterHostG);

  // 3b. Optional Original Object Fill Underneath Surface Sheen
  if (cfg.keepObjectFill) {
    if (typeof renderKeepOriginalContent === 'function') {
      const origNodes = renderKeepOriginalContent();
      if (Array.isArray(origNodes)) origNodes.forEach((n) => n && clippedG.appendChild(n));
      else if (origNodes) clippedG.appendChild(origNodes);
    } else if ((obj.kind === 'shape' || obj.kind === 'path') && fillAttr !== 'none') {
      geom.shapes.forEach((sh) => {
        clippedG.appendChild(renderShapeDom(sh, {
          fill: fillAttr,
          'fill-opacity': fillOpacityVal,
          stroke: 'none',
        }));
      });
    }
  }

  // 3c. Translucent Glass Body Tint + Directional Specular Highlight
  const fullCoverRect = {
    x: localBox.minX - 60,
    y: localBox.minY - 60,
    width: localBox.width + 120,
    height: localBox.height + 120,
  };

  if (cfg.tintOpacity > 0.005) {
    if (geom.mode === 'vector') {
      geom.shapes.forEach((sh) => {
        clippedG.appendChild(renderShapeDom(sh, {
          fill: cfg.tintColor,
          'fill-opacity': cfg.tintOpacity,
          stroke: 'none',
        }));
      });
    } else {
      clippedG.appendChild(svgEl('rect', {
        ...fullCoverRect,
        fill: cfg.tintColor,
        'fill-opacity': cfg.tintOpacity,
      }));
    }
  }

  if (cfg.specularIntensity > 0.01) {
    if (geom.mode === 'vector') {
      geom.shapes.forEach((sh) => {
        clippedG.appendChild(renderShapeDom(sh, {
          fill: `url(#${ids.specGradId})`,
          stroke: 'none',
        }));
      });
    } else {
      clippedG.appendChild(svgEl('rect', {
        ...fullCoverRect,
        fill: `url(#${ids.specGradId})`,
      }));
    }
  }

  // 3d. Chromatic Edge Dispersion (Prismatic RGB Rims inside clip)
  if (!lowComplexity && cfg.dispersion > 0.02 && geom.mode !== 'text') {
    const dispOpacityA = Number((0.46 * cfg.dispersion).toFixed(3));
    const dispOpacityB = Number((0.38 * cfg.dispersion).toFixed(3));
    const dispW = Math.max(1.8, cfg.edgeThickness + 1.4);
    geom.shapes.forEach((sh) => {
      clippedG.appendChild(renderShapeDom(sh, {
        fill: 'none',
        stroke: '#38BDF8',
        'stroke-width': dispW,
        'stroke-opacity': dispOpacityA,
        transform: sh.transform ? `translate(-1.35, -1.1) ${sh.transform}` : 'translate(-1.35, -1.1)',
      }));
      clippedG.appendChild(renderShapeDom(sh, {
        fill: 'none',
        stroke: '#F472B6',
        'stroke-width': dispW,
        'stroke-opacity': dispOpacityB,
        transform: sh.transform ? `translate(1.35, 1.1) ${sh.transform}` : 'translate(1.35, 1.1)',
      }));
    });
  }

  // 3e. Inner Caustic Specular Rim Glow (clipped inside perimeter -> crisp glass bevel)
  if (cfg.innerGlow > 0.01 && geom.mode !== 'text') {
    const rimW = Math.max(2, cfg.edgeThickness * 2 + 2.2);
    const rimOp = Number((0.76 * cfg.innerGlow).toFixed(3));
    geom.shapes.forEach((sh) => {
      clippedG.appendChild(renderShapeDom(sh, {
        fill: 'none',
        stroke: `url(#${ids.rimGradId})`,
        'stroke-width': rimW,
        'stroke-opacity': rimOp,
        transform: sh.transform ? `translate(0.7, 0.9) ${sh.transform}` : 'translate(0.7, 0.9)',
      }));
    });
  }

  hostG.appendChild(clippedG);

  // 4. Outer Crisp Glass Edge Border
  if (cfg.edgeThickness > 0 && cfg.edgeOpacity > 0.005) {
    if (geom.mode === 'text') {
      geom.textSpecs.forEach((ts) => {
        hostG.appendChild(svgEl('text', {
          ...ts.attrs,
          fill: 'none',
          stroke: cfg.edgeColor,
          'stroke-width': cfg.edgeThickness,
          'stroke-opacity': cfg.edgeOpacity,
          'stroke-linejoin': 'round',
        }, ts.textContent));
      });
    } else {
      geom.shapes.forEach((sh) => {
        hostG.appendChild(renderShapeDom(sh, {
          fill: 'none',
          stroke: cfg.edgeColor,
          'stroke-width': cfg.edgeThickness,
          'stroke-opacity': cfg.edgeOpacity,
          'stroke-linejoin': 'round',
          'stroke-linecap': 'round',
        }));
      });
    }
  }

  // 5. Preserve User Custom Stroke & Markers on Top (if > 0)
  if ((obj.stroke?.width || 0) > 0 && (obj.kind === 'shape' || obj.kind === 'path')) {
    const dPath = geom.shapes[0]?.d || '';
    const hasTrim = hasActiveStrokeTrim(obj.stroke);
    const strokePathD = hasTrim ? getTrimmedObjectSvgPath(obj) : dPath;
    if (strokePathD) {
      hostG.appendChild(svgEl('path', {
        d: strokePathD,
        fill: 'none',
        stroke: resolvedStrokeColor,
        'stroke-width': obj.stroke.width,
        'stroke-opacity': obj.stroke.opacity,
        'stroke-dasharray': dashArray,
        'stroke-dashoffset': obj.stroke?.dashOffset ? obj.stroke.dashOffset : undefined,
        'stroke-linecap': obj.stroke?.lineCap || 'round',
        'stroke-linejoin': obj.stroke?.lineJoin || 'round',
        'stroke-miterlimit': obj.stroke?.miterLimit && obj.stroke.miterLimit !== 4 ? obj.stroke.miterLimit : undefined,
        'vector-effect': obj.stroke?.scaleMode === 'non-scaling' ? 'non-scaling-stroke' : undefined,
        'marker-start': startMarkerId ? `url(#${startMarkerId})` : undefined,
        'marker-end': endMarkerId ? `url(#${endMarkerId})` : undefined,
      }));
    }
  } else if ((obj.stroke?.width || 0) > 0 && obj.kind === 'image') {
    const sh = geom.shapes[0];
    if (sh) {
      hostG.appendChild(renderShapeDom(sh, {
        fill: 'none',
        stroke: resolvedStrokeColor,
        'stroke-width': obj.stroke.width,
        'stroke-opacity': obj.stroke.opacity,
        'stroke-dasharray': dashArray,
        'stroke-dashoffset': obj.stroke?.dashOffset ? obj.stroke.dashOffset : undefined,
        'stroke-linecap': obj.stroke?.lineCap || 'round',
        'stroke-linejoin': obj.stroke?.lineJoin || 'round',
      }));
    }
  } else if (typeof renderTextShadowedStroke === 'function' && obj.kind === 'text') {
    renderTextShadowedStroke(hostG);
  }

  // 6. Hit Area Layer (ensures pointer selection works cleanly over clear glass interiors)
  if (geom.mode === 'text') {
    hostG.appendChild(svgEl('rect', {
      x: localBox.minX,
      y: localBox.minY,
      width: localBox.width,
      height: localBox.height,
      fill: 'transparent',
    }));
  } else if (geom.mode === 'vector') {
    geom.shapes.forEach((sh) => {
      hostG.appendChild(renderShapeDom(sh, { fill: 'transparent', stroke: 'none' }));
    });
  } else {
    hostG.appendChild(svgEl('rect', {
      x: localBox.minX,
      y: localBox.minY,
      width: localBox.width,
      height: localBox.height,
      fill: 'transparent',
    }));
  }

  return true;
}

/**
 * Serializes an editable Liquid Glass object for SVG / PNG Export (svgExporter.js + pngExporter.js).
 */
export function buildLiquidGlassExportSvg(obj, objOutId, doc, allocId, defs, context = {}) {
  if (!hasActiveLiquidGlass(obj)) return null;
  const {
    precision = 2,
    lgBackdrop = {},
    fillAttr = 'none',
    fillOpacityVal = 1,
    strokeColor = '#000000',
    strokeParts = '',
    hasStroke = false,
    commonAttrs = '',
    accMarkup = '',
    keepOriginalContentMarkup = '',
  } = context;

  const uniqueBase = allocId(`lg_${objOutId}`, 'lg');
  const d = prepareLiquidGlassDescriptors(obj, doc, uniqueBase, { lowComplexity: false, lgBackdrop });
  const { cfg, ids, geom, localBox, filterSpec, shadowSpec, specEnds, rimEnds } = d;
  void precision;

  // 1. Register <defs>
  const clipChildren = geom.mode === 'text'
    ? geom.textSpecs.map((ts) => serializeSvgTag('text', ts.attrs, [escapeXml(ts.textContent)]))
    : geom.shapes.map((sh) => renderShapeMarkup(sh));
  defs.push(serializeSvgTag('clipPath', { id: ids.clipId }, clipChildren));

  defs.push(serializeSvgTag(
    'filter',
    { id: ids.fltId, ...filterSpec.filterAttrs },
    filterSpec.primitives.map(serializeSpecNode)
  ));

  if (shadowSpec) {
    defs.push(serializeSvgTag(
      'filter',
      { id: ids.shFltId, ...shadowSpec.filterAttrs },
      shadowSpec.primitives.map(serializeSpecNode)
    ));
  }

  const si = cfg.specularIntensity;
  defs.push(serializeSvgTag('linearGradient', { id: ids.specGradId, ...specEnds }, [
    serializeSvgTag('stop', { offset: '0%', 'stop-color': '#FFFFFF', 'stop-opacity': Number((0.56 * si).toFixed(3)) }),
    serializeSvgTag('stop', { offset: '26%', 'stop-color': '#FFFFFF', 'stop-opacity': Number((0.14 * si).toFixed(3)) }),
    serializeSvgTag('stop', { offset: '55%', 'stop-color': '#FFFFFF', 'stop-opacity': 0 }),
    serializeSvgTag('stop', { offset: '82%', 'stop-color': '#FFFFFF', 'stop-opacity': Number((0.04 * si).toFixed(3)) }),
    serializeSvgTag('stop', { offset: '100%', 'stop-color': '#FFFFFF', 'stop-opacity': Number((0.28 * si).toFixed(3)) }),
  ]));

  defs.push(serializeSvgTag('linearGradient', { id: ids.rimGradId, ...rimEnds }, [
    serializeSvgTag('stop', { offset: '0%', 'stop-color': '#FFFFFF', 'stop-opacity': 0.95 }),
    serializeSvgTag('stop', { offset: '36%', 'stop-color': '#FFFFFF', 'stop-opacity': 0.25 }),
    serializeSvgTag('stop', { offset: '68%', 'stop-color': '#FFFFFF', 'stop-opacity': 0.12 }),
    serializeSvgTag('stop', { offset: '100%', 'stop-color': '#FFFFFF', 'stop-opacity': 0.65 }),
  ]));

  const parts = [];
  if (accMarkup) parts.push(accMarkup);

  // 2. Outer Shadow
  if (shadowSpec) {
    const shShapes = geom.mode === 'text'
      ? geom.textSpecs.map((ts) => serializeSvgTag('text', { ...ts.attrs, fill: '#000000', stroke: 'none' }, [escapeXml(ts.textContent)]))
      : geom.shapes.map((sh) => renderShapeMarkup(sh, {
          fill: '#000000',
          stroke: '#000000',
          'stroke-width': Math.max(1, cfg.edgeThickness),
        }));
    parts.push(`<g filter="url(#${ids.shFltId})">${shShapes.join('')}</g>`);
  }

  // 3. Clipped Optical Glass Group
  const clippedInner = [];
  const artRects = d.artboards.map((art) =>
    serializeSvgTag('rect', {
      x: art.x,
      y: art.y,
      width: art.width,
      height: art.height,
      fill: art.background || '#FFFFFF',
    })
  );
  const useRefs = d.priorEntries
    .filter((entry) => entry?.nodeId)
    .map((entry) => {
      const useTag = serializeSvgTag('use', {
        href: `#${entry.nodeId}`,
        transform: entry.extraTransform || undefined,
      });
      if ((entry.layerOpacity !== undefined && entry.layerOpacity < 0.9999) || (entry.layerBlendMode && entry.layerBlendMode !== 'normal')) {
        const styleAttr = entry.layerBlendMode && entry.layerBlendMode !== 'normal' ? `mix-blend-mode:${entry.layerBlendMode}` : undefined;
        return serializeSvgTag('g', { opacity: entry.layerOpacity ?? 1, style: styleAttr }, [useTag]);
      }
      return useTag;
    });

  const basePadRect = serializeSvgTag('rect', {
    x: filterSpec.worldPadBounds.x,
    y: filterSpec.worldPadBounds.y,
    width: filterSpec.worldPadBounds.width,
    height: filterSpec.worldPadBounds.height,
    fill: d.canvasBgColor,
  });

  clippedInner.push(
    `<g filter="url(#${ids.fltId})">${basePadRect}<g transform="${escapeXml(d.invWorldTransform)}">${artRects.join('')}${useRefs.join('')}</g></g>`
  );

  if (cfg.keepObjectFill) {
    if (keepOriginalContentMarkup) {
      clippedInner.push(keepOriginalContentMarkup);
    } else if ((obj.kind === 'shape' || obj.kind === 'path') && fillAttr !== 'none') {
      geom.shapes.forEach((sh) => {
        clippedInner.push(renderShapeMarkup(sh, {
          fill: fillAttr,
          'fill-opacity': fillOpacityVal,
          stroke: 'none',
        }));
      });
    }
  }

  const fullCoverRect = {
    x: localBox.minX - 60,
    y: localBox.minY - 60,
    width: localBox.width + 120,
    height: localBox.height + 120,
  };

  if (cfg.tintOpacity > 0.005) {
    if (geom.mode === 'vector') {
      geom.shapes.forEach((sh) => {
        clippedInner.push(renderShapeMarkup(sh, {
          fill: cfg.tintColor,
          'fill-opacity': cfg.tintOpacity,
          stroke: 'none',
        }));
      });
    } else {
      clippedInner.push(serializeSvgTag('rect', {
        ...fullCoverRect,
        fill: cfg.tintColor,
        'fill-opacity': cfg.tintOpacity,
      }));
    }
  }

  if (cfg.specularIntensity > 0.01) {
    if (geom.mode === 'vector') {
      geom.shapes.forEach((sh) => {
        clippedInner.push(renderShapeMarkup(sh, {
          fill: `url(#${ids.specGradId})`,
          stroke: 'none',
        }));
      });
    } else {
      clippedInner.push(serializeSvgTag('rect', {
        ...fullCoverRect,
        fill: `url(#${ids.specGradId})`,
      }));
    }
  }

  if (cfg.dispersion > 0.02 && geom.mode !== 'text') {
    const dispOpacityA = Number((0.46 * cfg.dispersion).toFixed(3));
    const dispOpacityB = Number((0.38 * cfg.dispersion).toFixed(3));
    const dispW = Math.max(1.8, cfg.edgeThickness + 1.4);
    geom.shapes.forEach((sh) => {
      clippedInner.push(renderShapeMarkup(sh, {
        fill: 'none',
        stroke: '#38BDF8',
        'stroke-width': dispW,
        'stroke-opacity': dispOpacityA,
        transform: sh.transform ? `translate(-1.35, -1.1) ${sh.transform}` : 'translate(-1.35, -1.1)',
      }));
      clippedInner.push(renderShapeMarkup(sh, {
        fill: 'none',
        stroke: '#F472B6',
        'stroke-width': dispW,
        'stroke-opacity': dispOpacityB,
        transform: sh.transform ? `translate(1.35, 1.1) ${sh.transform}` : 'translate(1.35, 1.1)',
      }));
    });
  }

  if (cfg.innerGlow > 0.01 && geom.mode !== 'text') {
    const rimW = Math.max(2, cfg.edgeThickness * 2 + 2.2);
    const rimOp = Number((0.76 * cfg.innerGlow).toFixed(3));
    geom.shapes.forEach((sh) => {
      clippedInner.push(renderShapeMarkup(sh, {
        fill: 'none',
        stroke: `url(#${ids.rimGradId})`,
        'stroke-width': rimW,
        'stroke-opacity': rimOp,
        transform: sh.transform ? `translate(0.7, 0.9) ${sh.transform}` : 'translate(0.7, 0.9)',
      }));
    });
  }

  parts.push(`<g clip-path="url(#${ids.clipId})">${clippedInner.join('')}</g>`);

  // 4. Outer Crisp Edge
  if (cfg.edgeThickness > 0 && cfg.edgeOpacity > 0.005) {
    if (geom.mode === 'text') {
      geom.textSpecs.forEach((ts) => {
        parts.push(serializeSvgTag('text', {
          ...ts.attrs,
          fill: 'none',
          stroke: cfg.edgeColor,
          'stroke-width': cfg.edgeThickness,
          'stroke-opacity': cfg.edgeOpacity,
          'stroke-linejoin': 'round',
        }, [escapeXml(ts.textContent)]));
      });
    } else {
      geom.shapes.forEach((sh) => {
        parts.push(renderShapeMarkup(sh, {
          fill: 'none',
          stroke: cfg.edgeColor,
          'stroke-width': cfg.edgeThickness,
          'stroke-opacity': cfg.edgeOpacity,
          'stroke-linejoin': 'round',
          'stroke-linecap': 'round',
        }));
      });
    }
  }

  // 5. User Stroke on top
  if (hasStroke && (obj.kind === 'shape' || obj.kind === 'path')) {
    const dPath = geom.shapes[0]?.d || '';
    const hasTrim = hasActiveStrokeTrim(obj.stroke);
    const strokePathD = hasTrim ? getTrimmedObjectSvgPath(obj) : dPath;
    if (strokePathD) {
      parts.push(`<path d="${strokePathD}" fill="none" ${strokeParts}/>`);
    }
  } else if (hasStroke && obj.kind === 'image') {
    const sh = geom.shapes[0];
    if (sh) {
      parts.push(`<rect x="${sh.x}" y="${sh.y}" width="${sh.width}" height="${sh.height}" fill="none" stroke="${escapeXml(strokeColor)}" stroke-width="${obj.stroke.width}" stroke-opacity="${obj.stroke.opacity ?? 1}"/>`);
    }
  }

  return `<g id="${objOutId}" ${commonAttrs}>${parts.join('')}</g>`;
}
