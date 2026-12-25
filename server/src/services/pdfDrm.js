import crypto from 'crypto';
import fsSync from 'fs';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { PDFDocument, StandardFonts, rgb, degrees } from 'pdf-lib';

let mupdfPromise = null;
async function getMuPdf() {
  if (!mupdfPromise) {
    mupdfPromise = import('mupdf');
  }
  return mupdfPromise;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_LOCAL_STORAGE_DIR = path.resolve(__dirname, '../../storage/materials');
export const CLIENT_TEST_PDF_DIR = path.resolve(__dirname, '../../../client/public/PDF\'s');

function discoverCandidateDirs() {
  const dirs = [];
  if (process.env.MATERIALS_STORAGE_DIR) {
    dirs.push(path.resolve(process.env.MATERIALS_STORAGE_DIR));
  }
  // Prefer persistent Hostinger folders outside versioned hbuilds & synced public_html
  let cursor = __dirname;
  for (let i = 0; i < 8; i += 1) {
    const niseMat = path.join(cursor, 'nise_materials');
    if (fsSync.existsSync(niseMat)) dirs.push(niseMat);
    const niseStoreMat = path.join(cursor, 'nise_storage', 'materials');
    if (fsSync.existsSync(niseStoreMat)) dirs.push(niseStoreMat);
    const pubMat = path.join(cursor, 'public_html', 'storage', 'materials');
    if (fsSync.existsSync(pubMat)) dirs.push(pubMat);
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }
  dirs.push(DEFAULT_LOCAL_STORAGE_DIR);
  dirs.push(path.resolve(process.cwd(), 'storage', 'materials'));
  dirs.push(CLIENT_TEST_PDF_DIR);
  return Array.from(new Set(dirs));
}

export const STORAGE_DIR = (() => {
  if (process.env.MATERIALS_STORAGE_DIR) return path.resolve(process.env.MATERIALS_STORAGE_DIR);
  let cursor = __dirname;
  for (let i = 0; i < 8; i += 1) {
    const niseMat = path.join(cursor, 'nise_materials');
    if (fsSync.existsSync(niseMat)) return niseMat;
    const niseStoreMat = path.join(cursor, 'nise_storage', 'materials');
    if (fsSync.existsSync(niseStoreMat)) return niseStoreMat;
    const pubMat = path.join(cursor, 'public_html', 'storage', 'materials');
    if (fsSync.existsSync(pubMat)) return pubMat;
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }
  return DEFAULT_LOCAL_STORAGE_DIR;
})();

const DRM_SECRET = process.env.DRM_TOKEN_SECRET || 'dev_nise_drm_secret_change_me';

// Cache up to 6 opened PDFs in memory so 40-50MB books turn pages in milliseconds
const docCache = new Map();

export function resolveMaterialPath(relativeFilePath) {
  const safeName = path.basename(relativeFilePath);
  for (const dir of discoverCandidateDirs()) {
    const candidate = path.join(dir, safeName);
    if (fsSync.existsSync(candidate)) return candidate;
  }
  return path.join(STORAGE_DIR, safeName);
}

async function getCachedMuPdfDoc(fullPath) {
  const mupdf = await getMuPdf();
  const stat = await fs.stat(fullPath);
  const cached = docCache.get(fullPath);
  if (cached && cached.mtimeMs === stat.mtimeMs) {
    return cached.doc;
  }
  const buf = await fs.readFile(fullPath);
  const doc = new mupdf.PDFDocument(buf);
  if (docCache.size >= 6) {
    const oldestKey = docCache.keys().next().value;
    docCache.delete(oldestKey);
  }
  docCache.set(fullPath, { mtimeMs: stat.mtimeMs, doc });
  return doc;
}

/**
 * Generates a short-lived HMAC-signed token for fetching a single rendered PDF page.
 * Binds token to user, material, page number, and preview flag.
 */
export function signPageToken({ userId, materialId, pageNumber, isPreview = false }) {
  const ttl = Number(process.env.READER_PAGE_TOKEN_TTL_SECONDS || 120);
  const exp = Math.floor(Date.now() / 1000) + ttl;
  const payload = JSON.stringify({ u: userId || 0, m: materialId, p: pageNumber, pv: isPreview ? 1 : 0, exp });
  const encoded = Buffer.from(payload).toString('base64url');
  const sig = crypto.createHmac('sha256', DRM_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyPageToken(token) {
  if (!token || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', DRM_SECRET).update(encoded).digest('base64url');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return null;
  }
  const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
  return parsed;
}

/**
 * Extracts ONE page using MuPDF (handles large/scanned/non-standard PDFs cleanly)
 * and burns dynamic per-student DRM watermarks using pdf-lib before streaming.
 */
export async function renderProtectedSinglePage({
  filePath,
  pageNumber,
  watermarkText,
  footerWatermark
}) {
  const fullPath = resolveMaterialPath(filePath);
  const srcPdf = await getCachedMuPdfDoc(fullPath);
  const totalPages = srcPdf.countPages();

  if (pageNumber < 1 || pageNumber > totalPages) {
    throw new Error(`Invalid page number ${pageNumber}. Document has ${totalPages} pages.`);
  }

  const mupdf = await getMuPdf();
  const singleDoc = new mupdf.PDFDocument();
  singleDoc.graftPage(0, srcPdf, pageNumber - 1);
  const singlePageBytes = singleDoc.saveToBuffer('compress').asUint8Array();

  const outDoc = await PDFDocument.load(singlePageBytes, { ignoreEncryption: true });
  const page = outDoc.getPage(0);
  const { width, height } = page.getSize();
  const font = await outDoc.embedFont(StandardFonts.HelveticaBold);

  // Diagonal semi-transparent dynamic student watermark
  page.drawText(watermarkText, {
    x: width * 0.12,
    y: height * 0.35,
    size: 20,
    font,
    color: rgb(0.3, 0.04, 0.64),
    opacity: 0.16,
    rotate: degrees(34)
  });

  page.drawText(watermarkText, {
    x: width * 0.16,
    y: height * 0.68,
    size: 16,
    font,
    color: rgb(0.95, 0.45, 0.08),
    opacity: 0.14,
    rotate: degrees(34)
  });

  // Footer forensic trace strip
  page.drawText(footerWatermark, {
    x: 24,
    y: 12,
    size: 8,
    font,
    color: rgb(0.25, 0.25, 0.35),
    opacity: 0.7
  });

  outDoc.setTitle('NISE Protected Knowledge Resource');
  outDoc.setAuthor('National Institute of Skill Education (NISE)');
  outDoc.setSubject('Licensed Digital Resource - Redistribution Prohibited');
  outDoc.setCreator('NISE DRM Engine');

  const bytes = await outDoc.save();
  return { bytes: Buffer.from(bytes), totalPages };
}

export async function getPdfPageCount(filePath) {
  const fullPath = resolveMaterialPath(filePath);
  const srcPdf = await getCachedMuPdfDoc(fullPath);
  return srcPdf.countPages();
}

/**
 * Generates clean, realistic multi-page sample PDFs for fallback/demo materials.
 */
export async function generateSamplePdf({
  filename,
  title,
  subtitle,
  categoryLabel,
  courseLabel,
  sections
}) {
  await fs.mkdir(STORAGE_DIR, { recursive: true });
  const doc = await PDFDocument.create();
  const boldFont = await doc.embedFont(StandardFonts.HelveticaBold);
  const bodyFont = await doc.embedFont(StandardFonts.Helvetica);

  sections.forEach((sec, idx) => {
    const page = doc.addPage([595, 842]);
    const { width, height } = page.getSize();

    page.drawRectangle({ x: 0, y: height - 76, width, height: 76, color: rgb(0.30, 0.04, 0.64) });
    page.drawRectangle({ x: 0, y: height - 82, width, height: 6, color: rgb(0.98, 0.45, 0.09) });

    page.drawText('NISE - NATIONAL INSTITUTE OF SKILL EDUCATION', {
      x: 36, y: height - 34, size: 13, font: boldFont, color: rgb(1, 1, 1)
    });
    page.drawText(`${categoryLabel}  |  ${courseLabel}`, {
      x: 36, y: height - 56, size: 10, font: bodyFont, color: rgb(0.92, 0.88, 1)
    });

    let cursorY = height - 125;
    if (idx === 0) {
      page.drawText(title, { x: 36, y: cursorY, size: 20, font: boldFont, color: rgb(0.08, 0.1, 0.22) });
      cursorY -= 26;
      page.drawText(subtitle, { x: 36, y: cursorY, size: 11, font: bodyFont, color: rgb(0.35, 0.38, 0.48) });
      cursorY -= 34;
    }

    page.drawText(`Chapter ${idx + 1}: ${sec.heading}`, {
      x: 36, y: cursorY, size: 15, font: boldFont, color: rgb(0.30, 0.04, 0.64)
    });
    cursorY -= 24;

    for (const para of sec.paragraphs) {
      const words = para.split(' ');
      let line = '';
      for (const w of words) {
        const test = line ? `${line} ${w}` : w;
        if (test.length > 82) {
          page.drawText(line, { x: 36, y: cursorY, size: 11, font: bodyFont, color: rgb(0.15, 0.18, 0.25) });
          cursorY -= 17;
          line = w;
        } else {
          line = test;
        }
      }
      if (line) {
        page.drawText(line, { x: 36, y: cursorY, size: 11, font: bodyFont, color: rgb(0.15, 0.18, 0.25) });
        cursorY -= 24;
      }
    }

    if (sec.callout) {
      page.drawRectangle({
        x: 36, y: cursorY - 58, width: width - 72, height: 64,
        color: rgb(0.96, 0.94, 1), borderColor: rgb(0.30, 0.04, 0.64), borderWidth: 1
      });
      page.drawText('NISE Safety Key Point:', { x: 48, y: cursorY - 18, size: 10, font: boldFont, color: rgb(0.30, 0.04, 0.64) });
      page.drawText(sec.callout.slice(0, 95), { x: 48, y: cursorY - 38, size: 10, font: bodyFont, color: rgb(0.15, 0.18, 0.25) });
    }

    page.drawText(`NISE Digital Knowledge Platform  •  Page ${idx + 1} of ${sections.length}`, {
      x: 36, y: 32, size: 9, font: bodyFont, color: rgb(0.45, 0.48, 0.56)
    });
  });

  const pdfBytes = await doc.save();
  const target = path.join(STORAGE_DIR, path.basename(filename));
  await fs.writeFile(target, pdfBytes);
  return doc.getPageCount();
}
