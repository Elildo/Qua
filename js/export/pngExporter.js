import { exportArtboardToSvg } from './svgExporter.js';

export async function exportArtboardToPngBlob(doc, artboard, options = {}) {
  const scale = options.scale ?? 1;
  const svgString = exportArtboardToSvg(doc, artboard, {
    transparent: options.transparent,
    customBackground: options.customBackground,
  });

  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Falha ao rasterizar SVG para PNG.'));
      i.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(artboard.width * scale);
    canvas.height = Math.round(artboard.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Contexto Canvas 2D indisponível.');

    if (!options.transparent) {
      ctx.fillStyle = options.customBackground ?? artboard.background;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const pngBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png', 1));
    if (!pngBlob) throw new Error('Falha ao gerar arquivo PNG.');
    return pngBlob;
  } finally {
    URL.revokeObjectURL(url);
  }
}
