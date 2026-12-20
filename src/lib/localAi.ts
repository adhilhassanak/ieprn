import { supabase } from "@/integrations/supabase/client";
import { COMMUNITY_LIST } from "@/lib/communities";

/**
 * IEprn AI Assistant Engine:
 * - Works out of the box with zero setup, zero downloads, and direct page navigation.
 * - Optionally supports each user's own Gmail + Google Gemini OR ChatGPT (OpenAI) account,
 *   plus automatic VITE_GEMINI_API_KEY when configured at build time.
 * - Deeply trained on Admin AI Training data (`ai_assistant_settings`), live portal events,
 *   activity calendar, communities, leadership, and ExeCom directory.
 */

export type AiProviderMode = "auto" | "gemini" | "openai";

export const AI_PROVIDER_STORAGE = "ieprn_ai_provider";
export const AI_EMAIL_STORAGE = "ieprn_ai_account_email";
export const GEMINI_KEY_STORAGE = "ieprn_gemini_api_key";
export const OPENAI_KEY_STORAGE = "ieprn_openai_api_key";

export const GEMINI_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-2.0-flash",
] as const;

export const OPENAI_MODELS = [
  "gpt-4o-mini",
  "gpt-4.1-mini",
] as const;

const ADMIN_ENTRY_SEP = /\n\s*---\s*\n/;

export type ChatMessage = { role: "user" | "assistant"; content: string };

export interface AssistantActionLink {
  label: string;
  to: string;
  hint?: string;
}

export interface AssistantEventItem {
  id: string;
  name: string;
  community: string;
  event_date: string | null;
  event_time?: string | null;
  venue: string | null;
  slug: string | null;
  description?: string | null;
  registration_open: boolean | null;
  registration_mode?: string | null;
  status: string;
  coordinator_names?: string[] | null;
}

export interface AssistantContextData {
  events: AssistantEventItem[];
  instructions: string;
  requestTemplates: string;
  principal: { name: string; designation: string | null } | null;
  faculty: Array<{ name: string; designation: string | null; department: string | null }>;
  execom: Array<{ full_name: string; community: string; current_position: string | null }>;
  calendar: Array<{ community: string; event_name: string; event_date: string }>;
}

let cachedContext: { data: AssistantContextData; fetchedAt: number } | null = null;
const CONTEXT_TTL_MS = 15_000;

export function invalidateAssistantContextCache() {
  cachedContext = null;
}

export function getSavedAiConfig(): {
  provider: AiProviderMode;
  email: string;
  geminiKey: string;
  openaiKey: string;
} {
  if (typeof window === "undefined") {
    return { provider: "auto", email: "", geminiKey: "", openaiKey: "" };
  }
  try {
    const p = window.localStorage.getItem(AI_PROVIDER_STORAGE) as AiProviderMode | null;
    return {
      provider: p === "gemini" || p === "openai" ? p : "auto",
      email: (window.localStorage.getItem(AI_EMAIL_STORAGE) || "").trim(),
      geminiKey: (window.localStorage.getItem(GEMINI_KEY_STORAGE) || "").trim(),
      openaiKey: (window.localStorage.getItem(OPENAI_KEY_STORAGE) || "").trim(),
    };
  } catch {
    return { provider: "auto", email: "", geminiKey: "", openaiKey: "" };
  }
}

export function saveAiConfig(cfg: {
  provider: AiProviderMode;
  email: string;
  geminiKey: string;
  openaiKey: string;
}) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AI_PROVIDER_STORAGE, cfg.provider);
    if (cfg.email.trim()) window.localStorage.setItem(AI_EMAIL_STORAGE, cfg.email.trim());
    else window.localStorage.removeItem(AI_EMAIL_STORAGE);
    if (cfg.geminiKey.trim()) window.localStorage.setItem(GEMINI_KEY_STORAGE, cfg.geminiKey.trim());
    else window.localStorage.removeItem(GEMINI_KEY_STORAGE);
    if (cfg.openaiKey.trim()) window.localStorage.setItem(OPENAI_KEY_STORAGE, cfg.openaiKey.trim());
    else window.localStorage.removeItem(OPENAI_KEY_STORAGE);
  } catch {
    // ignore storage errors
  }
}

export function clearAiConfig() {
  saveAiConfig({ provider: "auto", email: "", geminiKey: "", openaiKey: "" });
}

function getAutoGeminiKey(): string {
  try {
    const envKey = (import.meta as any)?.env?.VITE_GEMINI_API_KEY;
    return typeof envKey === "string" ? envKey.trim() : "";
  } catch {
    return "";
  }
}

export function eventRoute(e: Pick<AssistantEventItem, "id" | "slug">): string {
  return `/events/${e.slug?.trim() || e.id}`;
}

export function withActionLinks(text: string, actions: AssistantActionLink[]): string {
  const unique = actions.filter(
    (a, idx, arr) => a.to && a.label && arr.findIndex((x) => x.to === a.to) === idx
  );
  if (unique.length === 0) return text;
  return `${text}\n\n<<<ACTIONS\n${JSON.stringify(unique.slice(0, 5))}\nACTIONS>>>`;
}

export interface ParsedTrainingData {
  factsAndRules: string[];
  letterTemplates: string[];
  throughFacultyRequired: boolean;
  noMarkdownInLetters: boolean;
  preferBlankFillSpaces: boolean;
  numberedStepsForDoubts: boolean;
  customPrincipalName: string | null;
  customFacultyCoordinator: string | null;
}

function isRuleOrGuidelineBlock(text: string): boolean {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return false;
  const numberedLines = lines.filter((l) => /^\d+[\).\]]\s+/.test(l));
  if (numberedLines.length >= 3) return true;
  if (/^(rules?|guidelines?|instructions?|note|important)\s*:/i.test(lines[0])) return true;
  return false;
}

function isSampleLetterTemplate(text: string): boolean {
  if (text.trim().length < 50) return false;
  if (isRuleOrGuidelineBlock(text)) return false;

  let signals = 0;
  if (/(^|\n)\s*(from|to)\s*[,:]?/im.test(text)) signals += 1;
  if (/(^|\n)\s*(subject|sub)\s*:/im.test(text)) signals += 1;
  if (/respected\s+(sir|madam)|dear\s+(sir|madam|madam\/sir)/i.test(text)) signals += 1;
  if (/yours\s+(sincerely|faithfully|truly)|thanking\s+you/i.test(text)) signals += 1;
  if (/(^|\n)\s*(official\s+notice|circular|permission\s+letter)/im.test(text)) signals += 2;
  return signals >= 2;
}

export function splitTrainingEntries(raw: string): string[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(ADMIN_ENTRY_SEP)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function parseAdminTraining(
  instructions: string,
  requestTemplates: string
): ParsedTrainingData {
  const instrEntries = splitTrainingEntries(instructions);
  const tmplEntries = splitTrainingEntries(requestTemplates);

  const factsAndRules: string[] = [];
  const letterTemplates: string[] = [];

  for (const entry of instrEntries) {
    if (isSampleLetterTemplate(entry)) letterTemplates.push(entry);
    else factsAndRules.push(entry);
  }

  for (const entry of tmplEntries) {
    if (isSampleLetterTemplate(entry)) letterTemplates.push(entry);
    else factsAndRules.push(entry);
  }

  const combinedText = factsAndRules.join("\n");
  const combinedRulesText = combinedText.toLowerCase();

  let customPrincipalName: string | null = null;
  const prinMatch = combinedText.match(
    /principal(?:'s\s+name\s+is|\s+name\s+is|\s+is|'s|\s*:)\s*((?:Dr|Prof|Mr|Ms|Mrs)\.?\s+[A-Za-z]+(?:\s+[A-Za-z]+){0,3}|[A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+){0,3})/i
  );
  if (prinMatch && !/the\s+principal/i.test(prinMatch[1])) {
    customPrincipalName = prinMatch[1].trim().replace(/[.,]+$/, "");
  }

  let customFacultyCoordinator: string | null = null;
  const facMatch = combinedText.match(
    /faculty\s+coordinator(?:'s\s+name\s+is|\s+name\s+is|\s+is|'s|\s*:)\s*((?:Dr|Prof|Mr|Ms|Mrs)\.?\s+[A-Za-z]+(?:\s+[A-Za-z]+){0,3}|[A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+){0,3})/i
  );
  if (facMatch) {
    customFacultyCoordinator = facMatch[1].trim().replace(/[.,]+$/, "");
  }

  return {
    factsAndRules,
    letterTemplates,
    throughFacultyRequired:
      /through\s+(the\s+)?faculty\s+coordinator/i.test(combinedRulesText) || true,
    noMarkdownInLetters:
      /do\s+not\s+use\s+markdown|no\s+markdown|\*\*/i.test(combinedRulesText) || true,
    preferBlankFillSpaces:
      /blank\s+space|fill\s+in\s+information\s+by\s+hand/i.test(combinedRulesText),
    numberedStepsForDoubts:
      /numbered\s+steps/i.test(combinedRulesText),
    customPrincipalName,
    customFacultyCoordinator,
  };
}

const BASE_SYSTEM_PROMPT = `You are the smart AI assistant of IEprn — the Innovation & Entrepreneurship portal of College of Engineering Perumon (CEP).
Exact portal routes you can send users to:
- / -> Home page
- /auth -> Login / Sign Up
- /dashboard -> Executive & Member Dashboard
- /dashboard?tab=applications -> ExeCom Applications
- /dashboard?tab=participants -> Participants & Attendance Marking
- /dashboard?tab=duty-leave -> CEP Duty Leave Generator
- /dashboard?tab=certificates -> A4 Certificate Studio
- /events/new -> Create New Event
- /events/<slug-or-id> -> Specific Event Registration & Details Page
- /events/<id>/manage -> Manage Event
- /events/<id>/coordinator -> Coordinator Attendance Sheet
- /past-events -> All Past Events
- /gallery -> Event Gallery
- /profile -> Profile & Password Update
- /trust -> Trust & Security
- /admin -> Admin Control Panel

Follow all Admin Training Instructions & Request Guidelines strictly.
When asked to draft a formal college letter or notice, produce ONE clean plain-text document wrapped between <<<REQUEST and REQUEST>>> (never put ** markdown symbols inside <<<REQUEST ... REQUEST>>>).
When mentioning events or pages, append a <<<ACTIONS ... ACTIONS>>> JSON array of navigation buttons [{"label":"Open Event", "to":"/events/...", "hint":"..."}].`;

export async function fetchAssistantContext(force = false): Promise<AssistantContextData> {
  if (!force && cachedContext && Date.now() - cachedContext.fetchedAt < CONTEXT_TTL_MS) {
    return cachedContext.data;
  }

  try {
    const [evsRes, settingsRes, principalRes, facultyRes, execomRes, calRes] = await Promise.all([
      supabase
        .from("events")
        .select(
          "id, name, community, event_date, event_time, venue, slug, description, registration_open, registration_mode, status, coordinator_names"
        )
        .in("status", ["published", "completed"])
        .order("event_date", { ascending: false })
        .limit(100),
      supabase
        .from("ai_assistant_settings")
        .select("instructions, request_templates")
        .eq("id", 1)
        .maybeSingle(),
      supabase
        .from("principal")
        .select("name, designation")
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle(),
      supabase.rpc("get_public_faculty"),
      supabase.rpc("get_public_execom"),
      supabase
        .from("activity_calendar")
        .select("community, event_name, event_date")
        .order("event_date", { ascending: true })
        .limit(25),
    ]);

    const data: AssistantContextData = {
      events: (evsRes.data ?? []) as AssistantEventItem[],
      instructions: settingsRes.data?.instructions ?? "",
      requestTemplates: settingsRes.data?.request_templates ?? "",
      principal: (principalRes.data as any) ?? null,
      faculty: ((facultyRes.data ?? []) as any[]).slice(0, 15),
      execom: ((execomRes.data ?? []) as any[]).slice(0, 50),
      calendar: ((calRes.data ?? []) as any[]) ?? [],
    };
    cachedContext = { data, fetchedAt: Date.now() };
    return data;
  } catch {
    return {
      events: [],
      instructions: "",
      requestTemplates: "",
      principal: null,
      faculty: [],
      execom: [],
      calendar: [],
    };
  }
}

export async function buildSystemPrompt(
  page: string,
  ctx?: AssistantContextData
): Promise<string> {
  const data = ctx ?? (await fetchAssistantContext());
  const training = parseAdminTraining(data.instructions, data.requestTemplates);

  const eventLines = data.events
    .slice(0, 50)
    .map(
      (e) =>
        `- ${e.name} (${e.community}) | ${e.event_date ?? "Date TBA"}${
          e.event_time ? ` ${e.event_time}` : ""
        } | ${e.venue ?? "Venue TBA"} | ${e.status} | ${
          e.registration_open ? "registration open" : "registration closed"
        } | ${eventRoute(e)}`
    )
    .join("\n");

  const commLines = COMMUNITY_LIST.map((c) => `${c.short} (${c.name})`).join(", ");
  const principalName = training.customPrincipalName || data.principal?.name || "";
  const principalLine = principalName
    ? `${principalName} (${data.principal?.designation || "Principal"})`
    : "College of Engineering Perumon Principal";
  const facultyLines = data.faculty
    .map((f) => `${f.name}${f.designation ? ` - ${f.designation}` : ""}`)
    .join("; ");

  let prompt = `${BASE_SYSTEM_PROMPT}\n\nUser is currently on page: ${page}\nCommunities: ${commLines}\nPrincipal: ${principalLine}\nFaculty Leadership: ${
    facultyLines || "Listed on home page"
  }\n\nALL PUBLISHED & COMPLETED EVENTS (include exact route links):\n${
    eventLines || "No events right now."
  }`;

  if (data.calendar.length > 0) {
    prompt += `\n\nACTIVITY CALENDAR:\n${data.calendar
      .map((c) => `- ${c.event_name} (${c.community}) on ${c.event_date}`)
      .join("\n")}`;
  }

  if (training.factsAndRules.length > 0) {
    prompt += `\n\nADMIN TRAINING INSTRUCTIONS & RULES (follow strictly):\n${training.factsAndRules
      .join("\n\n---\n\n")
      .slice(0, 5000)}`;
  }
  if (training.letterTemplates.length > 0) {
    prompt += `\n\nADMIN SAMPLE REQUEST LETTERS (match this exact structure and tone):\n${training.letterTemplates
      .join("\n\n---\n\n")
      .slice(0, 5000)}`;
  }
  return prompt;
}

export function normalizeGeminiContents(messages: ChatMessage[]) {
  const cleaned: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }> = [];
  for (const m of messages.slice(-14)) {
    const text = (m.content || "").trim();
    if (!text) continue;
    const role: "user" | "model" = m.role === "assistant" ? "model" : "user";
    if (cleaned.length === 0 && role === "model") continue;
    const prev = cleaned[cleaned.length - 1];
    if (prev && prev.role === role) {
      prev.parts[0].text += `\n\n${text}`;
    } else {
      cleaned.push({ role, parts: [{ text }] });
    }
  }
  return cleaned;
}

async function callGeminiModel(
  apiKey: string,
  model: string,
  systemPrompt: string,
  messages: ChatMessage[]
): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const contents = normalizeGeminiContents(messages);
  if (contents.length === 0) throw new Error("Empty prompt");

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: {
        temperature: 0.55,
        maxOutputTokens: 1500,
      },
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(payload?.error?.message || `HTTP ${response.status}`) as Error & {
      status?: number;
    };
    err.status = response.status;
    throw err;
  }

  const parts = payload?.candidates?.[0]?.content?.parts;
  const text = Array.isArray(parts)
    ? parts
        .map((p: any) => (typeof p?.text === "string" ? p.text : ""))
        .join("")
        .trim()
    : "";

  if (!text) throw new Error("Empty response from Gemini");
  return text;
}

async function callOpenAiModel(
  apiKey: string,
  model: string,
  systemPrompt: string,
  messages: ChatMessage[]
): Promise<string> {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey.trim()}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: systemPrompt },
        ...messages.slice(-14).map((m) => ({ role: m.role, content: m.content })),
      ],
      temperature: 0.55,
      max_tokens: 1500,
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(payload?.error?.message || `HTTP ${response.status}`) as Error & {
      status?: number;
    };
    err.status = response.status;
    throw err;
  }

  const text = String(payload?.choices?.[0]?.message?.content || "").trim();
  if (!text) throw new Error("Empty response from ChatGPT");
  return text;
}

export async function verifyAiProviderKey(
  provider: "gemini" | "openai",
  apiKey: string
): Promise<{ ok: boolean; model?: string; error?: string }> {
  const clean = apiKey.trim();
  if (!clean) return { ok: false, error: "Please enter an API key first." };

  if (provider === "gemini") {
    for (const model of GEMINI_MODELS) {
      try {
        await callGeminiModel(clean, model, "Reply OK", [{ role: "user", content: "Ping" }]);
        return { ok: true, model };
      } catch (err: any) {
        if (err?.status === 401 || err?.status === 403 || /api\s*key/i.test(err?.message || "")) {
          return { ok: false, error: "Invalid Gmail Gemini API key." };
        }
      }
    }
    return { ok: false, error: "Could not connect to Gemini with this key." };
  }

  for (const model of OPENAI_MODELS) {
    try {
      await callOpenAiModel(clean, model, "Reply OK", [{ role: "user", content: "Ping" }]);
      return { ok: true, model };
    } catch (err: any) {
      if (err?.status === 401 || /incorrect\s+api\s+key/i.test(err?.message || "")) {
        return { ok: false, error: "Invalid ChatGPT (OpenAI) API key." };
      }
    }
  }
  return { ok: false, error: "Could not connect to ChatGPT with this key." };
}

const MATCH_STOP_WORDS = new Set([
  "event",
  "events",
  "page",
  "pages",
  "link",
  "open",
  "take",
  "goto",
  "show",
  "view",
  "register",
  "registration",
  "write",
  "draft",
  "letter",
  "request",
  "about",
  "please",
  "tell",
  "details",
  "when",
  "where",
  "what",
  "which",
  "workshop",
  "permission",
  "venue",
  "principal",
  "fund",
  "budget",
  "this",
  "that",
  "with",
  "from",
  "for",
  "the",
  "and",
]);

export function findMatchingEvents(
  prompt: string,
  ctx: AssistantContextData
): AssistantEventItem[] {
  const lower = prompt.toLowerCase();
  const cleanTokens = lower
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !MATCH_STOP_WORDS.has(t));

  const scored: Array<{ e: AssistantEventItem; score: number }> = [];

  for (const e of ctx.events) {
    const nameLower = (e.name || "").toLowerCase();
    const commLower = (e.community || "").toLowerCase();
    const venueLower = (e.venue || "").toLowerCase();
    const slugLower = (e.slug || "").toLowerCase();

    let score = 0;
    if (nameLower && lower.includes(nameLower)) score += 25;
    if (slugLower && lower.includes(slugLower)) score += 20;

    const hayWords = `${nameLower} ${commLower} ${venueLower}`
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter(Boolean);

    for (const tok of cleanTokens) {
      if (hayWords.includes(tok)) {
        score += nameLower.includes(tok) ? 6 : 3;
      } else if (tok.length >= 3 && hayWords.some((hw) => hw.startsWith(tok) || hw.includes(tok))) {
        score += 3;
      }
    }

    if (score >= 3) scored.push({ e, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.e);
}

function findMatchingCommunity(lowerPrompt: string) {
  return COMMUNITY_LIST.find((c) => {
    const short = c.short.toLowerCase();
    const key = c.key.toLowerCase();
    const name = c.name.toLowerCase();
    return (
      lowerPrompt.includes(short) ||
      lowerPrompt.includes(key) ||
      lowerPrompt.includes(name)
    );
  });
}

function compactVenue(venue: string | null | undefined): string {
  const v = (venue || "").trim();
  if (!v) return "Venue TBA";
  return v.length > 56 ? `${v.slice(0, 53).trim()}...` : v;
}

function formatReadableDate(raw: string | null | undefined): string {
  if (!raw) return "Date TBA";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function sanitizePlainLetterText(raw: string): string {
  return raw
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .trim();
}

function pickBestSampleTemplate(
  templates: string[],
  lowerPrompt: string,
  kind: "venue" | "fund" | "od" | "sponsorship" | "guest" | "circular" | "general"
): string | null {
  if (templates.length === 0) return null;

  const intentKeywords: Record<typeof kind, string[]> = {
    venue: ["venue", "hall", "auditorium", "room", "lab", "projector"],
    fund: ["fund", "budget", "financial", "sanction", "rs.", "amount", "expense"],
    od: ["duty leave", "od ", "attendance", "period"],
    sponsorship: ["sponsor", "sponsorship", "partner"],
    guest: ["guest", "speaker", "resource person", "invite", "invitation"],
    circular: ["notice", "circular", "hereby informed"],
    general: ["permission", "conduct", "organize"],
  };

  const promptTokens = lowerPrompt
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !["write", "draft", "letter", "request", "please"].includes(w));

  let bestTmpl: string | null = null;
  let bestScore = 0;

  for (const tmpl of templates) {
    const lowerT = tmpl.toLowerCase();
    let score = 0;
    for (const kw of intentKeywords[kind]) {
      if (lowerT.includes(kw)) score += 3;
    }
    for (const tok of promptTokens) {
      if (lowerT.includes(tok)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestTmpl = tmpl;
    }
  }

  return bestScore >= 3 ? bestTmpl : null;
}

function draftRequestLetter(
  prompt: string,
  ctx: AssistantContextData,
  training: ParsedTrainingData
): string {
  const lower = prompt.toLowerCase();
  const matchedEvent = findMatchingEvents(prompt, ctx)[0] ?? null;
  const matchedComm = findMatchingCommunity(lower);
  const hasSpecificEvent = Boolean(matchedEvent);

  const eventName = matchedEvent?.name || "____________________________";
  const community = matchedEvent?.community || matchedComm?.short || "____________________";
  const eventDate = matchedEvent?.event_date
    ? formatReadableDate(matchedEvent.event_date)
    : "______________";
  const eventTime = matchedEvent?.event_time || "______________";
  const venue = matchedEvent?.venue || "____________________________";
  const principalName = training.customPrincipalName || ctx.principal?.name || "";
  const facultyCoord = training.customFacultyCoordinator || "Faculty Coordinator";
  const todayStr = new Date().toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  let kind: "venue" | "fund" | "od" | "sponsorship" | "guest" | "circular" | "general" = "general";
  if (/venue|hall|auditorium|room|lab|classroom|projector/i.test(lower)) kind = "venue";
  else if (/fund|budget|finance|amount|money|grant|expense/i.test(lower)) kind = "fund";
  else if (/od\b|duty\s*leave|attendance/i.test(lower)) kind = "od";
  else if (/sponsor|sponsorship|partner/i.test(lower)) kind = "sponsorship";
  else if (/guest|speaker|resource\s*person|invit|thank/i.test(lower)) kind = "guest";
  else if (/circular|notice/i.test(lower)) kind = "circular";

  const matchedTmpl = pickBestSampleTemplate(training.letterTemplates, lower, kind);
  if (matchedTmpl) {
    const filled = sanitizePlainLetterText(
      matchedTmpl
        .replace(/\[Event(?:\s+Name)?\]/gi, eventName)
        .replace(/\[Date\]/gi, eventDate)
        .replace(/\[Time\]/gi, eventTime)
        .replace(/\[Venue\]/gi, venue)
        .replace(/\[Community\]/gi, community)
    );
    return withActionLinks(
      `Here is your official draft letter ready to download as PDF:\n\n<<<REQUEST\n${filled}\nREQUEST>>>`,
      [{ label: "Open Dashboard", to: "/dashboard", hint: "Manage your event & documents" }]
    );
  }

  if (kind === "circular") {
    const circular = sanitizePlainLetterText(
      `COLLEGE OF ENGINEERING PERUMON, KOLLAM
${community === "____________________" ? "I&E COMMUNITY" : community.toUpperCase()} — NOTICE

Date: ${todayStr}

Subject: Notice regarding ${hasSpecificEvent ? eventName : "____________________________"}

All students are hereby informed that the programme listed below is scheduled as follows:

Programme / Event : ${eventName}
Organizing Body   : ${community}
Date              : ${eventDate}
Time              : ${eventTime}
Venue             : ${venue}

Interested students are requested to register through the IEprn portal.


Coordinator / Student Lead
College of Engineering Perumon`
    );
    return `Here is your official notice ready to download as PDF:\n\n<<<REQUEST\n${circular}\nREQUEST>>>`;
  }

  let subject = `Request for permission to conduct ${hasSpecificEvent ? eventName : "programme"}`;
  let body = `With due respect, we request your kind permission to organize the following programme at College of Engineering Perumon without disrupting regular academic schedules.\n\nProgramme Name : ${eventName}\nOrganized By   : ${community}\nDate           : ${eventDate}\nTime           : ${eventTime}\nVenue          : ${venue}\n\nWe assure you that the event will be conducted in a disciplined manner.\n\nKindly grant us permission to proceed.`;

  if (kind === "venue") {
    subject = `Request for venue permission for ${hasSpecificEvent ? eventName : "campus programme"}`;
    const detailsBlock =
      `Programme Name   : ${eventName}\n` +
      `Organized By     : ${community}\n` +
      `Required Venue   : ${venue}\n` +
      `Date             : ${eventDate}\n` +
      `Time             : ${eventTime}\n` +
      `Requirements     : Audio / Projector / Seating (if required): __________________`;
    body = `With due respect, we are planning to conduct the programme detailed below under the I&E Cell of College of Engineering Perumon.\n\n${detailsBlock}\n\nWe kindly request you to grant us permission to use the venue mentioned above during the specified date and time. We take full responsibility for maintaining discipline and cleanliness of the venue.\n\nKindly approve this request.`;
  } else if (kind === "fund") {
    subject = `Request for financial sanction for ${hasSpecificEvent ? eventName : "campus programme"}`;
    body = `With due respect, we request financial sanction for organizing the programme detailed below at College of Engineering Perumon.\n\nProgramme Name   : ${eventName}\nOrganized By     : ${community}\nDate             : ${eventDate}\nEstimated Amount : Rs. __________________\n\nParticulars:\n1. ____________________________________    Rs. ____________\n2. ____________________________________    Rs. ____________\n3. ____________________________________    Rs. ____________\n\nDetailed bills and receipts will be submitted promptly after the completion of the event. Kindly sanction the requested amount.`;
  } else if (kind === "od") {
    subject = `Request for Duty Leave for ${hasSpecificEvent ? eventName : "campus programme"}`;
    body = `With due respect, the students listed in the attached Duty Leave sheet participated in the following official I&E programme:\n\nProgramme Name : ${eventName}\nOrganized By   : ${community}\nDate           : ${eventDate}\nPeriod(s)      : __________________\n\nKindly grant them Duty Leave for the periods specified in the verified attendance list.`;
  } else if (kind === "sponsorship") {
    subject = `Invitation for Sponsorship Partnership — ${hasSpecificEvent ? eventName : "CEP I&E Programme"}`;
    body = `Greetings from College of Engineering Perumon!\n\nWe are organizing ${hasSpecificEvent ? `"${eventName}"` : "an Innovation & Entrepreneurship programme"} on ${eventDate} at our campus.\n\nProgramme Name : ${eventName}\nOrganized By   : ${community}\nDate           : ${eventDate}\n\nWe would be honored to partner with your organization as a sponsor. Your support encourages student innovation while offering brand visibility across campus promotions.\n\nLooking forward to your positive response.`;
  } else if (kind === "guest") {
    subject = `Invitation to serve as Resource Person — ${hasSpecificEvent ? eventName : "CEP I&E Programme"}`;
    body = `Greetings from College of Engineering Perumon!\n\nWe are pleased to invite you as the Resource Person for the following session:\n\nProgramme Name : ${eventName}\nOrganized By   : ${community}\nDate           : ${eventDate}\nTime           : ${eventTime}\nVenue          : ${venue}\n\nYour expertise and insights will greatly benefit our students. Kindly let us know your convenience and acceptance.`;
  }

  const recipientBlock =
    kind === "sponsorship" || kind === "guest"
      ? `To,\n____________________________\n____________________________`
      : `To,\nThe Principal${principalName ? `\n${principalName}` : ""}\nCollege of Engineering Perumon, Kollam\n(Through ${facultyCoord})`;

  const letter = sanitizePlainLetterText(
    `From,
Name        : ____________________________
Designation : ____________________________
Community   : ${community}
College of Engineering Perumon, Kollam

${recipientBlock}

Date: ${todayStr}

Subject: ${subject}

Respected Sir/Madam,

${body}

Thanking you.

Yours sincerely,

Name & Signature : ____________________________
Contact No.      : ________________`
  );

  return withActionLinks(
    `Here is your clean, official draft ready to download as PDF:\n\n<<<REQUEST\n${letter}\nREQUEST>>>`,
    kind === "od"
      ? [{ label: "Open Duty Leave Generator", to: "/dashboard?tab=duty-leave", hint: "Generate class-wise A4 forms" }]
      : [{ label: "Open Dashboard", to: "/dashboard", hint: "Manage your event & letters" }]
  );
}

function matchAdminKnowledge(
  lowerPrompt: string,
  training: ParsedTrainingData
): string | null {
  if (training.factsAndRules.length === 0) return null;

  const stop = new Set([
    "what",
    "when",
    "where",
    "which",
    "about",
    "please",
    "tell",
    "this",
    "that",
    "with",
    "from",
    "have",
    "need",
    "official",
  ]);
  const tokens = lowerPrompt
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stop.has(w));
  if (tokens.length === 0) return null;

  let bestBlock = "";
  let bestScore = 0;

  for (const block of training.factsAndRules) {
    const lowerB = block.toLowerCase();
    let score = 0;
    for (const t of tokens) {
      if (lowerB.includes(t)) score += 1;
    }
    const minNeeded = isRuleOrGuidelineBlock(block) ? 3 : 2;
    if (score >= minNeeded && score > bestScore) {
      bestScore = score;
      bestBlock = block;
    }
  }

  return bestBlock || null;
}

function wantsDirectNavigation(prompt: string): boolean {
  return /\b(open|go\s*to|take\s*me\s*to|visit|navigate(\s+to)?|bring\s+me\s+to|direct\s+me\s+to|move\s+to|switch\s+to)\b/i.test(
    prompt
  );
}

export function resolveNavigationTarget(
  prompt: string,
  ctx: AssistantContextData
): { to: string; label: string; hint?: string } | null {
  const q = prompt.toLowerCase();

  // 1. Specific Event match first
  const matchedEvents = findMatchingEvents(prompt, ctx);
  if (matchedEvents.length > 0 && !/create|new\s+event|past\s+event|all\s+event/i.test(q)) {
    const ev = matchedEvents[0];
    if (/\bmanage\b/i.test(q)) {
      return { to: `/events/${ev.id}/manage`, label: `Manage ${ev.name}`, hint: "Event management page" };
    }
    if (/\b(coordinator|attendance)\b/i.test(q)) {
      return {
        to: `/events/${ev.id}/coordinator`,
        label: `Attendance — ${ev.name}`,
        hint: "Coordinator sheet",
      };
    }
    if (/\bwebsite\b/i.test(q)) {
      return { to: `/events/${ev.id}/website`, label: `Website — ${ev.name}`, hint: "Event microsite" };
    }
    return { to: eventRoute(ev), label: `Open ${ev.name}`, hint: "Event registration & details" };
  }

  // 2. Specific Portal Pages
  if (/create|new\s*event|schedule\s*event/i.test(q)) {
    return { to: "/events/new", label: "Create New Event", hint: "Open event creation studio" };
  }
  if (/duty\s*leave/i.test(q)) {
    return { to: "/dashboard?tab=duty-leave", label: "Duty Leave Generator", hint: "Class-wise A4 forms" };
  }
  if (/certificate/i.test(q)) {
    return { to: "/dashboard?tab=certificates", label: "Certificate Studio", hint: "Participation & awards" };
  }
  if (/participant|attendance/i.test(q)) {
    return { to: "/dashboard?tab=participants", label: "Participants & Attendance", hint: "Mark Present/Absent" };
  }
  if (/execom\s*app|apply\s+for\s+execom|join\s+execom/i.test(q)) {
    return { to: "/dashboard?tab=applications", label: "ExeCom Applications", hint: "Apply for a club" };
  }
  if (/gallery|photo/i.test(q)) {
    return { to: "/gallery", label: "Event Gallery", hint: "Campus highlights" };
  }
  if (/past\s*event|archive/i.test(q)) {
    return { to: "/past-events", label: "Past Events", hint: "All completed events" };
  }
  if (/profile|password/i.test(q)) {
    return { to: "/profile", label: "Profile Settings", hint: "Update profile & password" };
  }
  if (/admin\s*panel|admin/i.test(q)) {
    return { to: "/admin", label: "Admin Control Panel", hint: "Admin workspace" };
  }
  if (/dashboard/i.test(q)) {
    return { to: "/dashboard", label: "Dashboard", hint: "Member & Executive workspace" };
  }
  if (/login|sign\s*in|sign\s*up/i.test(q)) {
    return { to: "/auth", label: "Login / Sign Up", hint: "Access your account" };
  }
  if (/home\s*page|home$/i.test(q)) {
    return { to: "/", label: "Home Page", hint: "Main portal page" };
  }

  // 3. Community pages
  const matchedComm = findMatchingCommunity(q);
  if (matchedComm) {
    if (/cep|task/i.test(q)) {
      return { to: `/cep/${matchedComm.key}`, label: `${matchedComm.short} CEP Tasks` };
    }
    if (/execom|member|team/i.test(q)) {
      return { to: `/execom/${matchedComm.key}`, label: `${matchedComm.short} ExeCom Members` };
    }
    if (/register|apply/i.test(q) && !matchedComm.site_url) {
      return { to: `/register/${matchedComm.key}`, label: `Apply for ${matchedComm.short}` };
    }
  }

  return null;
}

export function replyBuiltInInstant(
  prompt: string,
  ctx: AssistantContextData,
  page: string
): { reply: string; navigateTo?: string } {
  const q = prompt.trim().toLowerCase();
  const training = parseAdminTraining(ctx.instructions, ctx.requestTemplates);
  const directNav = wantsDirectNavigation(prompt);

  // 1. Greetings
  if (/^(hi|hello|hey|good\s*(morning|afternoon|evening)|namaste)\b[!.\s]*$/i.test(q)) {
    return {
      reply: withActionLinks(
        `Hello! I can take you directly to any event or portal page, answer college I&E questions, and draft official request letters as PDF.`,
        [
          { label: "Create New Event", to: "/events/new", hint: "Launch event form" },
          { label: "Duty Leave Forms", to: "/dashboard?tab=duty-leave", hint: "A4 class sheets" },
          { label: "Past Events", to: "/past-events", hint: "Browse archive" },
        ]
      ),
    };
  }

  // 2. Formal Request Letters / Notices
  if (
    /write|draft|letter|request|permission|venue|fund|budget|sponsor|sponsorship|od\b|duty\s*leave\s*letter|notice|circular|invitation/i.test(
      q
    ) &&
    !/how\s+do\s+i\s+(generate|download|open|use)\s+duty\s*leave/i.test(q) &&
    !/rule|guideline|format\s+rule/i.test(q) &&
    !directNav
  ) {
    return { reply: draftRequestLetter(prompt, ctx, training) };
  }

  // 3. Explicit Navigation ("open ...", "take me to ...", "go to ...")
  if (directNav) {
    const navTarget = resolveNavigationTarget(prompt, ctx);
    if (navTarget) {
      return {
        navigateTo: navTarget.to,
        reply: withActionLinks(
          `Opening **${navTarget.label}** now.`,
          [navTarget]
        ),
      };
    }
  }

  // 4. Specific Event match (even without "open" — show details + direct Open button for every match!)
  const matchedEvents = findMatchingEvents(prompt, ctx);
  if (matchedEvents.length > 0 && !/create|new\s*event|upcoming\s*events|all\s*events|past\s*events/i.test(q)) {
    const primary = matchedEvents[0];
    const actions: AssistantActionLink[] = matchedEvents.slice(0, 4).map((ev) => ({
      label: `Open ${ev.name}`,
      to: eventRoute(ev),
      hint: `${ev.community} · ${formatReadableDate(ev.event_date)}`,
    }));

    return {
      reply: withActionLinks(
        `**${primary.name}** (${primary.community})\n• **Date:** ${formatReadableDate(
          primary.event_date
        )}${primary.event_time ? ` at ${primary.event_time}` : ""}\n• **Venue:** ${compactVenue(
          primary.venue
        )}\n• **Registration:** ${primary.registration_open ? "Open" : "Closed"}${
          primary.description ? `\n\n${primary.description.slice(0, 180)}` : ""
        }`,
        actions
      ),
    };
  }

  // 5. Create or Manage Event
  if (/create|new\s*event|schedule\s*event|manage\s*event|whee\s+to\s+create|where\s+to\s+create/i.test(q)) {
    return {
      reply: withActionLinks(
        `To **create and manage an event**:\n1. Open **Create New Event** using the button below.\n2. Enter event details, select **1–2 approved coordinators**, and choose Internal registration or Google Form.\n3. Once published, mark attendance under **Participants** and export **Duty Leave** or **Certificates**.`,
        [
          { label: "Create New Event", to: "/events/new", hint: "Open event creation form" },
          { label: "Open Participants", to: "/dashboard?tab=participants", hint: "Attendance & list" },
          { label: "Open Dashboard", to: "/dashboard", hint: "Manage your events" },
        ]
      ),
    };
  }

  // 6. Duty Leave workflow
  if (/duty\s*leave|cep\s*duty/i.test(q)) {
    return {
      reply: withActionLinks(
        `To generate **CEP Duty Leave** sheets:\n1. Open **Participants** and mark attending students **Present**.\n2. Switch to **Duty Leave**, select your event, and set the **Period(s)**.\n3. Click **Save Edits**, then **Preview** or **Download PDF** for class-wise A4 forms.`,
        [
          { label: "Open Duty Leave Generator", to: "/dashboard?tab=duty-leave", hint: "Generate A4 PDF sheets" },
          { label: "Mark Attendance First", to: "/dashboard?tab=participants", hint: "Eligible present list" },
        ]
      ),
    };
  }

  // 7. Certificates workflow
  if (/certificate|winner|volunteer|appreciation|participation/i.test(q)) {
    return {
      reply: withActionLinks(
        `To create **A4 Landscape Certificates**:\n1. Open the **Certificate Studio** tab.\n2. Select your event, set **Event Date** and **Place / Venue**, and assign **Participant**, **Volunteer**, or **Winner** (with position).\n3. Export separate **Participation** or **Appreciation** PDFs or PNGs.`,
        [
          { label: "Open Certificate Studio", to: "/dashboard?tab=certificates", hint: "Design & export PDF/PNG" },
        ]
      ),
    };
  }

  // 8. ExeCom Registration
  if (/execom|apply|join\s*(a\s*)?(community|club)|executive/i.test(q)) {
    return {
      reply: withActionLinks(
        `To apply for **ExeCom**:\n1. Open **ExeCom Applications** in your Dashboard.\n2. Choose a community (IIC, E-Cell, ED Club, R&D Cell, etc.) and submit your application.\n3. Once approved, your Event, Participants, Duty Leave, and Certificate tools unlock automatically.`,
        [
          { label: "Open ExeCom Applications", to: "/dashboard?tab=applications", hint: "Apply to join a club" },
          { label: "Explore Clubs on Home", to: "/", hint: "View all communities" },
        ]
      ),
    };
  }

  // 9. Participants / Attendance
  if (/participant|attendance|mark\s*present|delete\s*participant/i.test(q)) {
    return {
      reply: withActionLinks(
        `To manage participants and attendance:\n1. Open **Participants & Attendance** in your Dashboard.\n2. Search or filter registered students and mark them **Present**.\n3. Admins can also remove duplicate/invalid entries from the same table.`,
        [{ label: "Open Participants & Attendance", to: "/dashboard?tab=participants", hint: "View & mark attendance" }]
      ),
    };
  }

  // 10. Password / Profile / Gallery / Trust
  if (/password|profile|reset/i.test(q)) {
    return {
      reply: withActionLinks(
        `To update your **Profile or Password**:\n1. Open **Profile Settings** using the button below.\n2. Edit your details or save a new password.`,
        [{ label: "Open Profile Settings", to: "/profile", hint: "Update profile & password" }]
      ),
    };
  }
  if (/gallery|photo|highlight/i.test(q)) {
    return {
      reply: withActionLinks(`Browse photos and highlights from past CEP events in the **Gallery**.`, [
        { label: "Open Gallery", to: "/gallery", hint: "Event snapshots" },
      ]),
    };
  }
  if (/trust|security|privacy/i.test(q)) {
    return {
      reply: withActionLinks(`View security controls, authentication details, and data privacy on the **Trust & Security** page.`, [
        { label: "Open Trust & Security", to: "/trust", hint: "Portal security policy" },
      ]),
    };
  }

  // 11. Admin-trained custom knowledge
  const matchedTraining = matchAdminKnowledge(q, training);
  if (matchedTraining) {
    return {
      reply: withActionLinks(matchedTraining, [
        { label: "Open Dashboard", to: "/dashboard", hint: "ExeCom & member tools" },
      ]),
    };
  }

  // 12. Promo captions
  if (/caption|instagram|whatsapp|promo|post|announce|slogan|tagline/i.test(q)) {
    const ev = matchedEvents[0] || ctx.events[0];
    if (ev) {
      return {
        reply: withActionLinks(
          `Here is a promo message for **${ev.name}**:\n\n**${ev.name}** — presented by **${ev.community} CEP**\n• **Date:** ${formatReadableDate(
            ev.event_date
          )}${ev.event_time ? ` · ${ev.event_time}` : ""}\n• **Venue:** ${compactVenue(
            ev.venue
          )}\n\nRegister now on the IEprn portal!`,
          [{ label: `Open ${ev.name}`, to: eventRoute(ev), hint: "View event page" }]
        ),
      };
    }
    return { reply: `Tell me the event name and I'll write a ready-to-share promo message.` };
  }

  // 13. Leadership / Principal / Faculty / ExeCom questions
  if (/principal|faculty|leadership|who\s+is\s+(the\s+)?lead|execom\s+members?|team/i.test(q)) {
    const matchedComm = findMatchingCommunity(q);
    if (matchedComm) {
      const members = ctx.execom.filter(
        (m) => m.community.toLowerCase() === matchedComm.short.toLowerCase()
      );
      if (members.length > 0) {
        const list = members
          .slice(0, 8)
          .map((m) => `• **${m.full_name}**${m.current_position ? ` — ${m.current_position}` : ""}`)
          .join("\n");
        return {
          reply: withActionLinks(
            `**${matchedComm.short} (${matchedComm.name})** ExeCom Team:\n${list}`,
            [{ label: `View All ${matchedComm.short} Members`, to: `/execom/${matchedComm.key}`, hint: "Open ExeCom directory" }]
          ),
        };
      }
    }
    const parts: string[] = [];
    const prinName = training.customPrincipalName || ctx.principal?.name;
    if (prinName) parts.push(`• **Principal:** ${prinName}`);
    if (ctx.faculty.length > 0) {
      parts.push(
        `• **Faculty Leadership:** ${ctx.faculty
          .slice(0, 5)
          .map((f) => `${f.name}${f.designation ? ` (${f.designation})` : ""}`)
          .join(", ")}`
      );
    }
    if (parts.length > 0) {
      return {
        reply: withActionLinks(`Here is the current **CEP I&E Leadership**:\n${parts.join("\n")}`, [
          { label: "View Leadership on Home", to: "/", hint: "Scroll to Leadership" },
        ]),
      };
    }
  }

  // 14. Community lookup
  const specificComm = findMatchingCommunity(q);
  if (specificComm) {
    const commEvents = ctx.events
      .filter((e) => e.community.toLowerCase() === specificComm.short.toLowerCase())
      .slice(0, 3);
    const evList =
      commEvents.length > 0
        ? `\n\n**Events:**\n${commEvents
            .map((e) => `• **${e.name}** — ${formatReadableDate(e.event_date)}`)
            .join("\n")}`
        : "";
    const actions: AssistantActionLink[] = [
      ...commEvents.slice(0, 2).map((e) => ({
        label: `Open ${e.name}`,
        to: eventRoute(e),
        hint: "Event page",
      })),
      { label: `View ${specificComm.short} ExeCom`, to: `/execom/${specificComm.key}`, hint: "Team members" },
      ...(specificComm.site_url
        ? []
        : [{ label: `Apply for ${specificComm.short}`, to: `/register/${specificComm.key}`, hint: "ExeCom form" }]),
    ];
    return {
      reply: withActionLinks(`**${specificComm.short} — ${specificComm.name}**\n${specificComm.tagline}${evList}`, actions),
    };
  }

  // 15. General Events list (each event gets its own clickable page button!)
  if (/event|upcoming|past|workshop|hackathon|session|register|what'?s\s+next/i.test(q)) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const wantPast = /\bpast\b/i.test(q);
    const upcoming = ctx.events.filter(
      (e) => e.status === "published" && (!e.event_date || new Date(e.event_date) >= today)
    );
    const past = ctx.events.filter(
      (e) => e.status === "completed" || (e.event_date && new Date(e.event_date) < today)
    );
    const targetList = wantPast ? past : upcoming.length > 0 ? upcoming : past;

    if (targetList.length > 0) {
      const shown = targetList.slice(0, 4);
      const list = shown
        .map(
          (e) =>
            `• **${e.name}** (${e.community}) — ${formatReadableDate(e.event_date)} · ${compactVenue(
              e.venue
            )} · **${e.registration_open ? "Open" : "Closed"}**`
        )
        .join("\n");

      const actions: AssistantActionLink[] = shown.map((e) => ({
        label: `Open ${e.name.length > 28 ? `${e.name.slice(0, 26)}...` : e.name}`,
        to: eventRoute(e),
        hint: `${e.community} · ${e.registration_open ? "Register now" : "View summary"}`,
      }));
      actions.push({ label: "Browse All Past Events", to: "/past-events", hint: "Full archive" });

      return {
        reply: withActionLinks(
          `**${wantPast || upcoming.length === 0 ? "Recent Past Events" : "Upcoming Events"} on IEprn:**\n${list}`,
          actions
        ),
      };
    }

    return {
      reply: withActionLinks(`No events scheduled right now. You can browse the archive or create a new event.`, [
        { label: "Browse Past Events", to: "/past-events", hint: "Completed events" },
        { label: "Create New Event", to: "/events/new", hint: "Schedule event" },
      ]),
    };
  }

  // 16. Helpful directory fallback
  return {
    reply: withActionLinks(
      `Ask me for any event by name (e.g. **"Open Figma Workshop"**), request an official PDF letter, or jump straight to a tool below:`,
      [
        { label: "Create New Event", to: "/events/new", hint: "Schedule an event" },
        { label: "Duty Leave Forms", to: "/dashboard?tab=duty-leave", hint: "Class-wise PDFs" },
        { label: "Certificate Studio", to: "/dashboard?tab=certificates", hint: "Participation & awards" },
        { label: "Past Events", to: "/past-events", hint: "Event archive" },
      ]
    ),
  };
}

export async function askAssistant(
  page: string,
  messages: ChatMessage[],
  userConfig?: Partial<{
    provider: AiProviderMode;
    geminiKey: string;
    openaiKey: string;
  }>
): Promise<{ reply: string; navigateTo?: string; note?: string }> {
  const ctx = await fetchAssistantContext();
  const lastUserMsg = [...messages].reverse().find((m) => m.role === "user")?.content || "";
  const saved = getSavedAiConfig();
  const provider: AiProviderMode = userConfig?.provider ?? saved.provider;
  const geminiKey = (userConfig?.geminiKey ?? saved.geminiKey).trim() || getAutoGeminiKey();
  const openaiKey = (userConfig?.openaiKey ?? saved.openaiKey).trim();

  // Check if user requested immediate page/event navigation
  const directNav = wantsDirectNavigation(lastUserMsg)
    ? resolveNavigationTarget(lastUserMsg, ctx)
    : null;

  // Try OpenAI ChatGPT if selected
  if (provider === "openai" && openaiKey) {
    for (const model of OPENAI_MODELS) {
      try {
        const systemPrompt = await buildSystemPrompt(page, ctx);
        let reply = await callOpenAiModel(openaiKey, model, systemPrompt, messages);
        if (directNav && !reply.includes("<<<ACTIONS")) {
          reply = withActionLinks(reply, [directNav]);
        }
        return { reply, navigateTo: directNav?.to };
      } catch (err: any) {
        const builtIn = replyBuiltInInstant(lastUserMsg, ctx, page);
        return {
          ...builtIn,
          note: err?.message || "ChatGPT unavailable; answered with IEprn AI.",
        };
      }
    }
  }

  // Try Google Gemini if selected or build-time key configured
  if ((provider === "gemini" || (provider === "auto" && geminiKey)) && geminiKey) {
    for (const model of GEMINI_MODELS) {
      try {
        const systemPrompt = await buildSystemPrompt(page, ctx);
        let reply = await callGeminiModel(geminiKey, model, systemPrompt, messages);
        if (directNav && !reply.includes("<<<ACTIONS")) {
          reply = withActionLinks(reply, [directNav]);
        }
        return { reply, navigateTo: directNav?.to };
      } catch (err: any) {
        if (provider === "gemini") {
          const builtIn = replyBuiltInInstant(lastUserMsg, ctx, page);
          return {
            ...builtIn,
            note: err?.message || "Gemini unavailable; answered with IEprn AI.",
          };
        }
      }
    }
  }

  return replyBuiltInInstant(lastUserMsg, ctx, page);
}
