// Implements: FR-LIB-04, FR-LIB-05, FR-LIB-06
// Client-side preprocessing for Library uploads and the study-extract call.
// Images are resized and re-encoded as JPEG (quality 0.8) so each base64
// payload stays under 500 KB. PDFs are read page by page with pdf.js; a
// PDF with no selectable text has its first pages rendered to JPEGs.

// Must match the vendored pdf.js build imported in index.html (FR-LIB-05).
// Both files live under app/vendor/pdfjs and are served from this origin, so the
// worker never depends on a CDN being reachable.
const PDFJS_WORKER_SRC = new URL('/app/vendor/pdfjs/pdf.worker.min.mjs', window.location.origin).href;

const MAX_EDGE = 1600;
const MAX_IMAGE_BYTES = 500 * 1024;
const FIRST_PAGE_SCALE = 1.5;
const FIRST_PAGE_COUNT = 3;

function isImageFile(file) {
  return typeof file.type === 'string' && file.type.startsWith('image/');
}

function isPdfFile(file) {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the file.'));
    reader.readAsDataURL(blob);
  });
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not load the image.'));
    };
    image.src = url;
  });
}

function scaledCanvas(image) {
  const longest = Math.max(image.naturalWidth || image.width, image.naturalHeight || image.height);
  const scale = Math.min(1, MAX_EDGE / longest);
  const width = Math.max(1, Math.round((image.naturalWidth || image.width) * scale));
  const height = Math.max(1, Math.round((image.naturalHeight || image.height) * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0, width, height);
  return canvas;
}

function jpegBlob(canvas, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality);
  });
}

async function blobUnderLimit(canvas, maxBytes) {
  for (const quality of [0.8, 0.7, 0.6, 0.5]) {
    const blob = await jpegBlob(canvas, quality);
    if (blob && blob.size <= maxBytes) return blob;
  }
  return null;
}

async function preprocessImage(file) {
  const image = await loadImage(file);
  const canvas = scaledCanvas(image);
  const blob = await blobUnderLimit(canvas, MAX_IMAGE_BYTES);
  if (!blob) throw new Error('Could not compress the image under 500 KB.');
  return blob;
}

/** pdf.js refuses to parse without a worker URL; index.html sets it too, but a
 *  preview or an early call may run before that module finishes. */
export function ensurePdfWorker() {
  const lib = window.pdfjsLib;
  if (!lib || typeof lib.getDocument !== 'function') return false;
  if (!lib.GlobalWorkerOptions) lib.GlobalWorkerOptions = {};
  if (!lib.GlobalWorkerOptions.workerSrc) lib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_SRC;
  return true;
}

async function getPdfDocument(file) {
  if (!ensurePdfWorker()) {
    throw new Error('pdf.js is not loaded.');
  }
  const data = await file.arrayBuffer();
  const loadingTask = window.pdfjsLib.getDocument({ data });
  return loadingTask.promise;
}

async function pageText(page) {
  const content = await page.getTextContent();
  return content.items.map((item) => String(item.str || '')).join(' ').replace(/\s+/g, ' ').trim();
}

async function renderPageToCanvas(page, scale) {
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const context = canvas.getContext('2d');
  await page.render({ canvasContext: context, viewport }).promise;
  return canvas;
}

async function extractPdf(file) {
  const doc = await getPdfDocument(file);
  try {
    const chunks = [];
    for (let number = 1; number <= doc.numPages; number += 1) {
      const page = await doc.getPage(number);
      const text = await pageText(page);
      if (text) chunks.push(text);
    }
    if (chunks.length) return { extractedText: chunks.join('\n\n'), imagesBase64: [] };
    // No selectable text: send the first few rendered pages as images.
    const imagesBase64 = [];
    const count = Math.min(FIRST_PAGE_COUNT, doc.numPages);
    for (let number = 1; number <= count; number += 1) {
      const page = await doc.getPage(number);
      const canvas = await renderPageToCanvas(page, FIRST_PAGE_SCALE);
      const blob = await blobUnderLimit(canvas, MAX_IMAGE_BYTES);
      if (blob) imagesBase64.push(await blobToDataUrl(blob));
    }
    return { extractedText: '', imagesBase64 };
  } finally {
    await doc.destroy();
  }
}

/** Preprocess one uploaded file: images are resized/re-encoded, PDFs are read page by page. */
export async function prepareFile(file) {
  if (isImageFile(file)) {
    const blob = await preprocessImage(file);
    const dataUrl = await blobToDataUrl(blob);
    return { extractedText: '', imagesBase64: [dataUrl] };
  }
  if (isPdfFile(file)) {
    return extractPdf(file);
  }
  return { extractedText: '', imagesBase64: [] };
}

/** POST the prepared material to the study-extract endpoint. */
export async function callStudyExtract(payload) {
  let response;
  try {
    response = await fetch('/api/study-extract', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch (error) {
    return { error: 'Could not reach the study-extract endpoint.' };
  }
  let data = null;
  try {
    data = await response.json();
  } catch (error) {
    data = null;
  }
  if (!response.ok) {
    return { error: (data && data.error) || `HTTP ${response.status}` };
  }
  return data;
}
