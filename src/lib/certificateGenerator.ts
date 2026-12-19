import { jsPDF } from "jspdf";
import QRCode from "qrcode";

// ============================================================================
// IEPRN — CERTIFICATE GENERATOR (A4 LANDSCAPE | PDF + PNG)
// ============================================================================

export interface CertificateThemeConfig {
  primaryColor: string;
  darkColor: string;
  accentColor: string;
  borderColor: string;
  paperBgColor: string;
  orgLabel: string;
  titleText: string;
  subtitleText: string;
  recognitionText: string;
  appreciationText: string;
}

export interface CertificateSignatureSlot {
  name: string;
  role: string;
  imageSrc?: string | null;
}

export type CertificateRecipientCategory = "participant" | "volunteer" | "winner";
export type CertificateKind = "participation" | "appreciation";

export interface CertificateAttendee {
  id: string;
  fullName: string;
  email: string;
  certificateId?: string;
  category?: CertificateRecipientCategory;
  certificateType?: CertificateKind;
  winnerPosition?: string;
  included: boolean;
}

export interface CertificateRenderOptions {
  eventName: string;
  community: string;
  eventDate: string | null | undefined;
  eventPlace?: string | null;
  includeDate?: boolean;
  attendee: CertificateAttendee;
  theme: CertificateThemeConfig;
  signatures: CertificateSignatureSlot[];
  crestLogoUrl?: string | null;
  communityLogoUrl?: string | null;
}

export interface GeneratedCertificate {
  certificateId: string;
  pngDataUrl: string;
  pdfBlob: Blob;
  filename: string;
}

export const CERTIFICATE_THEME_PRESETS = {
  evergreen: {
    label: "Evergreen (IIC)",
    primaryColor: "#146b43",
    darkColor: "#0c472c",
    accentColor: "#1ea362",
    borderColor: "#14804d",
    paperBgColor: "#fafbf4",
  },
  gold: {
    label: "Royal Brass (E-Cell)",
    primaryColor: "#8f5908",
    darkColor: "#573504",
    accentColor: "#cf8715",
    borderColor: "#a86b0c",
    paperBgColor: "#fdfbf4",
  },
  violet: {
    label: "Academic Violet (ED)",
    primaryColor: "#5b21b6",
    darkColor: "#3b0f7a",
    accentColor: "#7c3aed",
    borderColor: "#6d28d9",
    paperBgColor: "#faf9fe",
  },
  navy: {
    label: "Classic Navy",
    primaryColor: "#1e3a8a",
    darkColor: "#13255c",
    accentColor: "#2563eb",
    borderColor: "#1d4ed8",
    paperBgColor: "#f9fbff",
  },
} as const;

export type CertificatePresetKey = keyof typeof CERTIFICATE_THEME_PRESETS;

export const DEFAULT_CERTIFICATE_THEME: CertificateThemeConfig = {
  primaryColor: CERTIFICATE_THEME_PRESETS.evergreen.primaryColor,
  darkColor: CERTIFICATE_THEME_PRESETS.evergreen.darkColor,
  accentColor: CERTIFICATE_THEME_PRESETS.evergreen.accentColor,
  borderColor: CERTIFICATE_THEME_PRESETS.evergreen.borderColor,
  paperBgColor: CERTIFICATE_THEME_PRESETS.evergreen.paperBgColor,
  orgLabel: "IEPRN | COLLEGE OF ENGINEERING PERUMON",
  titleText: "CERTIFICATE OF PARTICIPATION",
  subtitleText: "THIS CERTIFICATE IS PROUDLY PRESENTED TO",
  recognitionText: "IN RECOGNITION OF THEIR ACTIVE PARTICIPATION IN",
  appreciationText:
    "With appreciation for their enthusiasm, learning, and contribution to the campus innovation & entrepreneurship community.",
};

export function formatCertificateFilename(
  attendeeName: string,
  certificateId: string,
  ext: "pdf" | "png" = "pdf"
): string {
  const cleanName = (attendeeName || "PARTICIPANT")
    .trim()
    .replace(/[<>:"/\\|?*]/g, "")
    .replace(/\s+/g, "_")
    .toUpperCase();
  const cleanId = (certificateId || "CERT").trim();
  return `${cleanName}_IEPRN_${cleanId}.${ext}`;
}

export function buildCertificateId(attendeeId: string, index?: number): string {
  const suffix = attendeeId
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 6)
    .toUpperCase();
  const num = typeof index === "number" ? `-${String(index + 1).padStart(3, "0")}` : "";
  return `IEPRN-CERT-${suffix || "MEMBER"}${num}`;
}

export function formatCertificateDate(dateString: string | null | undefined): string {
  if (!dateString || !String(dateString).trim()) return "Date TBA";
  const raw = String(dateString).trim();
  const isoDayMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  try {
    const date = isoDayMatch
      ? new Date(Number(isoDayMatch[1]), Number(isoDayMatch[2]) - 1, Number(isoDayMatch[3]))
      : new Date(raw);
    if (Number.isNaN(date.getTime())) return raw;
    return new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(date);
  } catch {
    return raw;
  }
}

function buildOrgDetailsLine(
  community: string,
  formattedDate: string,
  eventPlace?: string | null,
  includeDate = true
): string {
  const cleanPlace = (eventPlace || "").trim();
  const placeClause = cleanPlace ? `, held at ${cleanPlace}` : "";
  const dateClause = includeDate ? `, conducted on ${formattedDate}` : "";
  return `Organized by ${community || "IEprn"}, College of Engineering Perumon${placeClause}${dateClause}.`;
}

export function resolveCertificateCopy(
  attendee: CertificateAttendee,
  theme: CertificateThemeConfig
): {
  titleText: string;
  recognitionText: string;
  sidebarLabel: string | null;
  sidebarValue: string | null;
} {
  const category: CertificateRecipientCategory = attendee.category ?? "participant";
  const defaultKind: CertificateKind =
    category === "participant" ? "participation" : "appreciation";
  const kind: CertificateKind = attendee.certificateType ?? defaultKind;
  const pos = (attendee.winnerPosition || "").trim();

  let titleText = theme.titleText;
  if (attendee.certificateType) {
    titleText =
      kind === "appreciation"
        ? "CERTIFICATE OF APPRECIATION"
        : "CERTIFICATE OF PARTICIPATION";
  } else if (category !== "participant") {
    titleText = "CERTIFICATE OF APPRECIATION";
  }

  let recognitionText = theme.recognitionText;
  let sidebarLabel: string | null = null;
  let sidebarValue: string | null = null;

  if (category === "winner") {
    if (pos) {
      const upperPos = pos.toUpperCase();
      const hasWord = /(PLACE|PRIZE|POSITION|WINNER|RUNNER)/i.test(upperPos);
      recognitionText = hasWord
        ? `FOR SECURING ${upperPos} IN`
        : `FOR SECURING ${upperPos} POSITION IN`;
      sidebarLabel = "ACHIEVEMENT";
      sidebarValue = upperPos;
    } else {
      recognitionText =
        kind === "appreciation"
          ? "IN APPRECIATION OF THEIR WINNING PERFORMANCE IN"
          : "IN RECOGNITION OF THEIR ACHIEVEMENT IN";
      sidebarLabel = "RECOGNITION";
      sidebarValue = "WINNER";
    }
  } else if (category === "volunteer") {
    recognitionText =
      kind === "appreciation"
        ? "IN SINCERE APPRECIATION OF THEIR VOLUNTEERING CONTRIBUTION IN"
        : "IN RECOGNITION OF THEIR ACTIVE VOLUNTEERING IN";
    sidebarLabel = "ROLE";
    sidebarValue = "VOLUNTEER";
  } else if (kind === "appreciation") {
    recognitionText = "IN SINCERE APPRECIATION OF THEIR ACTIVE CONTRIBUTION IN";
  }

  return { titleText, recognitionText, sidebarLabel, sidebarValue };
}

// ============================================================================
// GEOMETRY & COLOR HELPERS (A4 LANDSCAPE 297 x 210 mm)
// ============================================================================

const PAGE_W = 297;
const PAGE_H = 210;
const CANVAS_SCALE = 10;

const SX = PAGE_W / 1536;
const SY = PAGE_H / 1024;
const SU = (SX + SY) / 2;
const sx = (v: number) => v * SX;
const sy = (v: number) => v * SY;
const su = (v: number) => v * SU;

const BORDER_BLACK = "#191919";
const DARK_TEXT = "#2D3C34";
const SUB_TEXT = "#4A5B52";
const MUTED_TEXT = "#6A7A71";
const WHITE = "#FFFFFF";

const SIDEBAR_X = 0;
const SIDEBAR_W = sx(320); // ~61.88mm
const SIDEBAR_RIGHT = SIDEBAR_W;
const SIDEBAR_CENTER_X = SIDEBAR_W / 2;

const MAIN_LEFT = 98;
const MAIN_RIGHT = 266;
const MAIN_CONTENT_W = MAIN_RIGHT - MAIN_LEFT; // 168mm
const MAIN_CENTER_X = 182;

interface ResolvedTheme extends CertificateThemeConfig {
  primaryRgb: [number, number, number];
  darkRgb: [number, number, number];
  accentRgb: [number, number, number];
  borderRgb: [number, number, number];
  paperRgb: [number, number, number];
  panelTexPrimaryRgb: [number, number, number];
  panelTexSecondaryRgb: [number, number, number];
  sidebarLabelRgb: [number, number, number];
  sidebarMutedRgb: [number, number, number];
  sidebarLabelHex: string;
  sidebarMutedHex: string;
}

function parseHexRgb(
  hex: string | undefined,
  fallback: [number, number, number]
): [number, number, number] {
  if (!hex || typeof hex !== "string") return fallback;
  const clean = hex.trim().replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function rgbToHex(rgb: [number, number, number]): string {
  return (
    "#" +
    rgb.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("")
  );
}

function resolveTheme(input?: Partial<CertificateThemeConfig> | null): ResolvedTheme {
  const merged = { ...DEFAULT_CERTIFICATE_THEME, ...(input || {}) };
  const primaryRgb = parseHexRgb(merged.primaryColor, [20, 107, 67]);
  const darkRgb = parseHexRgb(merged.darkColor, [12, 71, 44]);
  const accentRgb = parseHexRgb(merged.accentColor, [30, 163, 98]);
  const borderRgb = parseHexRgb(merged.borderColor, [20, 128, 77]);
  const paperRgb = parseHexRgb(merged.paperBgColor, [250, 251, 244]);

  const panelMid = mixRgb(primaryRgb, darkRgb, 0.35);
  const panelTexPrimaryRgb = mixRgb(panelMid, accentRgb, 0.16);
  const panelTexSecondaryRgb = mixRgb(panelMid, accentRgb, 0.13);
  const sidebarLabelRgb = mixRgb(accentRgb, [255, 255, 255], 0.65);
  const sidebarMutedRgb = mixRgb(accentRgb, [255, 255, 255], 0.78);

  return {
    ...merged,
    primaryColor: rgbToHex(primaryRgb),
    darkColor: rgbToHex(darkRgb),
    accentColor: rgbToHex(accentRgb),
    borderColor: rgbToHex(borderRgb),
    paperBgColor: rgbToHex(paperRgb),
    primaryRgb,
    darkRgb,
    accentRgb,
    borderRgb,
    paperRgb,
    panelTexPrimaryRgb,
    panelTexSecondaryRgb,
    sidebarLabelRgb,
    sidebarMutedRgb,
    sidebarLabelHex: rgbToHex(sidebarLabelRgb),
    sidebarMutedHex: rgbToHex(sidebarMutedRgb),
  };
}

// ============================================================================
// IMAGE & SIGNATURE HELPERS
// ============================================================================

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Unable to load image"));
    img.src = src;
  });
}

function containSize(srcW: number, srcH: number, targetW: number, targetH: number) {
  if (!srcW || !srcH) return { width: targetW, height: targetH };
  const scale = Math.min(targetW / srcW, targetH / srcH);
  return { width: srcW * scale, height: srcH * scale };
}

const transparentLogoCache = new Map<string, string>();

async function prepareTransparentLogo(src?: string | null): Promise<string | null> {
  if (!src) return null;
  if (typeof document === "undefined") return src;
  const cached = transparentLogoCache.get(src);
  if (cached) return cached;

  try {
    const img = await loadImage(src);
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return src;
    ctx.drawImage(img, 0, 0);

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;

    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC - minC;

      if (minC > 238 && sat < 20) {
        data[i + 3] = 0;
      } else if (minC > 215 && sat < 24) {
        const factor = Math.max(0, Math.min(1, (242 - minC) / 27));
        data[i + 3] = Math.round(data[i + 3] * factor);
      }
    }

    ctx.putImageData(imageData, 0, 0);
    const out = canvas.toDataURL("image/png");
    transparentLogoCache.set(src, out);
    return out;
  } catch {
    return src;
  }
}

export async function prepareSignature(src?: string | null): Promise<string | null> {
  if (!src) return null;
  try {
    const img = await loadImage(src);
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return src;
    ctx.drawImage(img, 0, 0);

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;

    let minX = canvas.width;
    let minY = canvas.height;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const i = (y * canvas.width + x) * 4;
        if (data[i + 3] === 0) continue;

        const brightness = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        if (brightness > 245) {
          data[i + 3] = 0;
          continue;
        }

        const opacity = Math.max(0, Math.min(1, (245 - brightness) / 180));
        data[i + 3] = Math.round(data[i + 3] * opacity);
        data[i] = 22;
        data[i + 1] = 35;
        data[i + 2] = 48;

        if (data[i + 3] > 10) {
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
        }
      }
    }

    ctx.putImageData(imageData, 0, 0);
    if (maxX < minX || maxY < minY) return src;

    const padding = Math.max(4, Math.round(Math.min(canvas.width, canvas.height) * 0.04));
    const cropX = Math.max(0, minX - padding);
    const cropY = Math.max(0, minY - padding);
    const cropW = Math.min(canvas.width - cropX, maxX - minX + padding * 2);
    const cropH = Math.min(canvas.height - cropY, maxY - minY + padding * 2);

    const out = document.createElement("canvas");
    out.width = cropW;
    out.height = cropH;
    const outCtx = out.getContext("2d");
    if (!outCtx) return src;
    outCtx.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
    return out.toDataURL("image/png");
  } catch {
    return src;
  }
}

async function addPdfImage(
  doc: jsPDF,
  src: string,
  x: number,
  y: number,
  w: number,
  h: number
) {
  try {
    const img = await loadImage(src);
    const size = containSize(img.naturalWidth || img.width, img.naturalHeight || img.height, w, h);
    doc.addImage(src, "PNG", x + (w - size.width) / 2, y + (h - size.height) / 2, size.width, size.height);
  } catch {
    // skip broken/cors-blocked image gracefully
  }
}

function drawCanvasImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const size = containSize(img.naturalWidth || img.width, img.naturalHeight || img.height, w, h);
  ctx.drawImage(img, x + (w - size.width) / 2, y + (h - size.height) / 2, size.width, size.height);
}

// ============================================================================
// PDF RENDERING
// ============================================================================

function fitPdfText(doc: jsPDF, text: string, maxW: number, startSize: number, minSize: number) {
  let size = startSize;
  doc.setFontSize(size);
  while (doc.getTextWidth(text) > maxW && size > minSize) {
    size -= 0.5;
    doc.setFontSize(size);
  }
  return size;
}

function drawPdfPolyline(doc: jsPDF, pts: [number, number][]) {
  const deltas: [number, number][] = [];
  for (let i = 1; i < pts.length; i++) {
    deltas.push([pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]]);
  }
  doc.lines(deltas, pts[0][0], pts[0][1], [1, 1], "S", false);
}

function drawPdfDiamond(doc: jsPDF, cx: number, cy: number, r: number, style: "F" | "S" | "FD") {
  doc.lines(
    [
      [r, r],
      [-r, r],
      [-r, -r],
    ],
    cx,
    cy - r,
    [1, 1],
    style,
    true
  );
}

function drawPdfLogoBlock(
  doc: jsPDF,
  x: number,
  y: number,
  scaleFactor: number,
  isBlack: boolean,
  theme: ResolvedTheme
) {
  const w = su(60) * scaleFactor;
  const h = su(55) * scaleFactor;
  const rx = su(11) * scaleFactor;

  if (isBlack) doc.setFillColor(25, 25, 25);
  else doc.setFillColor(...theme.accentRgb);
  doc.roundedRect(x, y, w, h, rx, rx, "F");

  doc.setFillColor(...theme.paperRgb);
  doc.circle(x + su(29) * scaleFactor, y + su(20) * scaleFactor, su(7) * scaleFactor, "F");
}

function drawPdfLogoDiamond(
  doc: jsPDF,
  cx: number,
  cy: number,
  scaleFactor: number,
  theme: ResolvedTheme
) {
  doc.setFillColor(...theme.paperRgb);
  doc.setDrawColor(...theme.accentRgb);
  doc.setLineWidth(su(7) * scaleFactor);
  doc.setLineJoin("miter");
  drawPdfDiamond(doc, cx, cy, su(26) * scaleFactor, "FD");
}

function drawPdfFrame(doc: jsPDF, theme: ResolvedTheme) {
  doc.setFillColor(...theme.paperRgb);
  doc.rect(0, 0, PAGE_W, PAGE_H, "F");

  // Left gradient panel
  const strips = 24;
  const stripW = SIDEBAR_W / strips;
  for (let i = 0; i < strips; i++) {
    const t = i / (strips - 1);
    const [r, g, b] = mixRgb(theme.primaryRgb, theme.darkRgb, t);
    doc.setFillColor(r, g, b);
    doc.rect(i * stripW, 0, stripW + 0.15, PAGE_H, "F");
  }

  // Geometric chevron pattern on left panel
  doc.setDrawColor(...theme.panelTexPrimaryRgb);
  doc.setLineWidth(su(13));
  doc.setLineCap("butt");
  doc.setLineJoin("miter");
  drawPdfPolyline(doc, [
    [0, sy(190)],
    [sx(70), sy(190)],
    [sx(115), sy(235)],
    [sx(70), sy(280)],
    [0, sy(280)],
  ]);
  drawPdfPolyline(doc, [
    [0, sy(325)],
    [sx(70), sy(325)],
    [sx(115), sy(370)],
    [sx(70), sy(415)],
    [0, sy(415)],
  ]);
  drawPdfPolyline(doc, [
    [0, sy(255)],
    [sx(70), sy(255)],
    [sx(110), sy(295)],
    [sx(70), sy(335)],
    [0, sy(335)],
  ]);

  doc.setDrawColor(...theme.panelTexSecondaryRgb);
  doc.setLineWidth(su(12));
  drawPdfPolyline(doc, [
    [sx(55), sy(267)],
    [sx(110), sy(322)],
    [sx(55), sy(377)],
    [0, sy(322)],
  ]);

  // Vertical crisp separation line
  doc.setDrawColor(235, 245, 240);
  doc.setLineWidth(su(3));
  doc.line(SIDEBAR_RIGHT, 0, SIDEBAR_RIGHT, PAGE_H);

  // Double Borders
  doc.setLineJoin("miter");
  doc.setLineCap("butt");

  doc.setDrawColor(...theme.borderRgb);
  doc.setLineWidth(su(3));
  drawPdfPolyline(doc, [
    [sx(349), sy(37)],
    [sx(1343), sy(37)],
    [sx(1384), sy(77)],
    [sx(1416), sy(77)],
  ]);
  doc.setDrawColor(25, 25, 25);
  doc.setLineWidth(su(2));
  drawPdfPolyline(doc, [
    [sx(349), sy(49)],
    [sx(1338), sy(49)],
    [sx(1377), sy(87)],
    [sx(1416), sy(87)],
  ]);

  doc.setDrawColor(...theme.borderRgb);
  doc.setLineWidth(su(3));
  drawPdfPolyline(doc, [
    [sx(1497), sy(146)],
    [sx(1516), sy(165)],
    [sx(1516), sy(925)],
    [sx(1472), sy(969)],
    [sx(545), sy(969)],
  ]);
  doc.setDrawColor(25, 25, 25);
  doc.setLineWidth(su(2));
  drawPdfPolyline(doc, [
    [sx(1509), sy(148)],
    [sx(1524), sy(164)],
    [sx(1524), sy(931)],
    [sx(1478), sy(977)],
    [sx(545), sy(977)],
  ]);

  doc.setDrawColor(...theme.borderRgb);
  doc.setLineWidth(su(3));
  drawPdfPolyline(doc, [
    [sx(349), sy(980)],
    [sx(523), sy(980)],
    [sx(545), sy(969)],
  ]);
  doc.setDrawColor(25, 25, 25);
  doc.setLineWidth(su(2));
  drawPdfPolyline(doc, [
    [sx(349), sy(990)],
    [sx(520), sy(990)],
    [sx(545), sy(977)],
  ]);

  // Top-right geometric blocks
  drawPdfLogoBlock(doc, sx(1386), sy(9), 1, false, theme);
  drawPdfLogoBlock(doc, sx(1386 + 71), sy(9), 1, true, theme);
  drawPdfLogoBlock(doc, sx(1386 + 75), sy(9 + 77), 1, true, theme);
  drawPdfLogoDiamond(doc, sx(1386 + 60), sy(9 + 60), 1, theme);

  // Right side decorative diamonds
  doc.setFillColor(...theme.accentRgb);
  drawPdfDiamond(doc, sx(1509), sy(359), su(13), "F");
  doc.setDrawColor(...theme.accentRgb);
  doc.setLineWidth(su(6));
  drawPdfDiamond(doc, sx(1509), sy(407), su(17), "S");
  doc.setFillColor(25, 25, 25);
  drawPdfDiamond(doc, sx(1509), sy(454), su(22 / Math.SQRT2), "F");

  // Bottom-left geometric blocks
  const blX = sx(350);
  const blY = sy(825);
  const blS = 0.65;
  drawPdfLogoBlock(doc, blX, blY, blS, false, theme);
  drawPdfLogoBlock(doc, blX + sx(72 * blS), blY + sy(24 * blS), blS, false, theme);
  drawPdfLogoDiamond(doc, blX + sx(66 * blS), blY + sy(65 * blS), blS, theme);
  drawPdfLogoBlock(doc, blX, blY + sy(98 * blS), blS, true, theme);
  drawPdfLogoBlock(doc, blX + sx(89 * blS), blY + sy(102 * blS), blS, true, theme);

  // Bottom-right squares
  doc.setFillColor(...theme.primaryRgb);
  doc.roundedRect(sx(1388), sy(944), su(19), su(19), su(3), su(3), "F");
  doc.roundedRect(sx(1417), sy(944), su(19), su(19), su(3), su(3), "F");
}

async function drawPdfCertificatePage(
  doc: jsPDF,
  opts: CertificateRenderOptions,
  theme: ResolvedTheme,
  certId: string,
  formattedDate: string,
  qrDataUrl: string,
  crestLogoSrc: string | null,
  communityLogoSrc: string | null,
  preparedSignatures: (string | null)[]
) {
  drawPdfFrame(doc, theme);

  // Header logos
  const logoH = 20;
  if (crestLogoSrc && communityLogoSrc) {
    await addPdfImage(doc, crestLogoSrc, MAIN_CENTER_X - 32, 13, 26, logoH);
    await addPdfImage(doc, communityLogoSrc, MAIN_CENTER_X + 6, 13, 30, logoH);
  } else if (crestLogoSrc) {
    await addPdfImage(doc, crestLogoSrc, MAIN_CENTER_X - 15, 13, 30, logoH);
  } else if (communityLogoSrc) {
    await addPdfImage(doc, communityLogoSrc, MAIN_CENTER_X - 15, 13, 30, logoH);
  } else {
    // Crisp monogram emblem when no image uploaded
    doc.setFillColor(...theme.primaryRgb);
    doc.roundedRect(MAIN_CENTER_X - 11, 14, 22, 18, 3, 3, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(255, 255, 255);
    doc.text((opts.community || "IE").slice(0, 6).toUpperCase(), MAIN_CENTER_X, 24.5, { align: "center" });
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...theme.primaryRgb);
  doc.text(theme.orgLabel.toUpperCase(), MAIN_CENTER_X, 39.5, { align: "center" });

  doc.setDrawColor(...theme.borderRgb);
  doc.setLineWidth(0.55);
  doc.line(MAIN_LEFT, 44, MAIN_RIGHT, 44);
  doc.setFillColor(...theme.accentRgb);
  doc.circle(MAIN_CENTER_X, 44, 1.3, "F");

  // Sidebar
  const textX = SIDEBAR_X + 7.2;
  const textW = SIDEBAR_W - 14.4;
  const showDate = opts.includeDate !== false;

  if (showDate) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.2);
    doc.setTextColor(...theme.sidebarLabelRgb);
    doc.text("EVENT DATE", textX, 30);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(255, 255, 255);
    doc.text(doc.splitTextToSize(formattedDate, textW), textX, 36.5);
  }

  const certIdLabelY = showDate ? 53 : 30;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.2);
  doc.setTextColor(...theme.sidebarLabelRgb);
  doc.text("CERTIFICATE ID", textX, certIdLabelY);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.2);
  doc.setTextColor(255, 255, 255);
  doc.text(doc.splitTextToSize(certId, textW), textX, certIdLabelY + 6.5);

  if (qrDataUrl) {
    const cardW = 42;
    const cardH = 47;
    const cardX = SIDEBAR_CENTER_X - cardW / 2;
    const cardY = 80;
    const qrSize = 32;

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...theme.accentRgb);
    doc.setLineWidth(0.55);
    doc.roundedRect(cardX, cardY, cardW, cardH, 3.0, 3.0, "FD");
    doc.addImage(qrDataUrl, "PNG", SIDEBAR_CENTER_X - qrSize / 2, cardY + 3.8, qrSize, qrSize);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(...theme.primaryRgb);
    doc.text("SCAN TO VERIFY", SIDEBAR_CENTER_X, cardY + 42.2, { align: "center" });
  }

  const resolvedCopy = resolveCertificateCopy(opts.attendee, theme);

  if (resolvedCopy.sidebarLabel && resolvedCopy.sidebarValue) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.0);
    doc.setTextColor(...theme.sidebarLabelRgb);
    doc.text(resolvedCopy.sidebarLabel, SIDEBAR_CENTER_X, 143, { align: "center" });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.2);
    doc.setTextColor(255, 255, 255);
    const badgeLines = doc.splitTextToSize(resolvedCopy.sidebarValue, textW);
    doc.text(badgeLines, SIDEBAR_CENTER_X, 149.5, { align: "center" });
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  doc.text(`IEPRN · ${opts.community || "CEP"}`.toUpperCase(), SIDEBAR_CENTER_X, 186, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.2);
  doc.setTextColor(...theme.sidebarMutedRgb);
  doc.text("College of Engineering Perumon", SIDEBAR_CENTER_X, 191.5, { align: "center" });

  // Main Content
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...theme.primaryRgb);
  fitPdfText(doc, resolvedCopy.titleText, MAIN_CONTENT_W, 25, 15);
  doc.text(resolvedCopy.titleText, MAIN_CENTER_X, 59.5, { align: "center" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(106, 122, 113);
  doc.text(theme.subtitleText, MAIN_CENTER_X, 70, { align: "center" });

  const displayName = opts.attendee.fullName.trim().toUpperCase();
  doc.setFont("times", "bold");
  doc.setTextColor(...theme.darkRgb);
  fitPdfText(doc, displayName, MAIN_CONTENT_W, 28, 15);
  doc.text(displayName, MAIN_CENTER_X, 85.5, { align: "center" });

  doc.setDrawColor(...theme.accentRgb);
  doc.setLineWidth(0.85);
  doc.line(MAIN_CENTER_X - 34, 90.5, MAIN_CENTER_X + 34, 90.5);

  doc.setFont("helvetica", "bold");
  doc.setTextColor(45, 60, 52);
  fitPdfText(doc, resolvedCopy.recognitionText, MAIN_CONTENT_W, 10.8, 7.8);
  doc.text(resolvedCopy.recognitionText, MAIN_CENTER_X, 100.5, { align: "center" });

  doc.setFont("helvetica", "bold");
  doc.setTextColor(...theme.primaryRgb);
  fitPdfText(doc, opts.eventName, MAIN_CONTENT_W, 18.5, 12);
  const eventLines = doc.splitTextToSize(opts.eventName, MAIN_CONTENT_W);
  doc.text(eventLines, MAIN_CENTER_X, 111, { align: "center", lineHeightFactor: 1.25 });

  const eventBottom = 111 + eventLines.length * 7.0;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.8);
  doc.setTextColor(74, 91, 82);
  const orgSentence = buildOrgDetailsLine(
    opts.community || "IEprn",
    formattedDate,
    opts.eventPlace,
    opts.includeDate !== false
  );
  const orgLines = doc.splitTextToSize(orgSentence, 166);
  const orgY = Math.min(127.5, eventBottom + 2.5);
  doc.text(orgLines, MAIN_CENTER_X, orgY, { align: "center", lineHeightFactor: 1.35 });

  const orgBottom = orgY + orgLines.length * 5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.2);
  doc.setTextColor(106, 122, 113);
  const appLines = doc.splitTextToSize(theme.appreciationText, 164);
  doc.text(appLines, MAIN_CENTER_X, Math.min(138.5, orgBottom + 3.2), {
    align: "center",
    lineHeightFactor: 1.35,
  });

  // 4 Signature Blocks (evenly balanced)
  const activeSigs = opts.signatures.slice(0, 4);
  const centers =
    activeSigs.length === 1
      ? [MAIN_CENTER_X]
      : activeSigs.length === 2
      ? [MAIN_CENTER_X - 42, MAIN_CENTER_X + 42]
      : activeSigs.length === 3
      ? [MAIN_CENTER_X - 54, MAIN_CENTER_X, MAIN_CENTER_X + 54]
      : [110.5, 158.0, 205.5, 253.0];

  const imageY = 149.5;
  const imageH = 12.7;
  const lineY = 163.5;

  for (let i = 0; i < activeSigs.length; i++) {
    const sig = activeSigs[i];
    const center = centers[i];
    const sigSrc = preparedSignatures[i];
    if (sigSrc) {
      await addPdfImage(doc, sigSrc, center - 19, imageY, 38, imageH);
    }

    doc.setDrawColor(122, 138, 128);
    doc.setLineWidth(0.28);
    doc.line(center - 19.5, lineY, center + 19.5, lineY);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.6);
    doc.setTextColor(25, 25, 25);
    fitPdfText(doc, sig.name || "Signatory", 39, 7.6, 5.2);
    doc.text(sig.name || "Signatory", center, 168.5, { align: "center" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.4);
    doc.setTextColor(106, 122, 113);
    fitPdfText(doc, sig.role || "", 39, 6.4, 4.6);
    doc.text(sig.role || "", center, 173.0, { align: "center" });
  }

  doc.setDrawColor(...theme.borderRgb);
  doc.setLineWidth(0.5);
  doc.line(MAIN_LEFT, 181.5, MAIN_RIGHT, 181.5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.2);
  doc.setTextColor(106, 122, 113);
  doc.text(`IEprn · ${opts.community || "CEP"} • College of Engineering Perumon`, MAIN_CENTER_X, 187.5, {
    align: "center",
  });
}

// ============================================================================
// CANVAS (PNG) RENDERING
// ============================================================================

function drawCanvasPolyline(ctx: CanvasRenderingContext2D, pts: [number, number][]) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();
}

function drawCanvasDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  fillStyle?: string,
  strokeStyle?: string,
  lineWidth?: number
) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r, cy);
  ctx.closePath();
  if (fillStyle) {
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }
  if (strokeStyle && lineWidth) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function drawCanvasLogoBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scaleFactor: number,
  isBlack: boolean,
  theme: ResolvedTheme
) {
  const w = su(60) * scaleFactor;
  const h = su(55) * scaleFactor;
  const rx = su(11) * scaleFactor;
  ctx.fillStyle = isBlack ? BORDER_BLACK : theme.accentColor;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, rx);
  ctx.fill();

  ctx.fillStyle = theme.paperBgColor;
  ctx.beginPath();
  ctx.arc(x + su(29) * scaleFactor, y + su(20) * scaleFactor, su(7) * scaleFactor, 0, Math.PI * 2);
  ctx.fill();
}

function drawCanvasLogoDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scaleFactor: number,
  theme: ResolvedTheme
) {
  drawCanvasDiamond(ctx, cx, cy, su(26) * scaleFactor, theme.paperBgColor, theme.accentColor, su(7) * scaleFactor);
}

function canvasFitFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  initialSize: number,
  minimumSize: number,
  family = "Inter, sans-serif",
  weight = "bold"
) {
  let size = initialSize;
  while (size > minimumSize) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 0.2;
  }
  ctx.font = `${weight} ${size}px ${family}`;
}

function canvasWrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

async function generateCertificatePng(params: {
  opts: CertificateRenderOptions;
  theme: ResolvedTheme;
  certId: string;
  formattedDate: string;
  qrDataUrl: string;
  crestLogoSrc: string | null;
  communityLogoSrc: string | null;
  preparedSignatures: (string | null)[];
}): Promise<string> {
  const { opts, theme, certId, formattedDate, qrDataUrl, crestLogoSrc, communityLogoSrc, preparedSignatures } = params;

  const canvas = document.createElement("canvas");
  canvas.width = PAGE_W * CANVAS_SCALE;
  canvas.height = PAGE_H * CANVAS_SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");

  ctx.scale(CANVAS_SCALE, CANVAS_SCALE);

  // Paper background
  ctx.fillStyle = theme.paperBgColor;
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  // Left gradient panel
  const panelGrad = ctx.createLinearGradient(0, 0, SIDEBAR_W, 0);
  panelGrad.addColorStop(0, theme.primaryColor);
  panelGrad.addColorStop(1, theme.darkColor);
  ctx.fillStyle = panelGrad;
  ctx.fillRect(0, 0, SIDEBAR_W, PAGE_H);

  // Geometric pattern
  ctx.save();
  ctx.strokeStyle = theme.accentColor;
  ctx.globalAlpha = 0.16;
  ctx.lineWidth = su(13);
  ctx.lineCap = "butt";
  ctx.lineJoin = "miter";
  drawCanvasPolyline(ctx, [
    [0, sy(190)],
    [sx(70), sy(190)],
    [sx(115), sy(235)],
    [sx(70), sy(280)],
    [0, sy(280)],
  ]);
  drawCanvasPolyline(ctx, [
    [0, sy(325)],
    [sx(70), sy(325)],
    [sx(115), sy(370)],
    [sx(70), sy(415)],
    [0, sy(415)],
  ]);
  drawCanvasPolyline(ctx, [
    [0, sy(255)],
    [sx(70), sy(255)],
    [sx(110), sy(295)],
    [sx(70), sy(335)],
    [0, sy(335)],
  ]);
  ctx.globalAlpha = 0.13;
  ctx.lineWidth = su(12);
  drawCanvasPolyline(ctx, [
    [sx(55), sy(267)],
    [sx(110), sy(322)],
    [sx(55), sy(377)],
    [0, sy(322)],
  ]);
  ctx.restore();

  // Vertical crisp separation line
  ctx.save();
  ctx.strokeStyle = WHITE;
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = su(3);
  ctx.beginPath();
  ctx.moveTo(SIDEBAR_RIGHT, 0);
  ctx.lineTo(SIDEBAR_RIGHT, PAGE_H);
  ctx.stroke();
  ctx.restore();

  // Double Borders
  ctx.lineJoin = "miter";
  ctx.lineCap = "butt";
  ctx.strokeStyle = theme.borderColor;
  ctx.lineWidth = su(3);
  drawCanvasPolyline(ctx, [
    [sx(349), sy(37)],
    [sx(1343), sy(37)],
    [sx(1384), sy(77)],
    [sx(1416), sy(77)],
  ]);
  ctx.strokeStyle = BORDER_BLACK;
  ctx.lineWidth = su(2);
  drawCanvasPolyline(ctx, [
    [sx(349), sy(49)],
    [sx(1338), sy(49)],
    [sx(1377), sy(87)],
    [sx(1416), sy(87)],
  ]);

  ctx.strokeStyle = theme.borderColor;
  ctx.lineWidth = su(3);
  drawCanvasPolyline(ctx, [
    [sx(1497), sy(146)],
    [sx(1516), sy(165)],
    [sx(1516), sy(925)],
    [sx(1472), sy(969)],
    [sx(545), sy(969)],
  ]);
  ctx.strokeStyle = BORDER_BLACK;
  ctx.lineWidth = su(2);
  drawCanvasPolyline(ctx, [
    [sx(1509), sy(148)],
    [sx(1524), sy(164)],
    [sx(1524), sy(931)],
    [sx(1478), sy(977)],
    [sx(545), sy(977)],
  ]);

  ctx.strokeStyle = theme.borderColor;
  ctx.lineWidth = su(3);
  drawCanvasPolyline(ctx, [
    [sx(349), sy(980)],
    [sx(523), sy(980)],
    [sx(545), sy(969)],
  ]);
  ctx.strokeStyle = BORDER_BLACK;
  ctx.lineWidth = su(2);
  drawCanvasPolyline(ctx, [
    [sx(349), sy(990)],
    [sx(520), sy(990)],
    [sx(545), sy(977)],
  ]);

  // Top-right blocks
  drawCanvasLogoBlock(ctx, sx(1386), sy(9), 1, false, theme);
  drawCanvasLogoBlock(ctx, sx(1386 + 71), sy(9), 1, true, theme);
  drawCanvasLogoBlock(ctx, sx(1386 + 75), sy(9 + 77), 1, true, theme);
  drawCanvasLogoDiamond(ctx, sx(1386 + 60), sy(9 + 60), 1, theme);

  // Right decorative diamonds
  drawCanvasDiamond(ctx, sx(1509), sy(359), su(13), theme.accentColor);
  drawCanvasDiamond(ctx, sx(1509), sy(407), su(17), undefined, theme.accentColor, su(6));
  ctx.save();
  ctx.translate(sx(1509), sy(454));
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = BORDER_BLACK;
  const sqSide = su(22);
  ctx.beginPath();
  ctx.roundRect(-sqSide / 2, -sqSide / 2, sqSide, sqSide, su(3));
  ctx.fill();
  ctx.restore();

  // Bottom-left blocks
  const blX = sx(350);
  const blY = sy(825);
  const blS = 0.65;
  drawCanvasLogoBlock(ctx, blX, blY, blS, false, theme);
  drawCanvasLogoBlock(ctx, blX + sx(72 * blS), blY + sy(24 * blS), blS, false, theme);
  drawCanvasLogoDiamond(ctx, blX + sx(66 * blS), blY + sy(65 * blS), blS, theme);
  drawCanvasLogoBlock(ctx, blX, blY + sy(98 * blS), blS, true, theme);
  drawCanvasLogoBlock(ctx, blX + sx(89 * blS), blY + sy(102 * blS), blS, true, theme);

  // Bottom-right squares
  ctx.fillStyle = theme.primaryColor;
  ctx.beginPath();
  ctx.roundRect(sx(1388), sy(944), su(19), su(19), su(3));
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(sx(1417), sy(944), su(19), su(19), su(3));
  ctx.fill();

  // Header Logos
  const logoH = 20;
  if (crestLogoSrc && communityLogoSrc) {
    try {
      const [cImg, mImg] = await Promise.all([loadImage(crestLogoSrc), loadImage(communityLogoSrc)]);
      drawCanvasImage(ctx, cImg, MAIN_CENTER_X - 32, 13, 26, logoH);
      drawCanvasImage(ctx, mImg, MAIN_CENTER_X + 6, 13, 30, logoH);
    } catch {
      // ignore load failure
    }
  } else if (crestLogoSrc || communityLogoSrc) {
    try {
      const img = await loadImage((crestLogoSrc || communityLogoSrc)!);
      drawCanvasImage(ctx, img, MAIN_CENTER_X - 15, 13, 30, logoH);
    } catch {
      // ignore load failure
    }
  } else {
    ctx.fillStyle = theme.primaryColor;
    ctx.beginPath();
    ctx.roundRect(MAIN_CENTER_X - 11, 14, 22, 18, 3);
    ctx.fill();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = WHITE;
    ctx.font = "800 3.5px Inter, sans-serif";
    ctx.fillText((opts.community || "IE").slice(0, 6).toUpperCase(), MAIN_CENTER_X, 23);
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = theme.primaryColor;
  ctx.font = "800 3.15px Inter, sans-serif";
  ctx.fillText(theme.orgLabel.toUpperCase(), MAIN_CENTER_X, 39.5);

  ctx.strokeStyle = theme.borderColor;
  ctx.lineWidth = 0.55;
  ctx.beginPath();
  ctx.moveTo(MAIN_LEFT, 44);
  ctx.lineTo(MAIN_RIGHT, 44);
  ctx.stroke();

  ctx.fillStyle = theme.accentColor;
  ctx.beginPath();
  ctx.arc(MAIN_CENTER_X, 44, 1.3, 0, Math.PI * 2);
  ctx.fill();

  // Sidebar content
  const textX = SIDEBAR_X + 7.2;
  const textW = SIDEBAR_W - 14.4;
  const showDate = opts.includeDate !== false;
  ctx.textAlign = "left";

  if (showDate) {
    ctx.fillStyle = theme.sidebarLabelHex;
    ctx.font = "700 2.9px Inter, sans-serif";
    ctx.fillText("EVENT DATE", textX, 30);

    ctx.fillStyle = WHITE;
    ctx.font = "400 3.35px Inter, sans-serif";
    canvasWrap(ctx, formattedDate, textW).forEach((line, i) => {
      ctx.fillText(line, textX, 36.5 + i * 4.2);
    });
  }

  const certIdLabelY = showDate ? 53 : 30;
  ctx.fillStyle = theme.sidebarLabelHex;
  ctx.font = "700 2.9px Inter, sans-serif";
  ctx.fillText("CERTIFICATE ID", textX, certIdLabelY);

  ctx.fillStyle = WHITE;
  ctx.font = "700 2.9px Inter, sans-serif";
  canvasWrap(ctx, certId, textW).forEach((line, i) => {
    ctx.fillText(line, textX, certIdLabelY + 6.5 + i * 4.0);
  });

  if (qrDataUrl) {
    try {
      const qr = await loadImage(qrDataUrl);
      const cardW = 42;
      const cardH = 47;
      const cardX = SIDEBAR_CENTER_X - cardW / 2;
      const cardY = 80;
      const qrSize = 32;

      ctx.fillStyle = WHITE;
      ctx.strokeStyle = theme.accentColor;
      ctx.lineWidth = 0.55;
      ctx.beginPath();
      ctx.roundRect(cardX, cardY, cardW, cardH, 3.0);
      ctx.fill();
      ctx.stroke();

      ctx.drawImage(qr, SIDEBAR_CENTER_X - qrSize / 2, cardY + 3.8, qrSize, qrSize);
      ctx.textAlign = "center";
      ctx.fillStyle = theme.primaryColor;
      ctx.font = "700 2.7px Inter, sans-serif";
      ctx.fillText("SCAN TO VERIFY", SIDEBAR_CENTER_X, cardY + 42.2);
    } catch {
      // ignore QR draw error
    }
  }

  const resolvedCopy = resolveCertificateCopy(opts.attendee, theme);

  if (resolvedCopy.sidebarLabel && resolvedCopy.sidebarValue) {
    ctx.textAlign = "center";
    ctx.fillStyle = theme.sidebarLabelHex;
    ctx.font = "700 2.8px Inter, sans-serif";
    ctx.fillText(resolvedCopy.sidebarLabel, SIDEBAR_CENTER_X, 143);

    ctx.fillStyle = WHITE;
    canvasFitFont(ctx, resolvedCopy.sidebarValue, textW, 3.25, 2.2, "Inter, sans-serif", "700");
    canvasWrap(ctx, resolvedCopy.sidebarValue, textW).forEach((line, i) => {
      ctx.fillText(line, SIDEBAR_CENTER_X, 149.5 + i * 4.0);
    });
  }

  ctx.textAlign = "center";
  ctx.fillStyle = WHITE;
  ctx.font = "700 3.1px Inter, sans-serif";
  ctx.fillText(`IEPRN · ${opts.community || "CEP"}`.toUpperCase(), SIDEBAR_CENTER_X, 186);

  ctx.fillStyle = theme.sidebarMutedHex;
  ctx.font = "400 2.54px Inter, sans-serif";
  ctx.fillText("College of Engineering Perumon", SIDEBAR_CENTER_X, 191.5);

  // Main certificate text
  ctx.textAlign = "center";
  ctx.fillStyle = theme.primaryColor;
  canvasFitFont(ctx, resolvedCopy.titleText, MAIN_CONTENT_W, 8.8, 5.4, "Inter, sans-serif", "800");
  ctx.fillText(resolvedCopy.titleText, MAIN_CENTER_X, 59.5);

  ctx.fillStyle = MUTED_TEXT;
  ctx.font = "700 3.35px Inter, sans-serif";
  ctx.fillText(theme.subtitleText, MAIN_CENTER_X, 70);

  const displayName = opts.attendee.fullName.trim().toUpperCase();
  ctx.fillStyle = theme.darkColor;
  canvasFitFont(ctx, displayName, MAIN_CONTENT_W, 9.5, 5.3, "Georgia, Times New Roman, serif", "700");
  ctx.fillText(displayName, MAIN_CENTER_X, 85.5);

  ctx.strokeStyle = theme.accentColor;
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(MAIN_CENTER_X - 34, 90.5);
  ctx.lineTo(MAIN_CENTER_X + 34, 90.5);
  ctx.stroke();

  ctx.fillStyle = DARK_TEXT;
  canvasFitFont(ctx, resolvedCopy.recognitionText, MAIN_CONTENT_W, 3.85, 2.75, "Inter, sans-serif", "700");
  ctx.fillText(resolvedCopy.recognitionText, MAIN_CENTER_X, 100.5);

  ctx.fillStyle = theme.primaryColor;
  canvasFitFont(ctx, opts.eventName, MAIN_CONTENT_W, 6.5, 4.2, "Inter, sans-serif", "800");
  const eventLines = canvasWrap(ctx, opts.eventName, MAIN_CONTENT_W);
  const eventY = 111;
  eventLines.forEach((line, i) => ctx.fillText(line, MAIN_CENTER_X, eventY + i * 7.0));

  const eventBottom = eventY + eventLines.length * 7.0;
  ctx.fillStyle = SUB_TEXT;
  ctx.font = "700 3.45px Inter, sans-serif";
  const orgSentence = buildOrgDetailsLine(
    opts.community || "IEprn",
    formattedDate,
    opts.eventPlace,
    opts.includeDate !== false
  );
  const orgLines = canvasWrap(ctx, orgSentence, 166);
  const orgY = Math.min(127.5, eventBottom + 2.5);
  orgLines.forEach((line, i) => ctx.fillText(line, MAIN_CENTER_X, orgY + i * 5));

  const orgBottom = orgY + orgLines.length * 5;
  ctx.fillStyle = MUTED_TEXT;
  ctx.font = "400 3.25px Inter, sans-serif";
  const appLines = canvasWrap(ctx, theme.appreciationText, 164);
  const appY = Math.min(138.5, orgBottom + 3.2);
  appLines.forEach((line, i) => ctx.fillText(line, MAIN_CENTER_X, appY + i * 4.6));

  // Signatures
  const activeSigs = opts.signatures.slice(0, 4);
  const centers =
    activeSigs.length === 1
      ? [MAIN_CENTER_X]
      : activeSigs.length === 2
      ? [MAIN_CENTER_X - 42, MAIN_CENTER_X + 42]
      : activeSigs.length === 3
      ? [MAIN_CENTER_X - 54, MAIN_CENTER_X, MAIN_CENTER_X + 54]
      : [110.5, 158.0, 205.5, 253.0];

  const imageY = 149.5;
  const imageH = 12.7;
  const lineY = 163.5;

  for (let i = 0; i < activeSigs.length; i++) {
    const sig = activeSigs[i];
    const center = centers[i];
    const sigSrc = preparedSignatures[i];
    if (sigSrc) {
      try {
        const img = await loadImage(sigSrc);
        drawCanvasImage(ctx, img, center - 19, imageY, 38, imageH);
      } catch {
        // skip
      }
    }

    ctx.strokeStyle = "#7A8A80";
    ctx.lineWidth = 0.28;
    ctx.beginPath();
    ctx.moveTo(center - 19.5, lineY);
    ctx.lineTo(center + 19.5, lineY);
    ctx.stroke();

    ctx.fillStyle = BORDER_BLACK;
    canvasFitFont(ctx, sig.name || "Signatory", 39, 2.75, 1.9, "Inter, sans-serif", "700");
    ctx.fillText(sig.name || "Signatory", center, 168.5);

    ctx.fillStyle = MUTED_TEXT;
    canvasFitFont(ctx, sig.role || "", 39, 2.3, 1.7, "Inter, sans-serif", "400");
    ctx.fillText(sig.role || "", center, 173.0);
  }

  ctx.strokeStyle = theme.borderColor;
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(MAIN_LEFT, 181.5);
  ctx.lineTo(MAIN_RIGHT, 181.5);
  ctx.stroke();

  ctx.fillStyle = MUTED_TEXT;
  ctx.font = "400 2.54px Inter, sans-serif";
  ctx.fillText(`IEprn · ${opts.community || "CEP"} • College of Engineering Perumon`, MAIN_CENTER_X, 187.5);

  return canvas.toDataURL("image/png");
}

async function createQrDataUrl(
  certId: string,
  opts: CertificateRenderOptions,
  formattedDate: string,
  darkColor: string
): Promise<string> {
  const baseUrl =
    typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : "https://ieprn.co.in";
  const payload =
    `${baseUrl}/?cert=${encodeURIComponent(certId)}` +
    `&name=${encodeURIComponent(opts.attendee.fullName)}` +
    `&event=${encodeURIComponent(opts.eventName)}` +
    `&date=${encodeURIComponent(formattedDate)}`;

  try {
    return await QRCode.toDataURL(payload, {
      width: 600,
      margin: 2,
      color: { dark: darkColor, light: "#ffffff" },
      errorCorrectionLevel: "M",
    });
  } catch {
    return "";
  }
}

export async function generateAttendeeCertificate(
  opts: CertificateRenderOptions
): Promise<GeneratedCertificate> {
  const theme = resolveTheme(opts.theme);
  const certId = opts.attendee.certificateId?.trim() || buildCertificateId(opts.attendee.id);
  const formattedDate = formatCertificateDate(opts.eventDate);

  const [qrDataUrl, crestLogoSrc, communityLogoSrc, preparedSignatures] = await Promise.all([
    createQrDataUrl(certId, opts, formattedDate, theme.darkColor),
    prepareTransparentLogo(opts.crestLogoUrl),
    prepareTransparentLogo(opts.communityLogoUrl),
    Promise.all(opts.signatures.slice(0, 4).map((s) => prepareSignature(s.imageSrc))),
  ]);

  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a4",
    compress: true,
  });

  await drawPdfCertificatePage(
    doc,
    opts,
    theme,
    certId,
    formattedDate,
    qrDataUrl,
    crestLogoSrc,
    communityLogoSrc,
    preparedSignatures
  );

  const pdfBlob = doc.output("blob");
  const pngDataUrl = await generateCertificatePng({
    opts,
    theme,
    certId,
    formattedDate,
    qrDataUrl,
    crestLogoSrc,
    communityLogoSrc,
    preparedSignatures,
  });

  return {
    certificateId: certId,
    pngDataUrl,
    pdfBlob,
    filename: formatCertificateFilename(opts.attendee.fullName, certId, "pdf"),
  };
}

export async function generateBatchCertificatesPdf(
  baseOpts: Omit<CertificateRenderOptions, "attendee">,
  attendees: CertificateAttendee[],
  onProgress?: (current: number, total: number, name: string) => void
): Promise<Blob> {
  const included = attendees.filter((a) => a.included);
  if (included.length === 0) throw new Error("No included participants to export.");

  const theme = resolveTheme(baseOpts.theme);
  const formattedDate = formatCertificateDate(baseOpts.eventDate);

  const [crestLogoSrc, communityLogoSrc, preparedSignatures] = await Promise.all([
    prepareTransparentLogo(baseOpts.crestLogoUrl),
    prepareTransparentLogo(baseOpts.communityLogoUrl),
    Promise.all(baseOpts.signatures.slice(0, 4).map((s) => prepareSignature(s.imageSrc))),
  ]);

  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a4",
    compress: true,
  });

  for (let i = 0; i < included.length; i++) {
    const attendee = included[i];
    onProgress?.(i + 1, included.length, attendee.fullName);
    if (i > 0) doc.addPage();

    const fullOpts: CertificateRenderOptions = { ...baseOpts, attendee };
    const certId = attendee.certificateId?.trim() || buildCertificateId(attendee.id, i);
    const qrDataUrl = await createQrDataUrl(certId, fullOpts, formattedDate, theme.darkColor);

    await drawPdfCertificatePage(
      doc,
      fullOpts,
      theme,
      certId,
      formattedDate,
      qrDataUrl,
      crestLogoSrc,
      communityLogoSrc,
      preparedSignatures
    );
  }

  return doc.output("blob");
}

