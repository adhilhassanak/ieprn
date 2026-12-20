import { describe, it, expect } from "vitest";
import {
  DUTY_LEAVE_META_ID,
  extractDutyLeaveSnapshot,
  extractPaymentConfig,
  filterUserQuestions,
  isImageOrUrlValue,
  isMetaQuestion,
  mergeDutyLeaveSnapshot,
  mergePaymentConfig,
} from "@/lib/eventMeta";
import { formatFileSize } from "@/lib/imageCompression";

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

  it("merges and extracts paid event config without affecting user questions or duty leave meta", () => {
    const raw = [{ id: "q1", label: "T-Shirt Size", type: "short", options: [], required: false }];
    const withDl = mergeDutyLeaveSnapshot(raw, {
      eventTitle: "Hackathon",
      eventDate: "20/12/2026",
      subject: "CS",
      period: "Full Day",
      coordinatorName: "Lead",
      students: [],
    });
    const merged = mergePaymentConfig(withDl, {
      isPaid: true,
      fee: "₹150",
      qrUrl: "https://example.com/qr.webp",
      upiId: "cep@okaxis",
    });

    expect(filterUserQuestions(merged)).toHaveLength(1);
    expect(extractDutyLeaveSnapshot(merged)?.period).toBe("Full Day");
    const pay = extractPaymentConfig(merged);
    expect(pay).toEqual({
      isPaid: true,
      fee: "150",
      qrUrl: "https://example.com/qr.webp",
      upiId: "cep@okaxis",
    });

    const cleared = mergePaymentConfig(merged, null);
    expect(extractPaymentConfig(cleared)).toBeNull();
    expect(extractDutyLeaveSnapshot(cleared)?.period).toBe("Full Day");
    expect(filterUserQuestions(cleared)).toHaveLength(1);
  });

  it("detects both http URLs and base64 image data URLs and formats sizes", () => {
    expect(isImageOrUrlValue("https://example.com/ss.webp")).toBe(true);
    expect(isImageOrUrlValue("data:image/webp;base64,UklGR")).toBe(true);
    expect(isImageOrUrlValue("plain text")).toBe(false);
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(10240)).toBe("10.0 KB");
  });
});

