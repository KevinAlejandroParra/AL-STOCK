import { createWorker, PSM, type Worker } from "tesseract.js";

let workerInstance: Worker | null = null;
let workerInitPromise: Promise<Worker> | null = null;

/* ─────────────────────────────────────────────────────────────────────── */
/* Worker management                                                        */
/* ─────────────────────────────────────────────────────────────────────── */

export async function getOcrWorker(
  onProgress?: (p: { status: string; progress: number }) => void
): Promise<Worker> {
  if (workerInstance) return workerInstance;
  if (workerInitPromise) return workerInitPromise;

  workerInitPromise = (async () => {
    try {
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const worker = await createWorker("eng", 1, {
        workerPath: `${origin}/tesseract/worker.min.js`,
        corePath: `${origin}/tesseract`,
        langPath: `${origin}/tesseract`,
        gzip: true,
        logger: (m) => {
          if (onProgress && m.status) {
            onProgress({ status: m.status, progress: typeof m.progress === "number" ? m.progress : 0 });
          }
        },
      });
      // Base: single-word, solo alfanumérico + guión
      await worker.setParameters({
        tessedit_char_whitelist: "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-",
        tessedit_pageseg_mode: PSM.SINGLE_WORD,
      });
      workerInstance = worker;
      return worker;
    } catch (err) {
      workerInitPromise = null;
      throw err;
    }
  })();

  return workerInitPromise;
}

export async function terminateOcrWorker(): Promise<void> {
  if (workerInstance) {
    try { await workerInstance.terminate(); } catch { /* ignore */ }
    workerInstance = null;
    workerInitPromise = null;
  }
}

/* ─────────────────────────────────────────────────────────────────────── */
/* Multi-pass Preprocessing                                                 */
/*                                                                          */
/* Genera N variantes del recorte con distintos umbrales y amplificaciones  */
/* para aumentar las probabilidades de que al menos una sea perfecta.       */
/* ─────────────────────────────────────────────────────────────────────── */

export interface ProcessedVariant {
  canvas: HTMLCanvasElement;
  dataUrl: string;
  label: string;        // Descripción del procesado (para debug)
  threshold: number;    // Umbral de binarización usado
}

/**
 * Genera varias versiones preprocesadas del mismo recorte de imagen.
 * Se prueba con distintos umbrales y con/sin dilatación del trazo.
 */
export function generateVariants(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  crop: { x: number; y: number; width: number; height: number }
): ProcessedVariant[] {
  const PADDING = 28;
  const SCALE   = 3;   // Factor de ampliación para dar más detalle a Tesseract
  const targetW = Math.max(crop.width, 80) * SCALE;
  const targetH = Math.max(crop.height, 32) * SCALE;

  // Configuraciones de binarización a probar
  const configs: Array<{ label: string; thresholdFn: (min: number, max: number) => number; dilate: boolean }> = [
    { label: "auto-46%",   thresholdFn: (mn, mx) => mn + (mx - mn) * 0.46, dilate: false },
    { label: "auto-38%",   thresholdFn: (mn, mx) => mn + (mx - mn) * 0.38, dilate: false },
    { label: "auto-56%",   thresholdFn: (mn, mx) => mn + (mx - mn) * 0.56, dilate: false },
    { label: "fixed-128",  thresholdFn: ()        => 128,                   dilate: false },
    { label: "auto-46%-d", thresholdFn: (mn, mx) => mn + (mx - mn) * 0.46, dilate: true  },
  ];

  return configs.map(({ label, thresholdFn, dilate }) => {
    const canvas = document.createElement("canvas");
    canvas.width  = targetW + PADDING * 2;
    canvas.height = targetH + PADDING * 2;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;

    // Fondo blanco
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Dibujar recorte escalado
    ctx.drawImage(source, crop.x, crop.y, crop.width, crop.height, PADDING, PADDING, targetW, targetH);

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data    = imgData.data;
    const total   = canvas.width * canvas.height;

    // Luminancia
    const lums = new Uint8Array(total);
    let minLum = 255, maxLum = 0;
    for (let i = 0, j = 0; i < data.length; i += 4, j++) {
      const l = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
      lums[j] = l;
      if (l < minLum) minLum = l;
      if (l > maxLum) maxLum = l;
    }

    const range     = maxLum - minLum;
    const threshold = range > 25 ? thresholdFn(minLum, maxLum) : 128;

    // Binarizar
    const bin = new Uint8Array(total);
    for (let j = 0; j < total; j++) {
      bin[j] = lums[j] < threshold ? 0 : 255;
    }

    // Dilatación opcional (engrosa el trazo fino para mejorar lectura)
    if (dilate) {
      const dilated = new Uint8Array(bin);
      const W = canvas.width;
      for (let y = 1; y < canvas.height - 1; y++) {
        for (let x = 1; x < W - 1; x++) {
          const idx = y * W + x;
          if (bin[idx] === 0 ||
              bin[(y - 1) * W + x] === 0 ||
              bin[(y + 1) * W + x] === 0 ||
              bin[y * W + x - 1]   === 0 ||
              bin[y * W + x + 1]   === 0) {
            dilated[idx] = 0;
          }
        }
      }
      for (let j = 0; j < total; j++) {
        data[j * 4] = data[j * 4 + 1] = data[j * 4 + 2] = dilated[j];
        data[j * 4 + 3] = 255;
      }
    } else {
      for (let j = 0; j < total; j++) {
        data[j * 4] = data[j * 4 + 1] = data[j * 4 + 2] = bin[j];
        data[j * 4 + 3] = 255;
      }
    }

    ctx.putImageData(imgData, 0, 0);

    return { canvas, dataUrl: canvas.toDataURL("image/png"), label, threshold };
  });
}

/* ─────────────────────────────────────────────────────────────────────── */
/* Character confusion correction                                           */
/*                                                                          */
/* Los OCR manuscritos confunden caracteres visualmente similares.          */
/* Para cada símbolo ambiguo, generamos ambas interpretaciones.             */
/* ─────────────────────────────────────────────────────────────────────── */

// Pares de caracteres que Tesseract confunde frecuentemente en manuscrito
const CONFUSIONS: Record<string, string> = {
  O: "0", "0": "O",
  I: "1", "1": "I",
  L: "1", S: "5", "5": "S",
  B: "8", "8": "B",
  Z: "2", "2": "Z",
  G: "6", "6": "G",
  Q: "0", D: "0",
  U: "0", T: "7", "7": "T",
};

/**
 * Genera variantes de un código aplicando correcciones de confusión.
 * Por ejemplo, "T2O25" → ["T2025", "T2O25"].
 */
export function generateConfusionVariants(code: string): string[] {
  if (!code || code.length === 0) return [];
  const variants = new Set<string>([code]);

  // Para cada posición del código, probar si el carácter tiene un par confuso
  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    const alt = CONFUSIONS[ch];
    if (alt) {
      const variant = code.slice(0, i) + alt + code.slice(i + 1);
      variants.add(variant);
    }
  }

  return Array.from(variants);
}

/* ─────────────────────────────────────────────────────────────────────── */
/* Voting & consensus                                                       */
/* ─────────────────────────────────────────────────────────────────────── */

/**
 * Calcula la distancia de edición (Levenshtein) entre dos strings.
 * Usada para agrupar resultados similares.
 */
export function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, (_, i) =>
    Array.from({ length: n + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  );
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}

/**
 * Dados N resultados de texto, aplica votación ponderada por confianza.
 * Agrupa resultados con distancia de edición ≤ 1 (misma "familia").
 * Devuelve los candidatos ordenados por votos ponderados.
 */
function voteResults(rawResults: Array<{ text: string; confidence: number }>): string[] {
  if (rawResults.length === 0) return [];

  // Filtrar vacíos
  const valid = rawResults.filter((r) => r.text.length >= 1);
  if (valid.length === 0) return [];

  // Agrupar por similitud (distancia ≤ 1)
  const groups: Array<{ representative: string; totalWeight: number }> = [];

  for (const item of valid) {
    let matched = false;
    for (const group of groups) {
      if (levenshtein(item.text, group.representative) <= 1) {
        // Sumar peso ponderado por confianza
        group.totalWeight += 1 + item.confidence / 100;
        // Si el texto tiene mayor confianza, lo adoptamos como representante
        const prevConf = valid.find((r) => r.text === group.representative)?.confidence ?? 0;
        if (item.confidence > prevConf) {
          group.representative = item.text;
        }
        matched = true;
        break;
      }
    }
    if (!matched) {
      groups.push({ representative: item.text, totalWeight: 1 + item.confidence / 100 });
    }
  }

  // Ordenar por peso total descendente
  groups.sort((a, b) => b.totalWeight - a.totalWeight);

  // Deduplicar conservando orden
  const seen = new Set<string>();
  const result: string[] = [];
  for (const g of groups) {
    if (!seen.has(g.representative)) {
      seen.add(g.representative);
      result.push(g.representative);
    }
  }

  return result;
}

/* ─────────────────────────────────────────────────────────────────────── */
/* Public API                                                               */
/* ─────────────────────────────────────────────────────────────────────── */

export interface OcrCandidate {
  code: string;
  confidence: number; // 0-100
  source: "ocr" | "confusion" | "db";
}

export interface OcrResult {
  /** Candidato principal (más probable) */
  primaryCode: string;
  /** Lista de candidatos ordenados por probabilidad (incluye el principal) */
  candidates: OcrCandidate[];
  /** Porcentaje de confianza del candidato principal */
  confidence: number;
  /** URL de la imagen preprocesada para mostrar al usuario */
  previewUrl: string;
  /** Texto bruto de Tesseract (para debug) */
  rawText: string;
}

/** Limpia un texto OCR: solo A-Z, 0-9 y guión, sin guiones al inicio/fin */
export function cleanCodeText(rawText: string): string {
  if (!rawText) return "";
  return rawText
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .replace(/^-+|-+$/g, "")
    .trim();
}

/**
 * Ejecuta el pipeline OCR multi-pass completo sobre el recorte capturado:
 *
 * 1. Genera N variantes preprocesadas del mismo recorte.
 * 2. Corre Tesseract en cada variante en paralelo.
 * 3. Aplica votación ponderada por confianza para obtener el mejor resultado.
 * 4. Genera variantes por corrección de confusiones (O↔0, I↔1, etc.).
 * 5. Devuelve una lista de candidatos ordenados para que el usuario elija.
 */
export async function recognizeCodeFromCanvas(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  crop: { x: number; y: number; width: number; height: number },
  previewUrl: string
): Promise<OcrResult> {
  const worker = await getOcrWorker();

  // 1. Generar variantes de preprocesamiento
  const variants = generateVariants(source, crop);

  // 2. Correr Tesseract en paralelo sobre todas las variantes
  const recognitions = await Promise.allSettled(
    variants.map((v) => worker.recognize(v.canvas))
  );

  // 3. Recoger resultados válidos
  const rawResults: Array<{ text: string; confidence: number }> = [];
  for (const r of recognitions) {
    if (r.status === "fulfilled") {
      const text = cleanCodeText(r.value.data.text || "");
      const conf = Math.round(r.value.data.confidence || 0);
      if (text.length >= 2) {
        rawResults.push({ text, confidence: conf });
      }
    }
  }

  // 4. Votar el mejor resultado
  const voted = voteResults(rawResults);
  const primaryCode = voted[0] ?? "";
  const primaryConf = rawResults.find((r) => r.text === primaryCode)?.confidence ?? 0;

  // 5. Construir lista de candidatos OCR
  const ocrCandidates: OcrCandidate[] = voted.slice(0, 3).map((code, idx) => ({
    code,
    confidence: idx === 0 ? primaryConf : Math.max(primaryConf - (idx + 1) * 12, 5),
    source: "ocr" as const,
  }));

  // 6. Agregar variantes por confusión si aportan algo nuevo
  const confusionSet = new Set(ocrCandidates.map((c) => c.code));
  if (primaryCode) {
    for (const variant of generateConfusionVariants(primaryCode)) {
      if (!confusionSet.has(variant) && ocrCandidates.length < 5) {
        confusionSet.add(variant);
        ocrCandidates.push({ code: variant, confidence: Math.max(primaryConf - 15, 5), source: "confusion" });
      }
    }
  }

  return {
    primaryCode,
    candidates: ocrCandidates,
    confidence: primaryConf,
    previewUrl,
    rawText: rawResults.map((r) => r.text).join(" | "),
  };
}

// ── Compatibilidad legacy (usado en preprocessRoi de CameraViewfinder) ──
export function preprocessRoi(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  crop: { x: number; y: number; width: number; height: number }
): { canvas: HTMLCanvasElement; dataUrl: string } {
  const variants = generateVariants(source, crop);
  const first = variants[0];
  return { canvas: first.canvas, dataUrl: first.dataUrl };
}
