/**
 * Document processing pipeline: download, PDF extraction, OCR, image preparation.
 *
 * Architecture:
 *   - MCP server handles file I/O: download, PDF text extraction, OCR, image conversion
 *   - Claude's native vision handles layout understanding (reading invoice tables, line items)
 *   - This module does the heavy lifting so Claude gets clean data to reason over
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "fs";
import { join, extname, basename } from "path";
import pdfParse from "pdf-parse";
import sharp from "sharp";

// Lazy-load tesseract to avoid startup cost if not needed
let tesseractWorker = null;

async function getOCRWorker() {
  if (!tesseractWorker) {
    const { createWorker } = await import("tesseract.js");
    tesseractWorker = await createWorker("eng+ell"); // English + Greek
  }
  return tesseractWorker;
}

/**
 * Ensure the documents directory exists.
 */
function ensureDocDir(basePath) {
  const docDir = join(basePath, "ap-documents");
  if (!existsSync(docDir)) {
    mkdirSync(docDir, { recursive: true });
  }
  return docDir;
}

/**
 * Extract text from a PDF file.
 * @param {string} filePath - Path to the PDF
 * @returns {Promise<object>} Extracted text and metadata
 */
export async function extractPdfText(filePath) {
  const buffer = readFileSync(filePath);
  const data = await pdfParse(buffer);

  return {
    text: data.text,
    pages: data.numpages,
    info: data.info,
    // Return first 5000 chars for quick inspection
    preview: data.text.substring(0, 5000),
  };
}

/**
 * Run OCR on an image file.
 * Supports: PNG, JPG, TIFF, BMP, WebP
 * @param {string} filePath - Path to the image
 * @returns {Promise<object>} OCR results
 */
export async function ocrImage(filePath) {
  const worker = await getOCRWorker();
  const result = await worker.recognize(filePath);

  return {
    text: result.data.text,
    confidence: result.data.confidence,
    // Word-level data for layout analysis
    words: result.data.words?.map((w) => ({
      text: w.text,
      confidence: w.confidence,
      bbox: w.bbox,
    })),
  };
}

/**
 * Convert a PDF page to an image for Claude's vision.
 * Uses sharp for image processing.
 * @param {string} pdfPath - Path to the PDF
 * @param {number} page - Page number (0-indexed)
 * @param {string} outputDir - Where to save the image
 * @returns {Promise<string>} Path to the output image
 */
export async function pdfPageToImage(pdfPath, page, outputDir) {
  // pdf-parse doesn't render pages to images natively.
  // For production, we'd use pdf-poppler or pdf2pic.
  // For now, return the PDF path and let Claude read it natively.
  return {
    note: "PDF can be read directly by Claude's vision. Pass the file path to the Read tool.",
    pdf_path: pdfPath,
    page,
  };
}

/**
 * Prepare an image for Claude's vision analysis.
 * Resize if too large, convert to PNG, enhance contrast if needed.
 * @param {string} filePath - Path to the image
 * @param {string} outputDir - Where to save processed image
 * @returns {Promise<object>} Processed image info
 */
export async function prepareForVision(filePath, outputDir) {
  const ext = extname(filePath).toLowerCase();
  const name = basename(filePath, ext);
  const outputPath = join(outputDir, `${name}-processed.png`);

  const image = sharp(filePath);
  const metadata = await image.metadata();

  let pipeline = image;

  // Resize if larger than 2000px on any side (Claude works well at this size)
  if (metadata.width > 2000 || metadata.height > 2000) {
    pipeline = pipeline.resize(2000, 2000, { fit: "inside" });
  }

  // Convert to PNG for consistent format
  pipeline = pipeline.png({ quality: 90 });

  // Enhance contrast for scanned documents
  if (metadata.format === "tiff" || metadata.format === "jpeg") {
    pipeline = pipeline.normalize(); // auto contrast
  }

  await pipeline.toFile(outputPath);

  return {
    original: filePath,
    processed: outputPath,
    original_size: { width: metadata.width, height: metadata.height },
    format: metadata.format,
  };
}

/**
 * Full document processing pipeline.
 * Downloads content, determines type, extracts what it can, prepares for Claude vision.
 * @param {Buffer|string} input - File path or buffer
 * @param {string} filename - Original filename
 * @param {string} workDir - Working directory for temp files
 * @returns {Promise<object>} Processing results
 */
export async function processDocument(input, filename, workDir) {
  const docDir = ensureDocDir(workDir);
  const ext = extname(filename).toLowerCase();
  const filePath =
    typeof input === "string" ? input : join(docDir, filename);

  // Save buffer to disk if needed
  if (Buffer.isBuffer(input)) {
    writeFileSync(filePath, input);
  }

  const result = {
    filename,
    path: filePath,
    type: ext,
    text: null,
    ocr: null,
    vision_ready: false,
    vision_path: null,
  };

  try {
    if (ext === ".pdf") {
      // Extract text from PDF
      const pdfResult = await extractPdfText(filePath);
      result.text = pdfResult.text;
      result.pages = pdfResult.pages;

      // If text extraction yields little content, it might be a scanned PDF
      if (pdfResult.text.trim().length < 50) {
        result.note = "Scanned PDF detected. Use Claude vision to read this document.";
        result.vision_ready = true;
        result.vision_path = filePath;
      }
    } else if ([".png", ".jpg", ".jpeg", ".tiff", ".bmp", ".webp"].includes(ext)) {
      // Image: run OCR + prepare for vision
      const ocrResult = await ocrImage(filePath);
      result.ocr = {
        text: ocrResult.text,
        confidence: ocrResult.confidence,
      };

      // Prepare optimized image for Claude
      const visionResult = await prepareForVision(filePath, docDir);
      result.vision_ready = true;
      result.vision_path = visionResult.processed;
      result.original_size = visionResult.original_size;
    } else {
      result.note = `Unsupported file type: ${ext}. Supported: PDF, PNG, JPG, TIFF, BMP, WebP`;
    }
  } catch (err) {
    result.error = err.message;
  }

  return result;
}

/**
 * Cleanup: terminate OCR worker when done.
 */
export async function cleanup() {
  if (tesseractWorker) {
    await tesseractWorker.terminate();
    tesseractWorker = null;
  }
}
