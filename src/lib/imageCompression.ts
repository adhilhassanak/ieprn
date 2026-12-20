/**
 * Client-side image compression utility to minimize Supabase Storage usage.
 * Compresses images using HTML5 Canvas (WebP/JPEG) down toward targetKb.
 */

export interface CompressOptions {
  targetKb?: number;
  maxWidth?: number;
  maxHeight?: number;
  onProgress?: (status: string) => void;
}

export async function compressImageFile(
  file: File,
  options: CompressOptions = {}
): Promise<File> {
  if (!file.type.startsWith("image/")) return file;

  const targetKb = options.targetKb ?? 1;
  const maxBytes = targetKb * 1024;
  let maxW = options.maxWidth ?? (targetKb <= 2 ? 320 : 1024);
  let maxH = options.maxHeight ?? (targetKb <= 2 ? 320 : 1024);

  options.onProgress?.(`Compressing ${file.name}...`);

  try {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("Failed to read image"));
      reader.readAsDataURL(file);
    });

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Failed to load image"));
      el.src = dataUrl;
    });

    let bestBlob: Blob | null = null;

    // Step down dimensions and quality until we hit targetKb or minimum readable size
    for (let scaleStep = 0; scaleStep < 4; scaleStep++) {
      const ratio = Math.min(maxW / img.width, maxH / img.height, 1);
      const w = Math.max(48, Math.round(img.width * ratio));
      const h = Math.max(48, Math.round(img.height * ratio));

      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) break;

      ctx.drawImage(img, 0, 0, w, h);

      for (const quality of [0.65, 0.45, 0.28, 0.15]) {
        const blob = await new Promise<Blob | null>((res) =>
          canvas.toBlob((b) => res(b), "image/webp", quality)
        );
        if (blob) {
          bestBlob = blob;
          if (blob.size <= maxBytes) {
            const baseName = file.name.replace(/\.[^.]+$/, "");
            return new File([blob], `${baseName}.webp`, { type: "image/webp" });
          }
        }
      }

      maxW = Math.max(64, Math.round(maxW * 0.6));
      maxH = Math.max(64, Math.round(maxH * 0.6));
    }

    if (bestBlob && bestBlob.size < file.size) {
      const baseName = file.name.replace(/\.[^.]+$/, "");
      return new File([bestBlob], `${baseName}.webp`, { type: "image/webp" });
    }
    return file;
  } catch {
    return file;
  }
}
