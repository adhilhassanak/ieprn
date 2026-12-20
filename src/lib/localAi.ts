import { supabase } from "@/integrations/supabase/client";
import { COMMUNITY_LIST } from "@/lib/communities";

/**
 * Browser-only AI Assistant Engine:
 * 1. Zero downloads & zero server credits.
 * 2. When the user connects their own free Gmail Gemini API key (Google AI Studio),
 *    requests go directly from their browser to Google Gemini using their own Gmail quota.
 * 3. Even without a Gemini key, the Smart Built-in Assistant works instantaneously
 *    using live portal events, communities, leadership, ExeCom directory, admin instructions,
 *    and official request letter templates.
 */

export const GEMINI_KEY_STORAGE = "ieprn_gemini_api_key";
export const GEMINI_MODEL_STORAGE = "ieprn_gemini_model";
export const GEMINI_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-2.0-flash",
  "gemini-2.0-flash-lite",
] as const;

export type ChatMessage = { role: "user" | "assistant"; content: string };

export interface AssistantContextData {
  events: Array<{
    name: string;
    community: string;
    event_date: string | null;
    event_time?: string | null;
    venue: string | null;
    slug: string | null;
    description?: string | null;
    registration_open: boolean | null;
    status: string;
    coordinator_names?: string[] | null;
  }>;
  instructions: string;
  requestTemplates: string;
  principal: { name: string; designation: string | null } | null;
  faculty: Array<{ name: string; designation: string | null; department: string | null }>;
  execom: Array<{ full_name: string; community: string; current_position: string | null }>;
}

let cachedContext: { data: AssistantContextData; fetchedAt: number } | null = null;
const CONTEXT_TTL_MS = 30_000;

export function getSavedGeminiKey(): string {
  if (typeof window === "undefined") return "";
  try {
    return (window.localStorage.getItem(GEMINI_KEY_STORAGE) || "").trim();
  } catch {
    return "";
  }
}

export function setSavedGeminiKey(key: string): void {
  if (typeof window === "undefined") return;
  try {
    const clean = key.trim();
    if (clean) window.localStorage.setItem(GEMINI_KEY_STORAGE, clean);
    else window.localStorage.removeItem(GEMINI_KEY_STORAGE);
  } catch {
    // ignore storage errors
  }
}

export function clearSavedGeminiKey(): void {
  setSavedGeminiKey("");
}

export function getSavedGeminiModel(): string {
  if (typeof window === "undefined") return GEMINI_MODELS[0];
  try {
    const m = window.localStorage.getItem(GEMINI_MODEL_STORAGE) || "";
    return m || GEMINI_MODELS[0];
  } catch {
    return GEMINI_MODELS[0];
  }
}

export function setSavedGeminiModel(model: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(GEMINI_MODEL_STORAGE, model);
  } catch {
    // ignore
  }
}

const BASE_SYSTEM_PROMPT = `You are the smart, fast AI assistant of IEprn — the Innovation & Entrepreneurship (I&E) portal of College of Engineering Perumon (CEP), Kollam, Kerala, covering communities like IIC, IEDC, E-Cell, ED Club, R&D Cell, and others.
Help users clearly and concisely:
- Sign in / Sign up (/auth)
- ExeCom Registration (Dashboard -> ExeCom Applications or /register/<community>)
- Creating & Managing Events (Dashboard -> Create New Event, pick 1-2 coordinators from approved ExeCom)
- Registering for Events (/events/<slug>: Name, Gmail ID, Phone Number, Semester, Department, optional Division & Roll No)
- Participants & Attendance Marking (Dashboard -> Participants tab, plus Delete option for admins)
- Official CEP Duty Leave Generator (Dashboard -> Duty Leave tab, attendance-present students only, 20 rows per sheet, single diagonal vacant strike-out, A4 PDF/print)
- Certificate Generator (Dashboard -> Certificates tab, Participation & Appreciation for Participants, Volunteers, and Winners with position, custom Event Date & Place, PDF/PNG export)
- Profile & Password Updates (/profile)
You also write formal CEP college REQUEST LETTERS (Principal permission, venue/seminar hall requests, fund/budget sanction requests, OD/duty leave letters, sponsorship invitations, guest invitations, circulars, and notices) as well as event promo captions/scripts.
When writing ANY formal request letter or circular, draft it directly (use [Placeholder] only if unknown) and ALWAYS wrap the finished document between:
<<<REQUEST
...plain text letter (From, To, Date, Subject, Salutation, Body, Closing, Signature)...
REQUEST>>>
so the user gets a 1-click Download PDF button. Inside <<<REQUEST ... REQUEST>>> use plain text only (no markdown).
Keep regular answers crisp, accurate, and easy to act on.`;

export async function fetchAssistantContext(force = false): Promise<AssistantContextData> {
  if (!force && cachedContext && Date.now() - cachedContext.fetchedAt < CONTEXT_TTL_MS) {
    return cachedContext.data;
  }

  try {
    const [evsRes, settingsRes, principalRes, facultyRes, execomRes] = await Promise.all([
      supabase
        .from("events")
        .select(
          "name, community, event_date, event_time, venue, slug, description, registration_open, status, coordinator_names"
        )
        .in("status", ["published", "completed"])
        .order("event_date", { ascending: false })
        .limit(24),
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
    ]);

    const data: AssistantContextData = {
      events: (evsRes.data ?? []) as AssistantContextData["events"],
      instructions: settingsRes.data?.instructions ?? "",
      requestTemplates: settingsRes.data?.request_templates ?? "",
      principal: (principalRes.data as any) ?? null,
      faculty: ((facultyRes.data ?? []) as any[]).slice(0, 12),
      execom: ((execomRes.data ?? []) as any[]).slice(0, 40),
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
    };
  }
}

export async function buildSystemPrompt(
  page: string,
  ctx?: AssistantContextData
): Promise<string> {
  const data = ctx ?? (await fetchAssistantContext());
  const eventLines = data.events
    .map(
      (e) =>
        `- ${e.name} (${e.community}) | ${e.event_date ?? "Date TBA"}${
          e.event_time ? ` ${e.event_time}` : ""
        } | ${e.venue ?? "Venue TBA"} | ${e.status} | ${
          e.registration_open ? "registration open" : "registration closed"
        } | /events/${e.slug ?? ""}`
    )
    .join("\n");

  const commLines = COMMUNITY_LIST.map((c) => `${c.short} (${c.name})`).join(", ");
  const principalLine = data.principal
    ? `${data.principal.name} (${data.principal.designation || "Principal"})`
    : "College of Engineering Perumon Principal";
  const facultyLines = data.faculty
    .map((f) => `${f.name}${f.designation ? ` - ${f.designation}` : ""}`)
    .join("; ");

  let prompt = `${BASE_SYSTEM_PROMPT}\n\nUser is currently on page: ${page}\nCommunities: ${commLines}\nPrincipal: ${principalLine}\nFaculty Leadership: ${
    facultyLines || "Listed on home page"
  }\n\nPUBLISHED & RECENT EVENTS:\n${eventLines || "No published events right now."}`;

  if (data.instructions.trim()) {
    prompt += `\n\nADMIN INSTRUCTIONS (follow strictly):\n${data.instructions.slice(0, 4500)}`;
  }
  if (data.requestTemplates.trim()) {
    prompt += `\n\nADMIN SAMPLE REQUEST LETTERS (match this style):\n${data.requestTemplates.slice(
      0,
      4500
    )}`;
  }
  return prompt;
}

/**
 * Gemini requires conversation contents to start with a "user" turn and strictly
 * alternate between "user" and "model" roles. This normalizer prevents HTTP 400 errors.
 */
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

async function discoverFlashModels(apiKey: string): Promise<string[]> {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
    );
    if (!res.ok) return [];
    const data = await res.json().catch(() => ({}));
    const list: any[] = Array.isArray(data?.models) ? data.models : [];
    return list
      .filter(
        (m) =>
          Array.isArray(m?.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes("generateContent") &&
          typeof m?.name === "string" &&
          /gemini/i.test(m.name)
      )
      .map((m) => String(m.name).replace(/^models\//, ""))
      .filter((n) => /flash/i.test(n) && !/thinking|image|tts|audio/i.test(n))
      .slice(0, 4);
  } catch {
    return [];
  }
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
  if (contents.length === 0) {
    throw new Error("Please enter a message first.");
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: {
        temperature: 0.65,
        maxOutputTokens: 1600,
      },
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const apiMsg = payload?.error?.message || `HTTP ${response.status}`;
    const err = new Error(apiMsg) as Error & { status?: number };
    err.status = response.status;
    throw err;
  }

  const candidate = payload?.candidates?.[0];
  if (candidate?.finishReason === "SAFETY") {
    throw new Error("Gemini safety filter blocked this phrasing. Try rewording slightly.");
  }

  const parts = candidate?.content?.parts;
  const text = Array.isArray(parts)
    ? parts
        .map((p: any) => (typeof p?.text === "string" ? p.text : ""))
        .join("")
        .trim()
    : "";

  if (!text) {
    throw new Error("Gemini returned an empty response. Please rephrase your question.");
  }
  return text;
}

export async function chatWithGemini(
  apiKey: string,
  systemPrompt: string,
  messages: ChatMessage[],
  preferredModel?: string
): Promise<{ reply: string; model: string }> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) throw new Error("No Gemini API key configured.");

  const first = preferredModel || getSavedGeminiModel();
  const candidates = [first, ...GEMINI_MODELS.filter((m) => m !== first)];

  let lastError: (Error & { status?: number }) | null = null;
  const tryModels = async (modelsToTry: string[]) => {
    for (const model of modelsToTry) {
      try {
        const reply = await callGeminiModel(cleanKey, model, systemPrompt, messages);
        return { reply, model };
      } catch (err: any) {
        lastError = err;
        const status = err?.status;
        if (
          status === 401 ||
          status === 403 ||
          /api\s*key\s*not\s*valid|api_key_invalid|permission/i.test(err?.message || "")
        ) {
          throw new Error(
            "Invalid Gmail Gemini API key. Check your key at aistudio.google.com/apikey."
          );
        }
        if (status === 429) {
          throw new Error(
            "Free Gemini quota limit reached on this Gmail key right now. Wait a moment and retry."
          );
        }
      }
    }
    return null;
  };

  const firstAttempt = await tryModels(candidates);
  if (firstAttempt) return firstAttempt;

  // Dynamic fallback discovery if Google changed/retired static Flash model slugs
  const discovered = (await discoverFlashModels(cleanKey)).filter((m) => !candidates.includes(m));
  if (discovered.length > 0) {
    const secondAttempt = await tryModels(discovered);
    if (secondAttempt) return secondAttempt;
  }

  throw lastError ?? new Error("Could not reach Gemini API.");
}

export async function verifyGeminiKey(
  apiKey: string,
  preferredModel?: string
): Promise<{ ok: boolean; model?: string; error?: string }> {
  try {
    const res = await chatWithGemini(
      apiKey,
      "Reply with exactly: Ready",
      [{ role: "user", content: "Ping" }],
      preferredModel
    );
    setSavedGeminiModel(res.model);
    return { ok: true, model: res.model };
  } catch (err: any) {
    return { ok: false, error: err?.message || "Verification failed." };
  }
}

function findMatchingEvent(lowerPrompt: string, ctx: AssistantContextData) {
  const exact = ctx.events.find((e) => e.name && lowerPrompt.includes(e.name.toLowerCase()));
  if (exact) return exact;

  const stop = new Set([
    "event",
    "write",
    "draft",
    "letter",
    "request",
    "about",
    "please",
    "details",
    "when",
    "where",
    "workshop",
    "permission",
  ]);
  const tokens = lowerPrompt
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !stop.has(t));

  let best: { e: AssistantContextData["events"][number]; score: number } | null = null;
  for (const e of ctx.events) {
    const hay = `${e.name} ${e.community}`.toLowerCase();
    let score = 0;
    for (const t of tokens) {
      if (hay.includes(t)) score += 1;
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { e, score };
    }
  }
  return best?.e ?? null;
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

function draftRequestLetter(prompt: string, ctx: AssistantContextData): string {
  const lower = prompt.toLowerCase();
  const matchedEvent = findMatchingEvent(lower, ctx);
  const matchedComm = findMatchingCommunity(lower);
  const eventName = matchedEvent?.name || "[Event / Programme Name]";
  const community = matchedEvent?.community || matchedComm?.short || "I&E / ExeCom";
  const eventDate = matchedEvent?.event_date
    ? new Date(matchedEvent.event_date).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "[Date]";
  const venue = matchedEvent?.venue || "[Seminar Hall / Auditorium / Lab]";
  const principalName = ctx.principal?.name ? `${ctx.principal.name}\n` : "";
  const todayStr = new Date().toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  // Check if admin provided a matching sample template in ai_assistant_settings
  if (ctx.requestTemplates.trim()) {
    const templates = ctx.requestTemplates
      .split(/\n{2,}|---/)
      .map((s) => s.trim())
      .filter((s) => s.length > 40);
    const words = lower.split(/\s+/).filter((w) => w.length > 3);
    const matchedTmpl = templates.find((t) => words.some((w) => t.toLowerCase().includes(w)));
    if (matchedTmpl) {
      const filled = matchedTmpl
        .replace(/\[Event(?:\s+Name)?\]/gi, eventName)
        .replace(/\[Date\]/gi, eventDate)
        .replace(/\[Venue\]/gi, venue)
        .replace(/\[Community\]/gi, community);
      return `Here is your draft based on the portal's official sample letter. Click **Download PDF** below:\n\n<<<REQUEST\n${filled}\nREQUEST>>>`;
    }
  }

  let kind: "venue" | "fund" | "od" | "sponsorship" | "guest" | "circular" | "general" = "general";
  if (/venue|hall|auditorium|room|lab|classroom|projector/i.test(lower)) kind = "venue";
  else if (/fund|budget|finance|amount|money|grant|expense/i.test(lower)) kind = "fund";
  else if (/od\b|duty\s*leave|attendance/i.test(lower)) kind = "od";
  else if (/sponsor|sponsorship|partner/i.test(lower)) kind = "sponsorship";
  else if (/guest|speaker|resource\s*person|invit|thank/i.test(lower)) kind = "guest";
  else if (/circular|notice/i.test(lower)) kind = "circular";

  if (kind === "circular") {
    const circular = `COLLEGE OF ENGINEERING PERUMON\n${community.toUpperCase()} — OFFICIAL NOTICE\n\nDate: ${todayStr}\n\nNOTICE: ${eventName}\n\nAll students are hereby informed that ${community}, College of Engineering Perumon is organizing "${eventName}" on ${eventDate}${
      matchedEvent?.event_time ? ` at ${matchedEvent.event_time}` : ""
    } in ${venue}.\n\nInterested students are requested to register via the IEprn portal${
      matchedEvent?.slug ? ` (/events/${matchedEvent.slug})` : ""
    }.\n\nCoordinator / Lead\n${community}, College of Engineering Perumon`;
    return `Here is the notice draft. Click **Download PDF** below:\n\n<<<REQUEST\n${circular}\nREQUEST>>>`;
  }

  let subject = `Request for permission to conduct ${eventName}`;
  let body = `With due respect, we, the ${community} team of College of Engineering Perumon, request your kind permission to organize "${eventName}" on ${eventDate} at ${venue}.\n\nThis programme aims to strengthen student innovation, practical skills, and entrepreneurial awareness. We assure you that all activities will be conducted in a disciplined manner without disrupting regular academic schedules.\n\nKindly grant us permission to proceed.`;

  if (kind === "venue") {
    subject = `Request for venue permission (${venue}) for ${eventName}`;
    body = `With due respect, ${community} at College of Engineering Perumon is organizing "${eventName}" on ${eventDate} from ${
      matchedEvent?.event_time || "[Start Time]"
    } to [End Time].\n\nWe kindly request you to grant us permission to use ${venue} along with audio and projector facilities for conducting the session smoothly.\n\nWe take full responsibility for maintaining discipline and cleanliness of the venue.`;
  } else if (kind === "fund") {
    subject = `Request for financial sanction for ${eventName}`;
    body = `With due respect, ${community} at College of Engineering Perumon is organizing "${eventName}" on ${eventDate} at ${venue}.\n\nTo meet essential expenses (certificates, refreshments, logistics, and event materials), we kindly request approval and sanction of Rs. [Amount] from the community fund.\n\nDetailed bills and receipts will be submitted promptly upon completion of the event.`;
  } else if (kind === "od") {
    subject = `Request for Duty Leave for ${eventName}`;
    body = `With due respect, the students listed in the attached attendance-verified Duty Leave sheet actively participated in "${eventName}" organized by ${community} on ${eventDate} during [Period(s) / Forenoon / Full Day].\n\nKindly grant them Duty Leave for the specified periods.`;
  } else if (kind === "sponsorship") {
    subject = `Invitation for Sponsorship Partnership — ${eventName}`;
    body = `Greetings from ${community}, College of Engineering Perumon!\n\nWe are organizing "${eventName}" on ${eventDate} at our campus, bringing together student innovators, builders, and aspiring founders.\n\nWe would be honored to partner with your organization as a sponsor. Your support empowers student talent while providing brand visibility across campus promotions and event deliverables.\n\nWe look forward to collaborating with you.`;
  } else if (kind === "guest") {
    subject = `Invitation to serve as Resource Person / Chief Guest — ${eventName}`;
    body = `Greetings from ${community}, College of Engineering Perumon!\n\nWe are organizing "${eventName}" on ${eventDate} at ${venue} and would be honored to invite you as our Resource Person / Guest Speaker.\n\nYour insights and experience will greatly inspire our students. Kindly let us know your convenience and acceptance.`;
  }

  const recipientBlock =
    kind === "sponsorship"
      ? `To,\n[Sponsor Name / Organization]\n[Address / City]`
      : kind === "guest"
      ? `To,\n[Guest Name & Designation]\n[Organization / Institution]`
      : `To,\nThe Principal\n${principalName}Through the Faculty Coordinator\nCollege of Engineering Perumon, Kollam`;

  const letter = `From,\n[Your Name & Position]\n${community}, IEprn\nCollege of Engineering Perumon\n\n${recipientBlock}\n\nDate: ${todayStr}\n\nSubject: ${subject}\n\nRespected Sir/Madam,\n\n${body}\n\nThanking you.\n\nYours sincerely,\n\n[Your Name]\n[Designation / Community Lead]\n[Contact Number]`;

  return `Here is a ready-to-download formal draft. Click **Download PDF** below:\n\n<<<REQUEST\n${letter}\nREQUEST>>>`;
}

export function replyBuiltInInstant(
  prompt: string,
  ctx: AssistantContextData,
  page: string
): string {
  const q = prompt.trim().toLowerCase();

  // 1. Greetings
  if (/^(hi|hello|hey|good\s*(morning|afternoon|evening)|namaste)\b[!.\s]*$/i.test(q)) {
    return `Hello! I'm the **IEprn AI Assistant** — active immediately with zero downloads.\n\nI can:\n• Check upcoming/past campus events & registration links\n• Guide you on ExeCom, Event Creation, Duty Leave, & Certificates\n• Draft official Principal/Venue/Fund/OD letters as PDF\n• Use your own free **Gmail Gemini Key** if connected above!`;
  }

  // 2. Letter / Request / Circular drafting
  if (
    /write|draft|letter|request|permission|venue|fund|budget|sponsor|sponsorship|od\b|duty\s*leave\s*letter|notice|circular|invitation/i.test(
      q
    ) &&
    !/how\s+do\s+i\s+(generate|download|open|use)\s+duty\s*leave/i.test(q)
  ) {
    return draftRequestLetter(prompt, ctx);
  }

  // 3. Score admin-trained instructions for Q&A / college policies
  if (ctx.instructions.trim()) {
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
      "event",
      "events",
    ]);
    const tokens = q
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !stop.has(w));
    const blocks = ctx.instructions
      .split(/\n{2,}|---/)
      .map((s) => s.trim())
      .filter(Boolean);

    let bestBlock = "";
    let bestScore = 0;
    for (const b of blocks) {
      const lowerB = b.toLowerCase();
      let score = 0;
      for (const t of tokens) {
        if (lowerB.includes(t)) score += 1;
      }
      if (score >= 2 && score > bestScore) {
        bestScore = score;
        bestBlock = b;
      }
    }
    if (bestBlock) return bestBlock;
  }

  // 4. Promo captions / announcements / ideas
  if (/caption|instagram|whatsapp|promo|post|announce|slogan|tagline/i.test(q)) {
    const ev = findMatchingEvent(q, ctx) || ctx.events[0];
    if (ev) {
      return `Here is a ready-to-share **${ev.community}** promo message for **${ev.name}**:\n\n🚀 **${ev.name}** — presented by **${ev.community} CEP**!\n📅 Date: ${
        ev.event_date ?? "TBA"
      }${ev.event_time ? ` · ⏰ ${ev.event_time}` : ""}\n📍 Venue: ${
        ev.venue ?? "Campus Venue"
      }\n\nDon't miss out — register now on the IEprn portal!`;
    }
    return `Tell me which event name or topic you'd like a WhatsApp/Instagram promo caption for, and I'll draft it right away!`;
  }

  // 5. Leadership / Principal / Faculty / ExeCom questions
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
        return `**${matchedComm.short} (${matchedComm.name})** ExeCom team:\n${list}`;
      }
    }
    const parts: string[] = [];
    if (ctx.principal) {
      parts.push(`• **Principal:** ${ctx.principal.name}`);
    }
    if (ctx.faculty.length > 0) {
      parts.push(
        `• **Faculty Leadership:** ${ctx.faculty
          .slice(0, 5)
          .map((f) => `${f.name}${f.designation ? ` (${f.designation})` : ""}`)
          .join(", ")}`
      );
    }
    if (parts.length > 0) {
      return `Here is the current **CEP I&E Leadership**:\n${parts.join("\n")}\n\nVisit the Home page Leadership & ExeCom sections or \`/execom/<community>\` to view full teams.`;
    }
  }

  // 6. ExeCom registration
  if (/execom|apply|join\s+community|executive/i.test(q)) {
    return `To register for **ExeCom**:\n1. Open **Dashboard → ExeCom Applications** (or click **Apply for ExeCom** on any community card on the Home page).\n2. Select your community (IIC, E-Cell, ED Club, R&D Cell, etc.), submit your details, and wait for Admin/Co-admin approval.\n3. Once approved, your Executive Workspace, Event Creation, Participants, Duty Leave, and Certificate tools unlock automatically.`;
  }

  // 7. Create or manage event
  if (/create\s+(an?\s+)?event|new\s+event|schedule\s+event|manage\s+event|coordinator/i.test(q)) {
    return `To **create & manage an event**:\n1. Go to **Dashboard → Create New Event** (\`/events/new\`).\n2. Enter event details, pick **1–2 approved coordinators**, choose Internal registration (collects Name, Gmail ID, Phone Number, Semester, Department, optional Division & Roll No) or Google Form, and submit.\n3. Once published, mark attendance under **Dashboard → Participants**, generate **Duty Leave**, and export **Certificates**.`;
  }

  // 8. Duty Leave workflow
  if (/duty\s*leave|cep\s*duty/i.test(q)) {
    return `To generate **CEP Duty Leave** forms:\n1. Mark attendees **Present** in **Dashboard → Participants** (only marked-present participants appear in Duty Leave).\n2. Open **Dashboard → Duty Leave**, select your event, and enter **Period(s)** (e.g. Period 1–4 or Period 1–7).\n3. Click **Save Edits**, then **Preview**, **Print**, or **Download PDF** for class-wise A4 forms (with single diagonal vacant-row strike-out).`;
  }

  // 9. Certificates workflow
  if (/certificate|winner|volunteer|appreciation|participation/i.test(q)) {
    return `To generate **A4 Landscape Certificates**:\n1. Open **Dashboard → Certificates** and select your event.\n2. Set **Event Title**, **Event Date** (calendar or custom text + toggle checkbox), and **Place / Venue**.\n3. Assign each recipient as **Participant**, **Volunteer**, or **Winner** (with **Winner Position** like 1st Place) and choose **Participation** or **Appreciation**, then export PDF or PNG.`;
  }

  // 10. Password / Profile
  if (/password|profile|reset/i.test(q)) {
    return `To update your **Profile or Password**, open **Profile** (\`/profile\`) from the navbar or Dashboard. If signed out, use **Forgot password?** on \`/auth\`.`;
  }

  // 11. Specific event lookup or Community info
  const specificEvent = findMatchingEvent(q, ctx);
  if (specificEvent) {
    return `**${specificEvent.name}** (${specificEvent.community})\n• **Date:** ${
      specificEvent.event_date ?? "TBA"
    }${specificEvent.event_time ? ` at ${specificEvent.event_time}` : ""}\n• **Venue:** ${
      specificEvent.venue ?? "TBA"
    }\n• **Registration:** ${
      specificEvent.registration_open ? "Open" : "Closed"
    }\n• **Link:** \`/events/${specificEvent.slug ?? ""}\`${
      specificEvent.description ? `\n\n${specificEvent.description.slice(0, 220)}` : ""
    }`;
  }

  const specificComm = findMatchingCommunity(q);
  if (specificComm) {
    const commEvents = ctx.events
      .filter((e) => e.community.toLowerCase() === specificComm.short.toLowerCase())
      .slice(0, 3);
    const evList =
      commEvents.length > 0
        ? `\n\nRecent/Upcoming Events:\n${commEvents
            .map((e) => `• ${e.name} (${e.event_date ?? "TBA"})`)
            .join("\n")}`
        : "";
    return `**${specificComm.short} — ${specificComm.name}**\n${specificComm.tagline}\n• Apply: \`/register/${specificComm.key}\`${evList}`;
  }

  // 12. Communities overview
  if (/communit|clubs?|iic|ecell|ed\s*club|r&d/i.test(q)) {
    return `**IEprn Campus Communities at CEP:**\n${COMMUNITY_LIST.map(
      (c) => `• **${c.short}** — ${c.name}: ${c.tagline}`
    ).join("\n")}`;
  }

  // 13. General upcoming/past events query
  if (/event|upcoming|past|workshop|hackathon|session|register|what'?s\s+next/i.test(q)) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const upcoming = ctx.events.filter(
      (e) => e.status === "published" && (!e.event_date || new Date(e.event_date) >= today)
    );
    if (upcoming.length > 0) {
      const list = upcoming
        .slice(0, 5)
        .map(
          (e) =>
            `• **${e.name}** (${e.community}) — ${e.event_date ?? "Date TBA"}${
              e.venue ? ` @ ${e.venue}` : ""
            } · ${e.registration_open ? "Open" : "Closed"}`
        )
        .join("\n");
      return `Here are the latest **upcoming events** on IEprn:\n${list}\n\nClick any event on the Home page or \`/past-events\` to register.`;
    }
    return `There are no upcoming open events scheduled right now. Browse completed sessions at **Events** (\`/past-events\`) or **Gallery** (\`/gallery\`).`;
  }

  return `I'm active and ready to help on **IEprn** (currently on \`${page}\`)!\n\nTry asking:\n• **"What events are upcoming?"** or ask about any community/event\n• **"Write a venue permission request to the Principal"** (downloads as PDF)\n• **"How do I generate Duty Leave / Certificates?"**\n• Or connect your free **Gmail Gemini Key** (key button above) for open-ended generative Gemini AI using your own Google account credits.`;
}

export async function askAssistant(
  page: string,
  messages: ChatMessage[],
  geminiKey?: string,
  preferredModel?: string
): Promise<{ reply: string; mode: "gemini" | "builtin"; model?: string; warning?: string }> {
  const ctx = await fetchAssistantContext();
  const key = (geminiKey ?? getSavedGeminiKey()).trim();
  const lastUserMsg = [...messages].reverse().find((m) => m.role === "user")?.content || "";

  if (key) {
    try {
      const systemPrompt = await buildSystemPrompt(page, ctx);
      const res = await chatWithGemini(key, systemPrompt, messages, preferredModel);
      return { reply: res.reply, mode: "gemini", model: res.model };
    } catch (err: any) {
      const fallback = replyBuiltInInstant(lastUserMsg, ctx, page);
      return {
        reply: fallback,
        mode: "builtin",
        warning: err?.message || "Gemini key failed; answered with Instant Built-in AI.",
      };
    }
  }

  return {
    reply: replyBuiltInInstant(lastUserMsg, ctx, page),
    mode: "builtin",
  };
}
