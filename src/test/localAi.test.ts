import { describe, it, expect, beforeEach } from "vitest";
import {
  clearAiConfig,
  findMatchingEvents,
  getSavedAiConfig,
  normalizeGeminiContents,
  parseAdminTraining,
  replyBuiltInInstant,
  saveAiConfig,
  type AssistantContextData,
} from "@/lib/localAi";

const GUIDELINES_BLOCK = `1. Keep official documents clean, minimal, and professional.
2. Use proper alignment, spacing, margins, headings, and readable fonts.
3. Avoid unnecessary decorations, excessive colors, large logos, and crowded layouts.
4. Leave sufficient blank space wherever a person must fill in information by hand.
5. Do not fill every blank space with unnecessary text.
6. Use tables when they make information easier to read or record.
7. Keep the document suitable for printing and official college use.
8. Do not use Markdown bold symbols such as ** around text in final plain-text documents.
9. For doubts, explanations, and instructions, answer in numbered steps.
10. Prepare one document at a time.`;

const sampleContext: AssistantContextData = {
  events: [
    {
      id: "ev-1",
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
    {
      id: "ev-2-uuid",
      name: "FIGMA WORKSHOP",
      community: "FOSS Club",
      event_date: "2099-04-10",
      event_time: "2:00 PM",
      venue: "CSE Lab",
      slug: null,
      description: "Hands-on UI/UX session.",
      registration_open: true,
      status: "published",
    },
  ],
  instructions: `Principal's name is Dr Bejoy Abraham. Faculty coordinator is Ms Beenu Mary.\n\n---\n\nStudents need attendance marked Present for Duty Leave.`,
  requestTemplates: GUIDELINES_BLOCK,
  principal: { name: "Dr Bejoy Abraham", designation: "Principal" },
  faculty: [{ name: "Ms Beenu Mary", designation: "Faculty Coordinator", department: "EEE" }],
  execom: [{ full_name: "Abiya Daniel", community: "IIC", current_position: "Lead" }],
  calendar: [],
};

describe("localAi assistant helpers", () => {
  beforeEach(() => {
    clearAiConfig();
  });

  it("persists optional Gmail Gemini and ChatGPT account preferences", () => {
    expect(getSavedAiConfig().provider).toBe("auto");
    saveAiConfig({
      provider: "openai",
      email: "student@gmail.com",
      geminiKey: "",
      openaiKey: "sk-test-123",
    });
    const saved = getSavedAiConfig();
    expect(saved.provider).toBe("openai");
    expect(saved.email).toBe("student@gmail.com");
    expect(saved.openaiKey).toBe("sk-test-123");
    clearAiConfig();
    expect(getSavedAiConfig().provider).toBe("auto");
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

  it("separates admin numbered guidelines from actual sample letters", () => {
    const parsed = parseAdminTraining(sampleContext.instructions, sampleContext.requestTemplates);
    expect(parsed.letterTemplates).toHaveLength(0);
    expect(parsed.factsAndRules.length).toBeGreaterThanOrEqual(2);
    expect(parsed.customPrincipalName).toBe("Dr Bejoy Abraham");
    expect(parsed.customFacultyCoordinator).toBe("Ms Beenu Mary");
  });

  it("generates an actual venue permission letter instead of echoing numbered guidelines", () => {
    const res = replyBuiltInInstant(
      "Write a venue permission request to the Principal",
      sampleContext,
      "/dashboard"
    );
    expect(res.reply).toContain("<<<REQUEST");
    expect(res.reply).toContain("REQUEST>>>");
    expect(res.reply).toContain("The Principal");
    expect(res.reply).toContain("Dr Bejoy Abraham");
    expect(res.reply).toContain("Subject: Request for venue permission");
    expect(res.reply).not.toContain("Keep official documents clean, minimal");
  });

  it("navigates directly to each requested event page even without a slug", () => {
    const matched = findMatchingEvents("figma workshop", sampleContext);
    expect(matched[0]?.id).toBe("ev-2-uuid");

    const openRes = replyBuiltInInstant("open figma workshop", sampleContext, "/");
    expect(openRes.navigateTo).toBe("/events/ev-2-uuid");
    expect(openRes.reply).toContain("/events/ev-2-uuid");

    const ideathonRes = replyBuiltInInstant("take me to ideathon page", sampleContext, "/");
    expect(ideathonRes.navigateTo).toBe("/events/ideathon-2026");

    const createRes = replyBuiltInInstant("open create new event", sampleContext, "/");
    expect(createRes.navigateTo).toBe("/events/new");
  });
});
