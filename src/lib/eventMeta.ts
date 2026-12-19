import type { DutyLeaveStudent } from "@/lib/dutyLeave";

export const DUTY_LEAVE_META_ID = "__duty_leave__";

export interface DutyLeaveDbSnapshot {
  eventTitle: string;
  eventDate: string;
  subject: string;
  period: string;
  coordinatorName: string;
  students: DutyLeaveStudent[];
  updatedAt?: string;
}

export function isMetaQuestion(q: any): boolean {
  return Boolean(q && typeof q === "object" && typeof q.id === "string" && q.id.startsWith("__"));
}

export function filterUserQuestions<T = any>(raw: unknown): T[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((q) => !isMetaQuestion(q)) as T[];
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

