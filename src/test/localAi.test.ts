import { describe, it, expect, beforeEach } from "vitest";
import {
  clearSavedGeminiKey,
  getSavedGeminiKey,
  normalizeGeminiContents,
  replyBuiltInInstant,
  setSavedGeminiKey,
  type AssistantContextData,
} from "@/lib/localAi";

const sampleContext: AssistantContextData = {
  events: [
    {
      name: "Ideathon 2026",
      community: "IIC",
      event_date: "2099-03-15",
      event_time: "10:00 AM",
      venue: "Main Auditorium",
      slug: "ideathon-2026",
      description: "24-hour campus innovation challenge.",
      registration_open: true,
      status: "published",
    },
  ],
  instructions:
    "Faculty coordinator approves fund letters before Principal.\n\n---\n\nStudents need attendance marked Present for Duty Leave.",
  requestTemplates: "",
  principal: { name: "Dr Bejoy Abraham", designation: "Principal" },
  faculty: [{ name: "Ms Beenu Mary", designation: "Faculty Coordinator", department: "EEE" }],
  execom: [{ full_name: "Abiya Daniel", community: "IIC", current_position: "Lead" }],
};

describe("localAi assistant helpers", () => {
  beforeEach(() => {
    clearSavedGeminiKey();
  });

  it("stores and clears the user's personal Gmail Gemini key in localStorage", () => {
    expect(getSavedGeminiKey()).toBe("");
    setSavedGeminiKey("AIzaTestKey123");
    expect(getSavedGeminiKey()).toBe("AIzaTestKey123");
    clearSavedGeminiKey();
    expect(getSavedGeminiKey()).toBe("");
  });

  it("normalizes Gemini conversation history into alternating user/model turns", () => {
    const turns = normalizeGeminiContents([
      { role: "assistant", content: "Welcome!" },
      { role: "user", content: "Hi" },
      { role: "user", content: "Who is Principal?" },
      { role: "assistant", content: "Dr Bejoy Abraham" },
    ]);
    expect(turns).toHaveLength(2);
    expect(turns[0].role).toBe("user");
    expect(turns[0].parts[0].text).toContain("Hi\n\nWho is Principal?");
    expect(turns[1].role).toBe("model");
  });

  it("drafts downloadable formal request letters with Principal & event details", () => {
    const reply = replyBuiltInInstant(
      "Write a venue permission request to the Principal for Ideathon 2026",
      sampleContext,
      "/dashboard"
    );
    expect(reply).toContain("<<<REQUEST");
    expect(reply).toContain("REQUEST>>>");
    expect(reply).toContain("Ideathon 2026");
    expect(reply).toContain("Main Auditorium");
    expect(reply).toContain("Dr Bejoy Abraham");
  });

  it("answers leadership, upcoming event, and promo caption queries", () => {
    const eventsReply = replyBuiltInInstant("What events are upcoming?", sampleContext, "/");
    expect(eventsReply).toContain("Ideathon 2026");

    const leaderReply = replyBuiltInInstant("Who is the Principal?", sampleContext, "/");
    expect(leaderReply).toContain("Dr Bejoy Abraham");

    const captionReply = replyBuiltInInstant("Give me an Instagram caption for Ideathon 2026", sampleContext, "/");
    expect(captionReply).toContain("Ideathon 2026");
    expect(captionReply).toContain("Main Auditorium");
  });
});
