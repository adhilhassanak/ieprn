import { supabase } from "@/integrations/supabase/client";

const PROMOTION_STORAGE_KEY = "ieprn_semester_promotion_even_v1";

const SEMESTER_MAP: Record<string, string> = {
  s1: "S2",
  "1": "S2",
  s3: "S4",
  "3": "S4",
  s5: "S6",
  "5": "S6",
};

export function promoteSemesterValue(sem: string | null | undefined): string {
  const raw = (sem ?? "").trim();
  if (!raw) return "";
  const mapped = SEMESTER_MAP[raw.toLowerCase()];
  return mapped ?? raw;
}

export async function runAutomaticSemesterPromotion(
  userId?: string,
  canBulkUpdate?: boolean
): Promise<void> {
  if (typeof window === "undefined") return;
  const doneKey = canBulkUpdate ? `${PROMOTION_STORAGE_KEY}_bulk` : `${PROMOTION_STORAGE_KEY}_${userId || "anon"}`;
  try {
    if (localStorage.getItem(doneKey) === "1") return;
  } catch {
    // ignore storage errors
  }

  const pairs: Array<{ from: string[]; to: string }> = [
    { from: ["S1", "s1", "1"], to: "S2" },
    { from: ["S3", "s3", "3"], to: "S4" },
    { from: ["S5", "s5", "5"], to: "S6" },
  ];

  try {
    if (canBulkUpdate) {
      for (const { from, to } of pairs) {
        await supabase.from("profiles").update({ semester: to }).in("semester", from);
        await supabase.from("event_participants").update({ semester: to }).in("semester", from);
      }
    } else if (userId) {
      for (const { from, to } of pairs) {
        await supabase.from("profiles").update({ semester: to }).eq("user_id", userId).in("semester", from);
      }
    }
    try {
      localStorage.setItem(doneKey, "1");
    } catch {
      // ignore
    }
  } catch {
    // silent fallback
  }
}
