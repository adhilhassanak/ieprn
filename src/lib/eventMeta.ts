import type { DutyLeaveStudent } from "@/lib/dutyLeave";

export const DUTY_LEAVE_META_ID = "__duty_leave__";
export const PAYMENT_META_ID = "__payment__";
export const PAYMENT_SCREENSHOT_KEY = "payment_screenshot";

export interface DutyLeaveDbSnapshot {
  eventTitle: string;
  eventDate: string;
  subject: string;
  period: string;
  coordinatorName: string;
  students: DutyLeaveStudent[];
  updatedAt?: string;
}

export interface EventPaymentConfig {
  isPaid: boolean;
  fee: string;
  qrUrl: string | null;
  upiId?: string | null;
}

export function isMetaQuestion(q: any): boolean {
  return Boolean(q && typeof q === "object" && typeof q.id === "string" && q.id.startsWith("__"));
}

export function filterUserQuestions<T = any>(raw: unknown): T[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((q) => !isMetaQuestion(q)) as T[];
}

export function isImageOrUrlValue(value: unknown): value is string {
  if (typeof value !== "string") return false;
  return /^(https?:\/\/|data:image\/)/i.test(value.trim());
}

export function extractDutyLeaveSnapshot(raw: unknown): DutyLeaveDbSnapshot | null {
  if (!Array.isArray(raw)) return null;
  const entry = raw.find((q: any) => q && typeof q === "object" && q.id === DUTY_LEAVE_META_ID);
  if (!entry || typeof entry !== "object" || !entry.data || typeof entry.data !== "object") {
    return null;
  }
  return entry.data as DutyLeaveDbSnapshot;
}

export function mergeDutyLeaveSnapshot(
  raw: unknown,
  snapshot: DutyLeaveDbSnapshot | null
): any[] {
  const existing = Array.isArray(raw) ? raw : [];
  const filtered = existing.filter(
    (q: any) => !(q && typeof q === "object" && q.id === DUTY_LEAVE_META_ID)
  );
  if (!snapshot) return filtered;
  return [
    ...filtered,
    {
      id: DUTY_LEAVE_META_ID,
      label: DUTY_LEAVE_META_ID,
      type: "meta",
      options: [],
      required: false,
      data: snapshot,
    },
  ];
}

export function extractPaymentConfig(raw: unknown): EventPaymentConfig | null {
  if (!Array.isArray(raw)) return null;
  const entry = raw.find((q: any) => q && typeof q === "object" && q.id === PAYMENT_META_ID);
  if (!entry || typeof entry !== "object" || !entry.data || typeof entry.data !== "object") {
    return null;
  }
  const d = entry.data as Partial<EventPaymentConfig>;
  return {
    isPaid: Boolean(d.isPaid),
    fee: String(d.fee ?? "").trim(),
    qrUrl: typeof d.qrUrl === "string" && d.qrUrl.trim() ? d.qrUrl.trim() : null,
    upiId: typeof d.upiId === "string" && d.upiId.trim() ? d.upiId.trim() : null,
  };
}

export function mergePaymentConfig(
  raw: unknown,
  config: EventPaymentConfig | null
): any[] {
  const existing = Array.isArray(raw) ? raw : [];
  const filtered = existing.filter(
    (q: any) => !(q && typeof q === "object" && q.id === PAYMENT_META_ID)
  );
  if (!config || !config.isPaid) return filtered;
  return [
    ...filtered,
    {
      id: PAYMENT_META_ID,
      label: PAYMENT_META_ID,
      type: "meta",
      options: [],
      required: false,
      data: {
        isPaid: true,
        fee: config.fee.trim().replace(/^₹\s*/, ""),
        qrUrl: config.qrUrl || null,
        upiId: config.upiId?.trim() || null,
      },
    },
  ];
}
