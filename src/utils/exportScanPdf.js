import { jsPDF } from 'jspdf';

const SHEET_RGB = {
  food: [234, 233, 204],
  plant: [221, 228, 213],
  medicine: [218, 240, 237],
  book: [234, 229, 242],
  fashion: [241, 230, 231],
  landmark: [239, 232, 218],
  document: [225, 230, 238],
  code: [225, 230, 238],
  electronics: [225, 230, 238],
  product: [225, 230, 238],
  default: [231, 227, 221],
};

const TILE_RGB = [
  { bg: [238, 245, 255], border: [219, 234, 254], dot: [59, 130, 246] },
  { bg: [237, 249, 242], border: [209, 250, 229], dot: [16, 185, 129] },
  { bg: [254, 247, 234], border: [253, 230, 138], dot: [245, 158, 11] },
  { bg: [245, 241, 255], border: [233, 213, 255], dot: [139, 92, 246] },
  { bg: [255, 241, 243], border: [254, 205, 211], dot: [244, 63, 94] },
  { bg: [238, 252, 251], border: [204, 251, 241], dot: [20, 184, 166] },
];

function stripMarkdown(text) {
  if (!text) return '';
  return String(text)
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,3}\s+/gm, '')
    .trim();
}

async function rasterizeImageToJpeg(src) {
  if (!src) return null;
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      if (!src.startsWith('data:') && !src.startsWith('blob:')) {
        el.crossOrigin = 'anonymous';
      }
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image load failed'));
      el.src = src;
    });

    const maxW = 900;
    const scale = Math.min(1, maxW / Math.max(img.naturalWidth || 400, img.naturalHeight || 400));
    const w = Math.max(1, Math.round((img.naturalWidth || 400) * scale));
    const h = Math.max(1, Math.round((img.naturalHeight || 400) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    return {
      dataUrl: canvas.toDataURL('image/jpeg', 0.9),
      width: w,
      height: h,
    };
  } catch {
    return null;
  }
}

function hasNonLatin1(text) {
  return Array.from(text || '').some((ch) => (ch.codePointAt(0) || 0) > 255);
}

function renderUnicodeBlockToImage(title, bodyText, fillRgb, widthPt) {
  const scale = 2;
  const pxW = Math.round(widthPt * scale);
  const padX = 16 * scale;
  const fontSize = 11 * scale;
  const lineH = 16 * scale;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.font = `${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", "Nirmala UI", Roboto, sans-serif`;
  const maxTextW = pxW - padX * 2;
  const lines = [];
  for (const para of String(bodyText || '').split(/\r?\n/)) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const test = `${current} ${words[i]}`;
      if (ctx.measureText(test).width <= maxTextW) {
        current = test;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }

  const pxH = Math.round((38 + lines.length * 16) * scale);
  canvas.width = pxW;
  canvas.height = pxH;

  ctx.fillStyle = `rgb(${fillRgb[0]}, ${fillRgb[1]}, ${fillRgb[2]})`;
  ctx.beginPath();
  ctx.roundRect(0, 0, pxW, pxH, 14 * scale);
  ctx.fill();

  ctx.fillStyle = '#4b5563';
  ctx.font = `700 ${9.5 * scale}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  ctx.fillText(title, padX, 20 * scale);

  ctx.fillStyle = '#1f2937';
  ctx.font = `${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", "Nirmala UI", Roboto, sans-serif`;
  lines.forEach((line, idx) => {
    ctx.fillText(line, padX, (36 * scale) + idx * lineH);
  });

  return {
    dataUrl: canvas.toDataURL('image/png'),
    heightPt: pxH / scale,
  };
}

function safeFilename(title) {
  const slug = (title || 'luminous-scan')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return `Luminous-${slug || 'scan'}.pdf`;
}

export async function generateScanPdfFile(scan, { qrInfo = null, translatedText = null } = {}) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 36;
  const contentW = pageW - margin * 2;
  const cat = (scan.category || 'default').toLowerCase();
  const bgRgb = SHEET_RGB[cat] || SHEET_RGB.default;

  const paintPageBg = () => {
    doc.setFillColor(...bgRgb);
    doc.rect(0, 0, pageW, pageH, 'F');
  };

  paintPageBg();
  let y = 34;

  const ensureSpace = (needed) => {
    if (y + needed > pageH - 40) {
      doc.addPage();
      paintPageBg();
      y = 36;
    }
  };

  // Top Header Strip
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(75, 85, 99);
  doc.text('Luminous AI Visual Report', margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const dateText = new Date(scan.createdAt || Date.now()).toLocaleDateString();
  doc.text(dateText, pageW - margin, y, { align: 'right' });
  y += 20;

  // Embedded Sticker Image
  const raster = await rasterizeImageToJpeg(scan.imageUrl);
  if (raster) {
    const maxImgH = 165;
    const maxImgW = 220;
    const ratio = Math.min(maxImgW / raster.width, maxImgH / raster.height);
    const drawW = raster.width * ratio;
    const drawH = raster.height * ratio;
    const imgX = (pageW - drawW) / 2;

    doc.setFillColor(255, 255, 255);
    doc.roundedRect(imgX - 6, y - 6, drawW + 12, drawH + 12, 12, 12, 'F');
    doc.addImage(raster.dataUrl, 'JPEG', imgX, y, drawW, drawH);
    y += drawH + 20;
  }

  // Title Badge Card
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  const titleLines = doc.splitTextToSize(scan.title || 'Luminous Scan', contentW - 36);
  const titleH = titleLines.length * 22 + 20;
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(margin, y, contentW, titleH, 14, 14, 'F');
  doc.setTextColor(17, 24, 39);
  doc.text(titleLines, pageW / 2, y + 25, { align: 'center' });
  y += titleH + 14;

  // QR Decoded Link Card (if present)
  if (qrInfo?.rawValue) {
    const qrLines = doc.splitTextToSize(qrInfo.rawValue, contentW - 36);
    const qrH = qrLines.length * 15 + 42;
    ensureSpace(qrH + 12);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(margin, y, contentW, qrH, 14, 14, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(2, 132, 199);
    doc.text('DECODED QR / CODE', margin + 16, y + 20);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(17, 24, 39);
    doc.text(qrLines, margin + 16, y + 38);
    if (qrInfo.url) {
      doc.link(margin + 16, y + 26, contentW - 32, qrLines.length * 16, { url: qrInfo.url });
    }
    y += qrH + 12;
  }

  // Summary Card + Colored Attribute Tiles
  const summaryClean = stripMarkdown(scan.summary);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11.5);
  const sumLines = doc.splitTextToSize(summaryClean, contentW - 32);
  const tiles = (Array.isArray(scan.details) ? scan.details : [])
    .filter((d) => d.kind !== 'ocr' && d.kind !== 'nutrition')
    .slice(0, 6);

  const tileCols = 2;
  const tileGap = 10;
  const tileW = (contentW - 32 - tileGap) / tileCols;
  const tileRows = Math.ceil(tiles.length / tileCols);
  const tilesBlockH = tileRows > 0 ? tileRows * 58 + (tileRows - 1) * tileGap + 14 : 0;
  const card1H = 38 + sumLines.length * 16 + tilesBlockH;

  ensureSpace(card1H + 12);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(margin, y, contentW, card1H, 16, 16, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(107, 114, 128);
  doc.text((scan.category || 'general').toUpperCase(), margin + 16, y + 20);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11.5);
  doc.setTextColor(31, 41, 55);
  doc.text(sumLines, margin + 16, y + 38);

  let tileY = y + 38 + sumLines.length * 16 + 8;
  for (let i = 0; i < tiles.length; i += 1) {
    const col = i % tileCols;
    const row = Math.floor(i / tileCols);
    const tx = margin + 16 + col * (tileW + tileGap);
    const ty = tileY + row * (58 + tileGap);
    const tone = TILE_RGB[i % TILE_RGB.length];

    doc.setFillColor(...tone.bg);
    doc.setDrawColor(...tone.border);
    doc.roundedRect(tx, ty, tileW, 58, 10, 10, 'FD');

    doc.setFillColor(...tone.dot);
    doc.circle(tx + 12, ty + 17, 2.5, 'F');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(82, 88, 102);
    doc.text(String(tiles[i].label || '').slice(0, 32), tx + 20, ty + 20);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(17, 24, 39);
    const valLines = doc.splitTextToSize(String(tiles[i].value || ''), tileW - 22).slice(0, 2);
    doc.text(valLines, tx + 12, ty + 36);
  }
  y += card1H + 12;

  // Nutrition Levels Card (when food)
  if (cat === 'food' && scan.nutritionProfile) {
    const np = scan.nutritionProfile;
    const levels = Array.isArray(np.levels) ? np.levels : [];
    const nutH = 56 + levels.length * 36;
    ensureSpace(nutH + 12);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(margin, y, contentW, nutH, 16, 16, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(17, 24, 39);
    doc.text(`Approx. ${np.caloriesValue || '~'} ${np.caloriesUnit || 'kcal/100 g'}`, margin + 16, y + 26);

    if (Array.isArray(np.ingredients) && np.ingredients.length) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(75, 85, 99);
      doc.text(`Ingredients: ${np.ingredients.join(', ')}`, margin + 16, y + 43);
    }

    let ly = y + 64;
    for (const macro of levels) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(17, 24, 39);
      doc.text(macro.name, margin + 16, ly);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(107, 114, 128);
      doc.text(`${macro.level}${macro.estimate ? ` (${macro.estimate})` : ''}`, pageW - margin - 16, ly, {
        align: 'right',
      });

      const segW = (contentW - 32 - 16) / 5;
      for (let s = 0; s < 5; s += 1) {
        if (s < (macro.segments || 0)) {
          doc.setFillColor(224, 130, 45);
        } else {
          doc.setFillColor(237, 237, 235);
        }
        doc.roundedRect(margin + 16 + s * (segW + 4), ly + 6, segW, 5, 2, 2, 'F');
      }
      ly += 34;
    }
    y += nutH + 12;
  }

  // Translated Text / Practical Tips / Safety Precautions
  const extraBlocks = [];
  if (translatedText?.translated) {
    extraBlocks.push({
      title: `TRANSLATION (${translatedText.targetLanguage || 'Translated'})`,
      lines: [translatedText.translated],
      fill: [243, 240, 255],
    });
  }
  if (Array.isArray(scan.practicalTips) && scan.practicalTips.length) {
    extraBlocks.push({
      title: 'PRACTICAL TIPS',
      lines: scan.practicalTips.map((t) => `• ${t}`),
      fill: [244, 250, 245],
    });
  }
  if (Array.isArray(scan.safetyPrecautions) && scan.safetyPrecautions.length) {
    extraBlocks.push({
      title: 'SAFETY PRECAUTIONS',
      lines: scan.safetyPrecautions.map((s) => `${s.title}: ${s.description}`),
      fill: [255, 248, 235],
    });
  }

  for (const block of extraBlocks) {
    const joined = block.lines.map(stripMarkdown).join('\n');
    if (hasNonLatin1(joined)) {
      const unicodeImg = renderUnicodeBlockToImage(block.title, joined, block.fill, contentW);
      if (unicodeImg) {
        ensureSpace(unicodeImg.heightPt + 12);
        doc.addImage(unicodeImg.dataUrl, 'PNG', margin, y, contentW, unicodeImg.heightPt);
        y += unicodeImg.heightPt + 12;
        continue;
      }
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    const wrapped = block.lines.flatMap((line) => doc.splitTextToSize(stripMarkdown(line), contentW - 32));
    const bh = 38 + wrapped.length * 15;
    ensureSpace(bh + 12);

    doc.setFillColor(...block.fill);
    doc.roundedRect(margin, y, contentW, bh, 14, 14, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(75, 85, 99);
    doc.text(block.title, margin + 16, y + 20);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.setTextColor(31, 41, 55);
    doc.text(wrapped, margin + 16, y + 36);
    y += bh + 12;
  }

  const blob = doc.output('blob');
  const fileName = safeFilename(scan.title);
  const file = new File([blob], fileName, { type: 'application/pdf' });
  return { blob, file, fileName };
}
