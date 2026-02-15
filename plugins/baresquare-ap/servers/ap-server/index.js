import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { parseExpense } from "./lib/parser.js";
import { LedgerManager } from "./lib/ledger.js";
import { reconcile } from "./lib/reconciler.js";
import { extractPdfText, ocrImage, prepareForVision, processDocument, cleanup } from "./lib/documents.js";

const server = new McpServer({
  name: "baresquare-ap",
  version: "0.1.0",
});

const ledgerPath = process.env.AP_LEDGER_PATH || "expenses-ledger.xlsx";
const ledger = new LedgerManager(ledgerPath);

// Tool: Parse an expense message
server.tool(
  "parse_expense",
  "Extract vendor, amount, date, type, and category from a raw Slack message about an expense",
  {
    text: z.string().describe("The raw message text from Slack"),
    files_text: z
      .string()
      .optional()
      .describe("Text from attached files, if any"),
  },
  async ({ text, files_text }) => {
    try {
      const result = parseExpense(text, files_text);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    } catch (err) {
      return {
        content: [
          { type: "text", text: JSON.stringify({ error: err.message }) },
        ],
        isError: true,
      };
    }
  }
);

// Tool: Initialize the ledger
server.tool(
  "ledger_init",
  "Create a new expense ledger Excel file with the correct sheet structure and headers",
  {
    path: z
      .string()
      .optional()
      .describe("File path for the ledger (default: expenses-ledger.xlsx)"),
  },
  async ({ path }) => {
    try {
      const filePath = path || ledgerPath;
      const result = await ledger.init(filePath);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    } catch (err) {
      return {
        content: [
          { type: "text", text: JSON.stringify({ error: err.message }) },
        ],
        isError: true,
      };
    }
  }
);

// Tool: Append a row to the ledger
server.tool(
  "ledger_append",
  "Add a new expense or revenue row to the Excel ledger",
  {
    sheet: z
      .enum(["Expenses", "Revenue"])
      .describe("Which sheet to append to"),
    date: z.string().describe("Transaction date (YYYY-MM-DD)"),
    vendor: z.string().describe("Vendor or counterparty name"),
    description: z.string().describe("Brief description of the transaction"),
    amount: z.number().describe("Transaction amount"),
    currency: z
      .string()
      .default("EUR")
      .describe("Currency code (EUR, GBP, USD)"),
    category: z
      .string()
      .optional()
      .describe(
        "Expense category (SaaS/Software, Office, Travel, Professional Services, Banking Fees, Payroll, Other)"
      ),
    type: z
      .string()
      .describe("Message type: invoice, debit, credit, receipt"),
    source_ts: z
      .string()
      .optional()
      .describe("Slack message timestamp for dedup"),
  },
  async ({ sheet, date, vendor, description, amount, currency, category, type, source_ts }) => {
    try {
      const result = await ledger.append(sheet, {
        date,
        vendor,
        description,
        amount,
        currency,
        category,
        type,
        source_ts,
      });
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    } catch (err) {
      return {
        content: [
          { type: "text", text: JSON.stringify({ error: err.message }) },
        ],
        isError: true,
      };
    }
  }
);

// Tool: Query the ledger
server.tool(
  "ledger_query",
  "Query expense or revenue rows from the ledger with optional filters",
  {
    sheet: z
      .enum(["Expenses", "Revenue"])
      .default("Expenses")
      .describe("Which sheet to query"),
    date_from: z
      .string()
      .optional()
      .describe("Start date filter (YYYY-MM-DD)"),
    date_to: z
      .string()
      .optional()
      .describe("End date filter (YYYY-MM-DD)"),
    vendor: z.string().optional().describe("Filter by vendor name (partial match)"),
    category: z.string().optional().describe("Filter by category"),
    source_ts: z
      .string()
      .optional()
      .describe("Find a specific row by Slack message timestamp"),
  },
  async ({ sheet, date_from, date_to, vendor, category, source_ts }) => {
    try {
      const result = await ledger.query(sheet, {
        date_from,
        date_to,
        vendor,
        category,
        source_ts,
      });
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    } catch (err) {
      return {
        content: [
          { type: "text", text: JSON.stringify({ error: err.message }) },
        ],
        isError: true,
      };
    }
  }
);

// Tool: Update a ledger row
server.tool(
  "ledger_update",
  "Update fields on an existing ledger row (identified by row number or source_ts)",
  {
    sheet: z.enum(["Expenses", "Revenue"]).default("Expenses"),
    row_number: z
      .number()
      .optional()
      .describe("Excel row number to update"),
    source_ts: z
      .string()
      .optional()
      .describe("Find row by Slack message timestamp"),
    updates: z
      .record(z.string(), z.any())
      .describe(
        "Fields to update: { category, recon_status, recon_match_ts, recon_date, recon_notes }"
      ),
  },
  async ({ sheet, row_number, source_ts, updates }) => {
    try {
      const result = await ledger.update(sheet, { row_number, source_ts }, updates);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    } catch (err) {
      return {
        content: [
          { type: "text", text: JSON.stringify({ error: err.message }) },
        ],
        isError: true,
      };
    }
  }
);

// Tool: Reconcile invoices against debits
server.tool(
  "reconcile",
  "Cross-reference invoices against bank debits for a date range, returning matches, outstanding invoices, and unmatched debits",
  {
    date_from: z.string().describe("Start of reconciliation period (YYYY-MM-DD)"),
    date_to: z.string().describe("End of reconciliation period (YYYY-MM-DD)"),
    vendor: z
      .string()
      .optional()
      .describe("Optionally filter to a single vendor"),
  },
  async ({ date_from, date_to, vendor }) => {
    try {
      const expenses = await ledger.query("Expenses", {
        date_from,
        date_to,
        vendor,
      });
      const result = reconcile(expenses.rows);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    } catch (err) {
      return {
        content: [
          { type: "text", text: JSON.stringify({ error: err.message }) },
        ],
        isError: true,
      };
    }
  }
);

// Tool: Process a document (PDF or image) — extract text, OCR, prepare for vision
server.tool(
  "process_document",
  "Process an invoice document: extract text from PDFs, run OCR on images, prepare optimized image for Claude vision analysis. Returns extracted text and/or a path to a vision-ready image.",
  {
    file_path: z.string().describe("Path to the document file (PDF, PNG, JPG, TIFF)"),
    filename: z.string().describe("Original filename with extension"),
    work_dir: z
      .string()
      .optional()
      .describe("Working directory for processed files (default: current dir)"),
  },
  async ({ file_path, filename, work_dir }) => {
    try {
      const result = await processDocument(file_path, filename, work_dir || ".");
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    } catch (err) {
      return {
        content: [
          { type: "text", text: JSON.stringify({ error: err.message }) },
        ],
        isError: true,
      };
    }
  }
);

// Tool: Extract text from a PDF
server.tool(
  "extract_pdf",
  "Extract all text content from a PDF file. Returns raw text and page count.",
  {
    file_path: z.string().describe("Path to the PDF file"),
  },
  async ({ file_path }) => {
    try {
      const result = await extractPdfText(file_path);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    } catch (err) {
      return {
        content: [
          { type: "text", text: JSON.stringify({ error: err.message }) },
        ],
        isError: true,
      };
    }
  }
);

// Tool: OCR an image
server.tool(
  "ocr_image",
  "Run OCR (English + Greek) on an image file to extract text. Returns text, confidence score, and word-level bounding boxes.",
  {
    file_path: z
      .string()
      .describe("Path to the image file (PNG, JPG, TIFF, BMP, WebP)"),
  },
  async ({ file_path }) => {
    try {
      const result = await ocrImage(file_path);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    } catch (err) {
      return {
        content: [
          { type: "text", text: JSON.stringify({ error: err.message }) },
        ],
        isError: true,
      };
    }
  }
);

// Tool: Prepare image for Claude vision
server.tool(
  "prepare_for_vision",
  "Resize and optimize an image for Claude vision analysis. Enhances contrast for scanned documents, converts to PNG, caps at 2000px.",
  {
    file_path: z.string().describe("Path to the image file"),
    output_dir: z.string().describe("Directory to save the processed image"),
  },
  async ({ file_path, output_dir }) => {
    try {
      const result = await prepareForVision(file_path, output_dir);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    } catch (err) {
      return {
        content: [
          { type: "text", text: JSON.stringify({ error: err.message }) },
        ],
        isError: true,
      };
    }
  }
);

// Cleanup on exit
process.on("SIGINT", async () => {
  await cleanup();
  process.exit(0);
});

// Start the server
const transport = new StdioServerTransport();
await server.connect(transport);
