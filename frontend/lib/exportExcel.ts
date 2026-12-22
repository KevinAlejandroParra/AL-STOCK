/**
 * Genera y descarga un archivo Excel profesional con el inventario completo de AlStock.
 * Utiliza ExcelJS para garantizar que los estilos (colores, filtros, anchos) sean aplicados.
 */

import ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import api, { HttpError } from "@/lib/api";

interface ExportData {
  products:  Record<string, unknown>[];
  movements: Record<string, unknown>[];
  suppliers: Record<string, unknown>[];
}

/* ── Paleta de Colores ───────────────────────────────────────────── */
const COLORS = {
  headerBg: "1E293B", // Slate 800 (Oscuro profesional)
  headerFg: "FFFFFF", // Blanco
  rowEven: "FFFFFF",  // Blanco
  rowOdd: "F8FAFC",   // Slate 50 (Gris muy claro)
  border: "CBD5E1",   // Slate 300
  entrada: "065F46",  // Emerald 800
  salida: "991B1B",   // Red 800
  ajuste: "92400E",   // Amber 800
};

/* ── Helpers de Formato ────────────────────────────────────────── */
function fmtDate(v: unknown): string {
  if (!v) return "";
  const d = new Date(v as string);
  if (isNaN(d.getTime())) return String(v);
  return d.toLocaleString("es-CL", {
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

/**
 * Aplica el diseño profesional a una hoja de cálculo.
 */
async function applyProfessionalStyle(
  worksheet: ExcelJS.Worksheet,
  data: Record<string, unknown>[],
  options: { title?: string; colorizeCol?: string; colorMap?: Record<string, string> } = {}
) {
  if (data.length === 0) return;

  const headers = Object.keys(data[0]);

  // 1. Título de la hoja
  if (options.title) {
    const titleCell = worksheet.getCell("A1");
    titleCell.value = options.title;
    titleCell.font = { bold: true, size: 14, color: { argb: COLORS.headerFg } };
    titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.headerBg } };
    titleCell.alignment = { horizontal: "center" };
    worksheet.mergeCells("A1:" + XLSX_COL_LETTER(headers.length - 1) + "1");
  }

  const headerRowIdx = options.title ? 2 : 1;

  // 2. Encabezados
  const headerRow = worksheet.getRow(headerRowIdx);
  headers.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = h;
    cell.font = { bold: true, color: { argb: COLORS.headerFg } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.headerBg } };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = {
      top: { style: "thin", color: { argb: COLORS.border } },
      left: { style: "thin", color: { argb: COLORS.border } },
      bottom: { style: "thin", color: { argb: COLORS.border } },
      right: { style: "thin", color: { argb: COLORS.border } },
    };
  });

  // Activar AutoFiltro
  worksheet.autoFilter = {
    from: { row: headerRowIdx, column: 1 },
    to: { row: headerRowIdx, column: headers.length },
  };

  // 3. Datos y Cebra
  data.forEach((row, ri) => {
    const rowIdx = ri + headerRowIdx + 1;
    const excelRow = worksheet.getRow(rowIdx);
    const isEven = ri % 2 === 0;
    const bg = isEven ? COLORS.rowEven : COLORS.rowOdd;

    headers.forEach((h, ci) => {
      const cell = excelRow.getCell(ci + 1);
      const val = row[h];

      // Formatear valor
      if (h.toLowerCase().includes("fecha") || h.toLowerCase().includes("actualización")) {
        cell.value = fmtDate(val);
      } else {
        cell.value = val as ExcelJS.CellValue;
      }

      // Estilo de celda
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
      cell.border = {
        top: { style: "thin", color: { argb: COLORS.border } },
        left: { style: "thin", color: { argb: COLORS.border } },
        bottom: { style: "thin", color: { argb: COLORS.border } },
        right: { style: "thin", color: { argb: COLORS.border } },
      };

      // Alineación según tipo de dato
      const isNum = ["stock actual", "cantidad", "stock anterior", "stock resultante", "id"].includes(h.toLowerCase());
      cell.alignment = { horizontal: isNum ? "right" : "left" };

      // Colorización especial (ej. Tipo de Movimiento)
      if (options.colorizeCol && options.colorMap) {
        const colVal = String(row[options.colorizeCol] ?? "").toLowerCase();
        if (options.colorMap[colVal]) {
          cell.font = { color: { argb: options.colorMap[colVal] }, bold: true };
        }
      }
    });
  });

  // 4. Ajuste de Columnas (Anchos)
  worksheet.columns = headers.map(h => {
    let width = 15;
    if (h.toLowerCase().includes("descrip")) width = 40;
    if (h.toLowerCase().includes("nombre")) width = 25;
    if (h.toLowerCase().includes("fecha")) width = 20;
    return { width };
  });
}

function XLSX_COL_LETTER(index: number): string {
  let letter = "";
  while (index >= 0) {
    letter = String.fromCharCode((index % 26) + 65) + letter;
    index = Math.floor(index / 26) - 1;
  }
  return letter;
}

export async function exportInventoryToExcel(): Promise<void> {
  const res = await api.get<ExportData>("/export");
  if (!res.data) throw new HttpError("Sin datos para exportar", 500);

  const { products, movements, suppliers } = res.data;
  const workbook = new ExcelJS.Workbook();
  const today = new Date().toLocaleDateString("es-CL");

  // --- Hoja 1: Inventario ---
  const wsProd = workbook.addWorksheet("Inventario");
  await applyProfessionalStyle(wsProd, products, {
    title: `AlStock — Inventario completo · ${today}`,
  });

  // --- Hoja 2: Movimientos ---
  const wsMov = workbook.addWorksheet("Movimientos");
  await applyProfessionalStyle(wsMov, movements, {
    title: `AlStock — Historial de movimientos · ${today}`,
    colorizeCol: "Tipo",
    colorMap: {
      entrada: COLORS.entrada,
      salida: COLORS.salida,
      ajuste: COLORS.ajuste,
    },
  });

  // --- Hoja 3: Proveedores ---
  const wsSupp = workbook.addWorksheet("Proveedores");
  await applyProfessionalStyle(wsSupp, suppliers, {
    title: `AlStock — Proveedores · ${today}`,
  });

  // Generar buffer y descargar
  const buffer = await workbook.xlsx.writeBuffer();
  const dateStr = new Date().toISOString().split('T')[0];
  saveAs(new Blob([buffer]), `AlStock_Inventario_${dateStr}.xlsx`);
}
