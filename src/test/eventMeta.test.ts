import { describe, it, expect } from "vitest";
import {
  DUTY_LEAVE_META_ID,
  extractDutyLeaveSnapshot,
  filterUserQuestions,
  isMetaQuestion,
  mergeDutyLeaveSnapshot,
} from "@/lib/eventMeta";

describe("eventMeta helpers", () => {
  it("filters meta questions while preserving user registration questions", () => {
    const raw = [
      { id: "q1", label: "Department", type: "short", options: [], required: true },
      { id: DUTY_LEAVE_META_ID, label: DUTY_LEAVE_META_ID, type: "meta", options: [], required: false, data: { period: "Period 1-4" } },
    ];

    expect(isMetaQuestion(raw[0])).toBe(false);
    expect(isMetaQuestion(raw[1])).toBe(true);

    const userOnly = filterUserQuestions(raw);
    expect(userOnly).toHaveLength(1);
    expect(userOnly[0].id).toBe("q1");
  });

  it("merges and extracts Duty Leave snapshot without losing user questions", () => {
    const raw = [{ id: "q1", label: "Roll No", type: "short", options: [], required: false }];
    const merged = mergeDutyLeaveSnapshot(raw, {
      eventTitle: "Workshop",
      eventDate: "19/12/2026",
      subject: "CS",
      period: "Period 1–4",
      coordinatorName: "Lead",
      students: [],
    });

    expect(filterUserQuestions(merged)).toHaveLength(1);
    const extracted = extractDutyLeaveSnapshot(merged);
    expect(extracted?.period).toBe("Period 1–4");
    expect(extracted?.subject).toBe("CS");

    const cleared = mergeDutyLeaveSnapshot(merged, null);
    expect(extractDutyLeaveSnapshot(cleared)).toBeNull();
    expect(filterUserQuestions(cleared)).toHaveLength(1);
  });
});

