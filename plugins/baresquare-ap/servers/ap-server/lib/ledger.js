/**
 * Excel ledger manager using ExcelJS.
 * Handles creation, reading, writing, and updating of the expense ledger.
 */

import ExcelJS from "exceljs";
import { existsSync } from "fs";

const EXPENSE_COLUMNS = [
  { header: "Date", key: "date", width: 12 },
  { header: "Vendor", key: "vendor", width: 30 },
  { header: "Description", key: "description", width: 40 },
  { header: "Amount", key: "amount", width: 14, style: { numFmt: "#,##0.00" } },
  { header: "Currency", key: "currency", width: 10 },
  { header: "Category", key: "category", width: 22 },
  { header: "Type", key: "type", width: 12 },
  { header: "Source TS", key: "source_ts", width: 20 },
  { header: "Recon Status", key: "recon_status", width: 18 },
  { header: "Recon Match TS", key: "recon_match_ts", width: 20 },
  { header: "Recon Date", key: "recon_date", width: 12 },
  { header: "Recon Notes", key: "recon_notes", width: 30 },
];

const REVENUE_COLUMNS = [
  { header: "Date", key: "date", width: 12 },
  { header: "Sender", key: "vendor", width: 30 },
  { header: "Description", key: "description", width: 40 },
  { header: "Amount", key: "amount", width: 14, style: { numFmt: "#,##0.00" } },
  { header: "Currency", key: "currency", width: 10 },
  { header: "Source TS", key: "source_ts", width: 20 },
];

export class LedgerManager {
  constructor(defaultPath) {
    this.defaultPath = defaultPath;
  }

  /**
   * Create a new ledger file with Expenses and Revenue sheets.
   */
  async init(filePath) {
    const path = filePath || this.defaultPath;

    if (existsSync(path)) {
      return { success: false, error: "Ledger already exists at " + path };
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Baresquare AP";
    workbook.created = new Date();

    // Expenses sheet
    const expSheet = workbook.addWorksheet("Expenses");
    expSheet.columns = EXPENSE_COLUMNS;
    this._styleHeader(expSheet);

    // Revenue sheet
    const revSheet = workbook.addWorksheet("Revenue");
    revSheet.columns = REVENUE_COLUMNS;
    this._styleHeader(revSheet);

    await workbook.xlsx.writeFile(path);

    return {
      success: true,
      path,
      sheets: ["Expenses", "Revenue"],
    };
  }

  /**
   * Append a row to a sheet.
   */
  async append(sheetName, row) {
    const path = this.defaultPath;
    const workbook = new ExcelJS.Workbook();

    if (existsSync(path)) {
      await workbook.xlsx.readFile(path);
    } else {
      // Auto-init if file does not exist
      await this.init(path);
      await workbook.xlsx.readFile(path);
    }

    const sheet = workbook.getWorksheet(sheetName);
    if (!sheet) {
      return { success: false, error: `Sheet "${sheetName}" not found` };
    }

    const newRow = sheet.addRow(row);
    const rowNumber = newRow.number;

    // Apply number format to amount column
    const amountCol = sheet.getColumn("amount");
    if (amountCol) {
      newRow.getCell("amount").numFmt = "#,##0.00";
    }

    await workbook.xlsx.writeFile(path);

    return { success: true, row_number: rowNumber, sheet: sheetName };
  }

  /**
   * Query rows from a sheet with optional filters.
   */
  async query(sheetName, filters = {}) {
    const path = this.defaultPath;

    if (!existsSync(path)) {
      return { rows: [], count: 0, error: "Ledger file not found" };
    }

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(path);

    const sheet = workbook.getWorksheet(sheetName);
    if (!sheet) {
      return { rows: [], count: 0, error: `Sheet "${sheetName}" not found` };
    }

    const rows = [];
    const headers = [];

    sheet.getRow(1).eachCell((cell, colNumber) => {
      headers[colNumber] = cell.value;
    });

    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return; // skip header

      const rowData = { _row: rowNumber };
      row.eachCell((cell, colNumber) => {
        const key = headers[colNumber];
        if (key) {
          rowData[key.toLowerCase().replace(/\s/g, "_")] = cell.value;
        }
      });

      // Apply filters
      if (filters.date_from && rowData.date < filters.date_from) return;
      if (filters.date_to && rowData.date > filters.date_to) return;
      if (
        filters.vendor &&
        rowData.vendor &&
        !rowData.vendor.toLowerCase().includes(filters.vendor.toLowerCase())
      )
        return;
      if (filters.category && rowData.category !== filters.category) return;
      if (filters.source_ts && rowData.source_ts !== filters.source_ts) return;

      rows.push(rowData);
    });

    return {
      rows,
      count: rows.length,
      total_amount: rows.reduce((sum, r) => sum + (r.amount || 0), 0),
    };
  }

  /**
   * Update fields on an existing row.
   */
  async update(sheetName, identifier, updates) {
    const path = this.defaultPath;

    if (!existsSync(path)) {
      return { success: false, error: "Ledger file not found" };
    }

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(path);

    const sheet = workbook.getWorksheet(sheetName);
    if (!sheet) {
      return { success: false, error: `Sheet "${sheetName}" not found` };
    }

    // Find the row
    let targetRow = null;

    if (identifier.row_number) {
      targetRow = sheet.getRow(identifier.row_number);
    } else if (identifier.source_ts) {
      // Find by source_ts column
      const headers = {};
      sheet.getRow(1).eachCell((cell, colNumber) => {
        headers[cell.value?.toLowerCase()?.replace(/\s/g, "_")] = colNumber;
      });

      const tsCol = headers["source_ts"];
      if (tsCol) {
        sheet.eachRow((row, rowNumber) => {
          if (rowNumber === 1) return;
          if (row.getCell(tsCol).value === identifier.source_ts) {
            targetRow = row;
          }
        });
      }
    }

    if (!targetRow) {
      return { success: false, error: "Row not found" };
    }

    // Map column names to numbers
    const colMap = {};
    sheet.getRow(1).eachCell((cell, colNumber) => {
      colMap[cell.value?.toLowerCase()?.replace(/\s/g, "_")] = colNumber;
    });

    // Apply updates
    for (const [key, value] of Object.entries(updates)) {
      const colNum = colMap[key.toLowerCase().replace(/\s/g, "_")];
      if (colNum) {
        targetRow.getCell(colNum).value = value;
      }
    }

    await workbook.xlsx.writeFile(path);

    return { success: true, row_number: targetRow.number };
  }

  /**
   * Style the header row.
   */
  _styleHeader(sheet) {
    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, size: 11 };
    headerRow.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF2D2D2D" },
    };
    headerRow.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    headerRow.alignment = { vertical: "middle", horizontal: "center" };
    headerRow.height = 24;

    // Freeze header row
    sheet.views = [{ state: "frozen", ySplit: 1 }];

    // Auto-filter
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: sheet.columns.length },
    };
  }
}
