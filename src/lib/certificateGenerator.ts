import { CertificateRecord } from '../types/academic';

const CERT_WIDTH = 2480; // A4 landscape ~212 DPI
const CERT_HEIGHT = 1754;
const PDF_PAGE_WIDTH_PT = 841.89;
const PDF_PAGE_HEIGHT_PT = 595.28;

function formatCompletionDate(raw?: string): string {
  if (!raw || !raw.trim()) return '—';
  const trimmed = raw.trim();
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    const months = [
      'janeiro',
      'fevereiro',
      'março',
      'abril',
      'maio',
      'junho',
      'julho',
      'agosto',
      'setembro',
      'outubro',
      'novembro',
      'dezembro',
    ];
    const mIdx = Number(isoMatch[2]) - 1;
    const monthName = months[mIdx] || isoMatch[2];
    return `${Number(isoMatch[3])} de ${monthName} de ${isoMatch[1]}`;
  }
  return trimmed;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawCornerOrnament(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dx: number,
  dy: number
) {
  ctx.save();
  ctx.strokeStyle = '#B89130';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x, y + dy * 72);
  ctx.lineTo(x, y);
  ctx.lineTo(x + dx * 72, y);
  ctx.stroke();

  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + dx * 18, y + dy * 54);
  ctx.lineTo(x + dx * 18, y + dy * 18);
  ctx.lineTo(x + dx * 54, y + dy * 18);
  ctx.stroke();

  ctx.fillStyle = '#B89130';
  ctx.beginPath();
  ctx.arc(x + dx * 18, y + dy * 18, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawInstitutionalSeal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number
) {
  ctx.save();
  // Outer scalloped / double gold ring
  ctx.strokeStyle = '#B89130';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#0B1F3A';
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#D1AE4E';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 22, 0, Math.PI * 2);
  ctx.stroke();

  // Open book minimal emblem
  ctx.strokeStyle = '#E5C975';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 16);
  ctx.quadraticCurveTo(cx - 22, cy - 28, cx - 44, cy - 16);
  ctx.lineTo(cx - 44, cy + 16);
  ctx.quadraticCurveTo(cx - 22, cy + 6, cx, cy + 18);
  ctx.quadraticCurveTo(cx + 22, cy + 6, cx + 44, cy + 16);
  ctx.lineTo(cx + 44, cy - 16);
  ctx.quadraticCurveTo(cx + 22, cy - 28, cx, cy - 16);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx, cy - 16);
  ctx.lineTo(cx, cy + 18);
  ctx.stroke();

  ctx.fillStyle = '#E5C975';
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('COMBAVE', cx, cy + 46);

  ctx.fillStyle = '#D1AE4E';
  ctx.font = '500 14px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('EMITIDO', cx, cy - 46);
  ctx.restore();
}

export async function renderCertificateToCanvas(
  cert: CertificateRecord,
  canvas?: HTMLCanvasElement
): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font loading timeout
    }
  }

  const target = canvas ?? document.createElement('canvas');
  target.width = CERT_WIDTH;
  target.height = CERT_HEIGHT;
  const ctx = target.getContext('2d');
  if (!ctx) throw new Error('Não foi possível inicializar o canvas para gerar o certificado.');

  const cx = CERT_WIDTH / 2;

  // Background paper
  ctx.fillStyle = '#FCFBF7';
  ctx.fillRect(0, 0, CERT_WIDTH, CERT_HEIGHT);

  // Subtle top/bottom navy geometric frame
  ctx.fillStyle = '#0B1F3A';
  ctx.fillRect(0, 0, CERT_WIDTH, 42);
  ctx.fillRect(0, CERT_HEIGHT - 42, CERT_WIDTH, 42);
  ctx.fillRect(0, 0, 42, CERT_HEIGHT);
  ctx.fillRect(CERT_WIDTH - 42, 0, 42, CERT_HEIGHT);

  // Gold accent strip along navy border
  ctx.strokeStyle = '#B89130';
  ctx.lineWidth = 6;
  ctx.strokeRect(64, 64, CERT_WIDTH - 128, CERT_HEIGHT - 128);

  // Inner subtle navy rule
  ctx.strokeStyle = '#CBD2DC';
  ctx.lineWidth = 2;
  ctx.strokeRect(86, 86, CERT_WIDTH - 172, CERT_HEIGHT - 172);

  // Corner ornaments
  drawCornerOrnament(ctx, 96, 96, 1, 1);
  drawCornerOrnament(ctx, CERT_WIDTH - 96, 96, -1, 1);
  drawCornerOrnament(ctx, 96, CERT_HEIGHT - 96, 1, -1);
  drawCornerOrnament(ctx, CERT_WIDTH - 96, CERT_HEIGHT - 96, -1, -1);

  // Subtle watermark crest in center background
  ctx.save();
  ctx.globalAlpha = 0.035;
  ctx.strokeStyle = '#0B1F3A';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, CERT_HEIGHT / 2 + 20, 420, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, CERT_HEIGHT / 2 + 20, 360, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Header emblem bar
  ctx.fillStyle = '#0B1F3A';
  ctx.beginPath();
  ctx.arc(cx, 200, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#B89130';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, 200, 36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#E5C975';
  ctx.font = '700 22px "Playfair Display", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ITC', cx, 202);

  // Institution name
  ctx.fillStyle = '#0B1F3A';
  ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('INSTITUTO TEOLÓGICO COMBAVE', cx, 290);

  ctx.fillStyle = '#7D5E13';
  ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('EDUCAÇÃO TEOLÓGICA, BÍBLICA E MINISTERIAL', cx, 332);

  // Divider with diamond
  ctx.strokeStyle = '#B89130';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx - 260, 378);
  ctx.lineTo(cx - 26, 378);
  ctx.moveTo(cx + 26, 378);
  ctx.lineTo(cx + 260, 378);
  ctx.stroke();
  ctx.fillStyle = '#B89130';
  ctx.save();
  ctx.translate(cx, 378);
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-8, -8, 16, 16);
  ctx.restore();

  // Main certificate title
  ctx.fillStyle = '#0B1F3A';
  ctx.font = '700 104px "Playfair Display", Georgia, serif';
  ctx.fillText('CERTIFICADO', cx, 492);

  ctx.fillStyle = '#7D5E13';
  ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('DE CONCLUSÃO DE CURSO', cx, 550);

  // Intro line
  ctx.fillStyle = '#516072';
  ctx.font = '400 34px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Certificamos para os devidos fins que', cx, 646);

  // Student name (auto-scale down if very long)
  let nameFontSize = 78;
  ctx.font = `700 ${nameFontSize}px "Playfair Display", Georgia, serif`;
  while (ctx.measureText(cert.studentName).width > CERT_WIDTH - 420 && nameFontSize > 42) {
    nameFontSize -= 4;
    ctx.font = `700 ${nameFontSize}px "Playfair Display", Georgia, serif`;
  }
  ctx.fillStyle = '#0B1F3A';
  ctx.fillText(cert.studentName, cx, 750);

  // Underline beneath student name
  const nameWidth = Math.min(CERT_WIDTH - 520, Math.max(760, ctx.measureText(cert.studentName).width + 120));
  ctx.strokeStyle = '#D1AE4E';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - nameWidth / 2, 800);
  ctx.lineTo(cx + nameWidth / 2, 800);
  ctx.stroke();

  // Course completion paragraph
  const formattedDate = formatCompletionDate(cert.completedAt);
  const issuerLine =
    cert.issuerType === 'parceiro' && cert.partnerInstitution
      ? `emitido em parceria institucional com ${cert.partnerInstitution}`
      : 'emitido sob chancela própria do Instituto Teológico COMBAVE';

  const bodyText = `concluiu com êxito o curso de ${cert.courseTitle}, cumprindo integralmente a carga horária de ${cert.workloadHours} horas, com conclusão registrada em ${formattedDate}, ${issuerLine}.`;

  ctx.fillStyle = '#161F2D';
  ctx.font = '400 34px "Plus Jakarta Sans", sans-serif';
  const bodyLines = wrapText(ctx, bodyText, CERT_WIDTH - 480);
  const startY = 895;
  const lineHeight = 56;
  bodyLines.slice(0, 4).forEach((line, idx) => {
    ctx.fillText(line, cx, startY + idx * lineHeight);
  });

  // Official seal (left) and signature block (right)
  const footerY = 1295;
  drawInstitutionalSeal(ctx, cx - 520, footerY, 102);

  // Signature block (right)
  const sigX = cx + 360;
  ctx.strokeStyle = '#0B1F3A';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(sigX - 280, footerY + 26);
  ctx.lineTo(sigX + 280, footerY + 26);
  ctx.stroke();

  ctx.fillStyle = '#0B1F3A';
  ctx.font = 'italic 600 40px "Playfair Display", Georgia, serif';
  ctx.fillText(cert.institutionalSignature || 'Direção Acadêmica', sigX, footerY - 12);

  ctx.fillStyle = '#516072';
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Direção Acadêmica · Instituto Teológico COMBAVE', sigX, footerY + 64);

  if (cert.issuerType === 'parceiro' && cert.partnerInstitution) {
    ctx.fillStyle = '#7D5E13';
    ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`Parceria: ${cert.partnerInstitution}`, sigX, footerY + 98);
  }

  // Bottom verification metadata bar
  const barY = 1490;
  ctx.strokeStyle = '#E2E6ED';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(160, barY);
  ctx.lineTo(CERT_WIDTH - 160, barY);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#6D7B8E';
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Nº DO CERTIFICADO', 180, barY + 46);
  ctx.fillStyle = '#0B1F3A';
  ctx.font = '600 26px "JetBrains Mono", monospace';
  ctx.fillText(cert.certificateNumber, 180, barY + 86);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#6D7B8E';
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('CÓDIGO DE AUTENTICIDADE', cx, barY + 46);
  ctx.fillStyle = '#7D5E13';
  ctx.font = '700 26px "JetBrains Mono", monospace';
  ctx.fillText(cert.authenticityCode, cx, barY + 86);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#6D7B8E';
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('VALIDAÇÃO PÚBLICA', CERT_WIDTH - 180, barY + 46);
  ctx.fillStyle = '#0B1F3A';
  ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Consulte na aba Certificados do portal', CERT_WIDTH - 180, barY + 86);

  // Safeguard watermark if revoked
  if (cert.status === 'revogado') {
    ctx.save();
    ctx.translate(cx, CERT_HEIGHT / 2);
    ctx.rotate(-0.35);
    ctx.fillStyle = 'rgba(185, 28, 28, 0.20)';
    ctx.font = '700 180px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('REVOGADO', 0, 0);
    ctx.restore();
  }

  return target;
}

function concatUint8Arrays(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function buildSingleImagePdfBlob(
  jpegBytes: Uint8Array,
  imgWidth: number,
  imgHeight: number
): Blob {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [0]; // object 0
  let cursor = 0;

  const push = (data: string | Uint8Array) => {
    const bytes = typeof data === 'string' ? enc.encode(data) : data;
    parts.push(bytes);
    cursor += bytes.length;
  };

  push('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  // 1: Catalog
  offsets.push(cursor);
  push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages
  offsets.push(cursor);
  push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  // 3: Page (A4 landscape)
  offsets.push(cursor);
  push(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PDF_PAGE_WIDTH_PT} ${PDF_PAGE_HEIGHT_PT}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  // 4: JPEG Image XObject
  offsets.push(cursor);
  push(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgWidth} /Height ${imgHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  push(jpegBytes);
  push('\nendstream\nendobj\n');

  // 5: Drawing instructions
  const contentStream = `q\n${PDF_PAGE_WIDTH_PT} 0 0 ${PDF_PAGE_HEIGHT_PT} 0 0 cm\n/Im0 Do\nQ\n`;
  offsets.push(cursor);
  push(
    `5 0 obj\n<< /Length ${enc.encode(contentStream).length} >>\nstream\n${contentStream}endstream\nendobj\n`
  );

  // xref
  const xrefStart = cursor;
  push(`xref\n0 ${offsets.length}\n`);
  push('0000000000 65535 f \n');
  for (let i = 1; i < offsets.length; i++) {
    push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }

  push(
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`
  );

  return new Blob([concatUint8Arrays(parts) as BlobPart], {
    type: 'application/pdf',
  });
}

function triggerDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function safeCertFileBase(cert: CertificateRecord): string {
  const safeNum = cert.certificateNumber.replace(/[^a-zA-Z0-9_-]/g, '');
  return `certificado-${safeNum || 'COMBAVE'}`;
}

export async function downloadCertificateAsPdf(cert: CertificateRecord): Promise<void> {
  if (cert.status !== 'emitido') {
    throw new Error('Apenas certificados válidos (emitidos) podem ser baixados.');
  }
  const canvas = await renderCertificateToCanvas(cert);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
  const base64 = dataUrl.split(',')[1];
  const binary = atob(base64);
  const jpegBytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    jpegBytes[i] = binary.charCodeAt(i);
  }
  const pdfBlob = buildSingleImagePdfBlob(jpegBytes, canvas.width, canvas.height);
  triggerDownload(pdfBlob, `${safeCertFileBase(cert)}.pdf`);
}

export async function downloadCertificateAsPng(cert: CertificateRecord): Promise<void> {
  if (cert.status !== 'emitido') {
    throw new Error('Apenas certificados válidos (emitidos) podem ser baixados.');
  }
  const canvas = await renderCertificateToCanvas(cert);
  await new Promise<void>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Falha ao gerar imagem PNG do certificado.'));
        return;
      }
      triggerDownload(blob, `${safeCertFileBase(cert)}.png`);
      resolve();
    }, 'image/png');
  });
}
