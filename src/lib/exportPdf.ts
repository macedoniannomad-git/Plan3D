/**
 * Builds the printable 6-page report PDF (plan, furniture plan and four
 * 3D views). Pages are composed as high-resolution pictures and wrapped in a
 * small hand-written PDF container, so no extra library is needed.
 */

export interface ReportShots {
  planOnly: string;
  planWithFurniture: string;
  orbit: string;
  top: string;
  front: string;
  corner: string;
}

export interface ReportOptions {
  projectName: string;
  address: string;
  north: number;
}

const PAGE_W = 1684;
const PAGE_H = 1190;

function loadPicture(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('A report picture could not be loaded.'));
    img.src = src;
  });
}

function drawCompass(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, rotationDeg: number) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#c9c6bd';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#273330';
  ctx.font = '700 17px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', 0, -r - 14);
  ctx.fillText('S', 0, r + 14);
  ctx.fillText('W', -r - 15, 0);
  ctx.fillText('E', r + 15, 0);

  ctx.rotate((rotationDeg * Math.PI) / 180);
  const len = r * 0.62;
  const half = r * 0.17;
  // Red half points up; gray half points down.
  ctx.beginPath();
  ctx.moveTo(0, -len);
  ctx.lineTo(half, 0);
  ctx.lineTo(-half, 0);
  ctx.closePath();
  ctx.fillStyle = '#c9442e';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, len);
  ctx.lineTo(half, 0);
  ctx.lineTo(-half, 0);
  ctx.closePath();
  ctx.fillStyle = '#8a8f8d';
  ctx.fill();
  ctx.restore();
}

function drawPage(
  title: string,
  subtitle: string,
  picture: HTMLImageElement,
  compassRotation: number,
): string {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_W;
  canvas.height = PAGE_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('The browser could not prepare the report page.');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#1f2a28';
  ctx.font = '700 34px Arial, Helvetica, sans-serif';
  ctx.fillText(title, 48, 64);
  let frameY = 86;
  if (subtitle) {
    ctx.fillStyle = '#6b7774';
    ctx.font = '500 18px Arial, Helvetica, sans-serif';
    ctx.fillText(subtitle, 48, 94);
    frameY = 110;
  }

  const frame = { x: 48, y: frameY, w: PAGE_W - 96, h: PAGE_H - frameY - 82 };
  ctx.strokeStyle = '#cfd4d0';
  ctx.lineWidth = 2;
  ctx.strokeRect(frame.x, frame.y, frame.w, frame.h);

  const pad = 12;
  const scale = Math.min((frame.w - pad * 2) / picture.width, (frame.h - pad * 2) / picture.height);
  const dw = picture.width * scale;
  const dh = picture.height * scale;
  const dx = frame.x + (frame.w - dw) / 2;
  const dy = frame.y + (frame.h - dh) / 2;
  ctx.drawImage(picture, dx, dy, dw, dh);

  drawCompass(ctx, frame.x + frame.w - 86, frame.y + 92, 32, compassRotation);

  ctx.fillStyle = '#8b938f';
  ctx.font = '500 17px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('Created with Plan3D', PAGE_W - 48, PAGE_H - 32);

  return canvas.toDataURL('image/jpeg', 0.93);
}

/** Copy the live 2D plan SVG into a raster image for the report. */
export async function capturePlanSvg(svg: SVGSVGElement, includeFurniture: boolean): Promise<string> {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const w = Number(svg.getAttribute('width')) || svg.clientWidth || 800;
  const h = Number(svg.getAttribute('height')) || svg.clientHeight || 600;
  clone.setAttribute('width', String(w));
  clone.setAttribute('height', String(h));
  clone.setAttribute('viewBox', `0 0 ${w} ${h}`);

  if (!includeFurniture) {
    clone.querySelectorAll('[data-layer="furniture"]').forEach((node) => node.remove());
  }

  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = 'text { font-family: "Manrope", "Helvetica Neue", Arial, sans-serif; }';
  clone.insertBefore(style, clone.firstChild);

  const xml = new XMLSerializer()
    .serializeToString(clone)
    .replace(/var\(--accent\)/g, '#D45F31');

  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('The browser could not prepare the plan picture.');
  ctx.fillStyle = '#FCFAF6';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = await loadPicture(url);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  } finally {
    URL.revokeObjectURL(url);
  }
  return canvas.toDataURL('image/jpeg', 0.93);
}

/** Compose all six report pages and return them as JPEG data URLs. */
export async function composeReportPages(shots: ReportShots, options: ReportOptions): Promise<string[]> {
  const planOnly = await loadPicture(shots.planOnly);
  const planFurniture = await loadPicture(shots.planWithFurniture);
  const orbit = await loadPicture(shots.orbit);
  const top = await loadPicture(shots.top);
  const front = await loadPicture(shots.front);
  const corner = await loadPicture(shots.corner);

  const addressLine = options.address.trim();
  const subtitle = addressLine ? `${options.projectName} · ${addressLine}` : '';
  return [
    drawPage('Floor plan: walls, doors, windows and rooms', subtitle, planOnly, 0),
    drawPage('Floor plan with furniture', '', planFurniture, 0),
    drawPage('3D view: Orbit', '', orbit, 0),
    drawPage('3D view: Top', '', top, options.north),
    drawPage('3D view: Front', '', front, 0),
    drawPage('3D view: Corner', '', corner, 0),
  ];
}

function latin1(text: string): Uint8Array {
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i) & 0xff;
  return bytes;
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Wrap page JPEGs into one PDF file (A4 landscape pages). */
export function buildPdfFromJpegPages(pageDataUrls: string[]): Blob {
  const pageW = 841.89;
  const pageH = 595.28;
  const parts: Uint8Array[] = [];
  let length = 0;
  const write = (data: string | Uint8Array) => {
    const bytes = typeof data === 'string' ? latin1(data) : data;
    parts.push(bytes);
    length += bytes.length;
    return length;
  };

  write('%PDF-1.4\n');
  write(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  const totalObjects = 2 + pageDataUrls.length * 3;
  const offsets: number[] = new Array(totalObjects + 1).fill(0);
  const startObject = (n: number) => {
    offsets[n] = length;
    write(`${n} 0 obj\n`);
  };
  const endObject = () => write('\nendobj\n');

  // 1: catalogue, 2: page tree
  startObject(1);
  write('<< /Type /Catalog /Pages 2 0 R >>');
  endObject();
  const kids = pageDataUrls.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  startObject(2);
  write(`<< /Type /Pages /Kids [${kids}] /Count ${pageDataUrls.length} >>`);
  endObject();

  pageDataUrls.forEach((dataUrl, index) => {
    const pageNo = 3 + index * 3;
    const contentNo = pageNo + 1;
    const imageNo = pageNo + 2;
    const imageBytes = dataUrlToBytes(dataUrl);

    startObject(pageNo);
    write(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] ` +
        `/Resources << /XObject << /Im0 ${imageNo} 0 R >> /ProcSet [/PDF /ImageC] >> ` +
        `/Contents ${contentNo} 0 R >>`,
    );
    endObject();

    const content = `q ${pageW} 0 0 ${pageH} 0 0 cm /Im0 Do Q`;
    startObject(contentNo);
    write(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    endObject();

    startObject(imageNo);
    write(
      `<< /Type /XObject /Subtype /Image /Width ${PAGE_W} /Height ${PAGE_H} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imageBytes.length} >>\nstream\n`,
    );
    write(imageBytes);
    write('\nendstream');
    endObject();
  });

  const xrefStart = length;
  let xref = `xref\n0 ${totalObjects + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= totalObjects; i += 1) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  write(xref);

  const total = new Uint8Array(length);
  let cursor = 0;
  for (const part of parts) {
    total.set(part, cursor);
    cursor += part.length;
  }
  return new Blob([total], { type: 'application/pdf' });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
