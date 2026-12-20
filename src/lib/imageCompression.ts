/**
 * Client-side image compression utility to minimize Supabase Storage usage
 * while preserving maximum visual sharpness and readability (e.g., payment screenshots).
 */

export interface CompressOptions {
  targetKb?: number;
  maxWidth?: number;
  maxHeight?: number;
  minDimension?: number;
  onProgress?: (status: string) => void;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Compresses an image client-side down toward `targetKb` while selecting the
 * highest resolution and quality that fits inside the byte budget.
 */
export async function compressImageFile(
  file: File,
  options: CompressOptions = {}
): Promise<File> {
  if (!file.type.startsWith("image/")) return file;

  const targetKb = options.targetKb ?? 10;
  const maxBytes = Math.max(512, targetKb * 1024);

  // If the file is already small enough and already webp/jpeg, keep it untouched
  if (file.size <= maxBytes && (file.type === "image/webp" || file.type === "image/jpeg")) {
    return file;
  }

  let maxW =
    options.maxWidth ??
    (targetKb <= 2 ? 320 : targetKb <= 15 ? 960 : targetKb <= 120 ? 1280 : 1600);
  let maxH =
    options.maxHeight ??
    (targetKb <= 2 ? 320 : targetKb <= 15 ? 960 : targetKb <= 120 ? 1280 : 1600);
  const minDim = options.minDimension ?? (targetKb <= 2 ? 48 : targetKb <= 15 ? 160 : 240);

  options.onProgress?.(`Compressing ${file.name} to ≤${targetKb} KB...`);

  try {
    const dataUrl = await fileToDataUrl(file);

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Failed to load image"));
      el.src = dataUrl;
    });

    const qualities =
      targetKb >= 100
        ? [0.9, 0.82, 0.72, 0.62, 0.5, 0.38]
        : [0.85, 0.72, 0.6, 0.48, 0.36, 0.26, 0.18];

    const mimeCandidates = ["image/webp", "image/jpeg"];
    let smallestBlob: Blob | null = null;
    let smallestExt = "webp";
    let smallestMime = "image/webp";

    const maxSteps = 7;
    for (let step = 0; step < maxSteps; step++) {
      const ratio = Math.min(maxW / img.width, maxH / img.height, 1);
      const w = Math.max(48, Math.round(img.width * ratio));
      const h = Math.max(48, Math.round(img.height * ratio));

      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) break;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);

      for (const mime of mimeCandidates) {
        const ext = mime === "image/webp" ? "webp" : "jpg";
        for (const quality of qualities) {
          const blob = await canvasToBlob(canvas, mime, quality);
          if (!blob) continue;

          if (!smallestBlob || blob.size < smallestBlob.size) {
            smallestBlob = blob;
            smallestExt = ext;
            smallestMime = mime;
          }

          if (blob.size <= maxBytes) {
            const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
            return new File([blob], `${baseName}.${ext}`, { type: mime });
          }
        }
      }

      if (w <= minDim && h <= minDim) break;
      const nextW = Math.round(maxW * 0.78);
      const nextH = Math.round(maxH * 0.78);
      maxW = Math.max(minDim, nextW);
      maxH = Math.max(minDim, nextH);
    }

    if (smallestBlob && smallestBlob.size < file.size) {
      const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
      return new File([smallestBlob], `${baseName}.${smallestExt}`, { type: smallestMime });
    }
    return file;
  } catch {
    return file;
  }
}
