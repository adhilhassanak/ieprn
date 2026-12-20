import { supabase } from "@/integrations/supabase/client";
import { COMMUNITY_LIST } from "@/lib/communities";

/**
 * Zero-setup Browser AI Assistant for IEprn:
 * - Zero downloads, zero logins, zero key prompts.
 * - If a build-time VITE_GEMINI_API_KEY is configured, uses Gemini automatically.
 * - Otherwise (and as seamless fallback), answers instantaneously using live portal events,
 *   communities, leadership, ExeCom directory, admin training instructions, letter templates,
 *   and direct clickable page navigation actions.
 */

export const GEMINI_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-2.0-flash",
] as const;

export type ChatMessage = { role: "user" | "assistant"; content: string };

export interface AssistantActionLink {
  label: string;
  to: string;
  hint?: string;
}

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

function getAutoGeminiKey(): string {
  try {
    const envKey = (import.meta as any)?.env?.VITE_GEMINI_API_KEY;
    return typeof envKey === "string" ? envKey.trim() : "";
  } catch {
    return "";
  }
}

export function withActionLinks(text: string, actions: AssistantActionLink[]): string {
  const unique = actions.filter(
    (a, idx, arr) => a.to && a.label && arr.findIndex((x) => x.to === a.to) === idx
  );
  if (unique.length === 0) return text;
  return `${text}\n\n<<<ACTIONS\n${JSON.stringify(unique.slice(0, 4))}\nACTIONS>>>`;
}

const BASE_SYSTEM_PROMPT = `You are the smart AI assistant of IEprn — the Innovation & Entrepreneurship portal of College of Engineering Perumon (CEP).
Help users navigate directly to the right page and complete tasks quickly:
- / -> Home page (upcoming events, past events, communities)
- /auth -> Sign in or Create account
- /dashboard -> Member & Executive Dashboard
- /dashboard?tab=applications -> ExeCom Community Applications
- /dashboard?tab=participants -> Participants & Attendance Marking
- /dashboard?tab=duty-leave -> CEP Duty Leave Generator
- /dashboard?tab=certificates -> A4 Certificate Generator
- /events/new -> Create New Event
- /past-events -> All Past Events
- /gallery -> Event Photo Gallery
- /profile -> Profile & Password Update
- /admin -> Admin Control Panel

Always write clean, well-aligned responses. When relevant, append a <<<ACTIONS ... ACTIONS>>> JSON array of up to 3 navigation shortcuts [{"label":"...", "to":"/path", "hint":"..."}].
When asked to draft a formal college letter or notice, wrap the plain-text letter between <<<REQUEST and REQUEST>>> so the user gets an instant Download PDF button.`;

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
        temperature: 0.6,
        maxOutputTokens: 1400,
      },
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload?.error?.message || `HTTP ${response.status}`);
  }

  const parts = payload?.candidates?.[0]?.content?.parts;
  const text = Array.isArray(parts)
    ? parts
        .map((p: any) => (typeof p?.text === "string" ? p.text : ""))
        .join("")
        .trim()
    : "";

  if (!text) throw new Error("Empty response");
  return text;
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

function draftRequestLetter(prompt: string, ctx: AssistantContextData): string {
  const lower = prompt.toLowerCase();
  const matchedEvent = findMatchingEvent(lower, ctx);
  const matchedComm = findMatchingCommunity(lower);
  const eventName = matchedEvent?.name || "[Event / Programme Name]";
  const community = matchedEvent?.community || matchedComm?.short || "I&E / ExeCom";
  const eventDate = matchedEvent?.event_date ? formatReadableDate(matchedEvent.event_date) : "[Date]";
  const venue = matchedEvent?.venue || "[Seminar Hall / Auditorium / Lab]";
  const principalName = ctx.principal?.name ? `${ctx.principal.name}\n` : "";
  const todayStr = new Date().toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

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
      return withActionLinks(
        `Here is your draft letter ready to download as PDF:\n\n<<<REQUEST\n${filled}\nREQUEST>>>`,
        [{ label: "Open Dashboard", to: "/dashboard", hint: "Manage your event & documents" }]
      );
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
    } in ${venue}.\n\nInterested students are requested to register on the IEprn portal.\n\nCoordinator / Lead\n${community}, College of Engineering Perumon`;
    return `Here is your official notice. Click **Download PDF** below:\n\n<<<REQUEST\n${circular}\nREQUEST>>>`;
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

  return withActionLinks(
    `Here is your formatted letter. Click **Download PDF** below to save it:\n\n<<<REQUEST\n${letter}\nREQUEST>>>`,
    kind === "od"
      ? [{ label: "Open Duty Leave Generator", to: "/dashboard?tab=duty-leave", hint: "Generate class-wise A4 forms" }]
      : [{ label: "Open Dashboard", to: "/dashboard", hint: "Manage your events & letters" }]
  );
}

export function replyBuiltInInstant(
  prompt: string,
  ctx: AssistantContextData,
  page: string
): string {
  const q = prompt.trim().toLowerCase();

  // 1. Greetings
  if (/^(hi|hello|hey|good\s*(morning|afternoon|evening)|namaste)\b[!.\s]*$/i.test(q)) {
    return withActionLinks(
      `Hello! I can help you find events, jump directly to any dashboard tool, or draft official college request letters as PDF.`,
      [
        { label: "Create New Event", to: "/events/new", hint: "Launch event form" },
        { label: "Duty Leave Forms", to: "/dashboard?tab=duty-leave", hint: "A4 class sheets" },
        { label: "Past Events", to: "/past-events", hint: "Browse archive" },
      ]
    );
  }

  // 2. Formal Request Letters / Notices
  if (
    /write|draft|letter|request|permission|venue|fund|budget|sponsor|sponsorship|od\b|duty\s*leave\s*letter|notice|circular|invitation/i.test(
      q
    ) &&
    !/how\s+do\s+i\s+(generate|download|open|use)\s+duty\s*leave/i.test(q)
  ) {
    return draftRequestLetter(prompt, ctx);
  }

  // 3. Direct Navigation Requests ("open ...", "go to ...", "where is ...")
  if (/^(open|go\s*to|take\s*me\s*to|show\s*me|where\s*(is|can\s*i)|navigate)\b/i.test(q)) {
    if (/gallery|photo/i.test(q)) {
      return withActionLinks(`Open the **Event Gallery** to browse campus photos and event moments.`, [
        { label: "Open Gallery", to: "/gallery", hint: "Browse campus photos" },
      ]);
    }
    if (/past\s*event|archive/i.test(q)) {
      return withActionLinks(`Browse all completed workshops and sessions in **Past Events**.`, [
        { label: "View Past Events", to: "/past-events", hint: "All completed events" },
      ]);
    }
    if (/profile|password/i.test(q)) {
      return withActionLinks(`Update your personal profile or change your password on the **Profile** page.`, [
        { label: "Open Profile", to: "/profile", hint: "Edit profile & password" },
      ]);
    }
    if (/admin/i.test(q)) {
      return withActionLinks(`Open the **Admin Control Panel** to review applications, events, and settings.`, [
        { label: "Open Admin Panel", to: "/admin", hint: "Admin workspace" },
      ]);
    }
    if (/login|sign\s*in|sign\s*up|register\s*account/i.test(q)) {
      return withActionLinks(`Sign in or create a new IEprn portal account on the **Login** page.`, [
        { label: "Go to Login / Sign Up", to: "/auth", hint: "Email & password access" },
      ]);
    }
  }

  // 4. Create or Manage Event (direct button + crisp steps)
  if (/create|new\s*event|schedule\s*event|manage\s*event|whee\s+to\s+create|where\s+to\s+create/i.test(q)) {
    return withActionLinks(
      `To **create & manage an event**:\n1. Open **Create New Event** using the button below.\n2. Fill in event details, select **1–2 approved coordinators**, and choose Internal registration or Google Form.\n3. Once published, mark attendance under **Participants** and export **Duty Leave** or **Certificates**.`,
      [
        { label: "Create New Event", to: "/events/new", hint: "Open event creation form" },
        { label: "Open Participants", to: "/dashboard?tab=participants", hint: "Attendance & list" },
        { label: "Open Dashboard", to: "/dashboard", hint: "Manage your events" },
      ]
    );
  }

  // 5. Duty Leave workflow
  if (/duty\s*leave|cep\s*duty/i.test(q)) {
    return withActionLinks(
      `To generate **CEP Duty Leave** sheets:\n1. Open **Participants** and mark attending students **Present**.\n2. Switch to **Duty Leave**, pick your event, and set the **Period(s)** (e.g. Forenoon P1–P4 or Full Day P1–P7).\n3. Click **Save Edits**, then **Preview** or **Download PDF** for class-wise A4 sheets.`,
      [
        { label: "Open Duty Leave Generator", to: "/dashboard?tab=duty-leave", hint: "Generate A4 PDF sheets" },
        { label: "Mark Attendance First", to: "/dashboard?tab=participants", hint: "Eligible present list" },
      ]
    );
  }

  // 6. Certificates workflow
  if (/certificate|winner|volunteer|appreciation|participation/i.test(q)) {
    return withActionLinks(
      `To create **A4 Landscape Certificates**:\n1. Open the **Certificate Studio** tab.\n2. Choose your event, set **Event Date** and **Place / Venue**, and assign **Participant**, **Volunteer**, or **Winner** (with position).\n3. Export separate **Participation** or **Appreciation** PDFs or PNGs.`,
      [
        { label: "Open Certificate Studio", to: "/dashboard?tab=certificates", hint: "Design & export PDF/PNG" },
      ]
    );
  }

  // 7. ExeCom Registration
  if (/execom|apply|join\s*(a\s*)?(community|club)|executive/i.test(q)) {
    return withActionLinks(
      `To apply for **ExeCom**:\n1. Open **ExeCom Applications** in your Dashboard.\n2. Pick a community (IIC, E-Cell, ED Club, R&D Cell, etc.) and submit your application.\n3. Once approved, your Event, Participants, Duty Leave, and Certificate tools unlock automatically.`,
      [
        { label: "Open ExeCom Applications", to: "/dashboard?tab=applications", hint: "Apply to join a club" },
        { label: "Explore Clubs on Home", to: "/", hint: "View all communities" },
      ]
    );
  }

  // 8. Participants / Attendance
  if (/participant|attendance|mark\s*present|delete\s*participant/i.test(q)) {
    return withActionLinks(
      `View registered students, mark **Present** attendance for Duty Leave, or remove entries in the **Participants** tab.`,
      [
        { label: "Open Participants & Attendance", to: "/dashboard?tab=participants", hint: "View & mark attendance" },
      ]
    );
  }

  // 9. Password / Profile / Gallery
  if (/password|profile|reset/i.test(q)) {
    return withActionLinks(
      `Update your name, semester, or password on your **Profile** page.`,
      [{ label: "Open Profile Settings", to: "/profile", hint: "Update profile & password" }]
    );
  }
  if (/gallery|photo|highlight/i.test(q)) {
    return withActionLinks(
      `Browse photos and highlights from past CEP events in the **Gallery**.`,
      [{ label: "Open Gallery", to: "/gallery", hint: "Event snapshots" }]
    );
  }

  // 10. Promo captions
  if (/caption|instagram|whatsapp|promo|post|announce|slogan|tagline/i.test(q)) {
    const ev = findMatchingEvent(q, ctx) || ctx.events[0];
    if (ev) {
      return withActionLinks(
        `Here is a promo message for **${ev.name}**:\n\n**${ev.name}** — presented by **${ev.community} CEP**\n• **Date:** ${formatReadableDate(ev.event_date)}${
          ev.event_time ? ` · ${ev.event_time}` : ""
        }\n• **Venue:** ${compactVenue(ev.venue)}\n\nRegister now on the IEprn portal!`,
        ev.slug
          ? [{ label: `Open ${ev.name}`, to: `/events/${ev.slug}`, hint: "View event page" }]
          : []
      );
    }
    return `Tell me the event name and I'll write a ready-to-share promo message.`;
  }

  // 11. Admin-trained custom college answers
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

  // 12. Leadership / Principal / Faculty / ExeCom questions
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
        return withActionLinks(
          `**${matchedComm.short} (${matchedComm.name})** ExeCom Team:\n${list}`,
          [{ label: `View All ${matchedComm.short} Members`, to: `/execom/${matchedComm.key}`, hint: "Open ExeCom directory" }]
        );
      }
    }
    const parts: string[] = [];
    if (ctx.principal) parts.push(`• **Principal:** ${ctx.principal.name}`);
    if (ctx.faculty.length > 0) {
      parts.push(
        `• **Faculty Leadership:** ${ctx.faculty
          .slice(0, 5)
          .map((f) => `${f.name}${f.designation ? ` (${f.designation})` : ""}`)
          .join(", ")}`
      );
    }
    if (parts.length > 0) {
      return withActionLinks(
        `Here is the current **CEP I&E Leadership**:\n${parts.join("\n")}`,
        [{ label: "View Leadership & Teams", to: "/", hint: "Scroll to Leadership on Home" }]
      );
    }
  }

  // 13. Specific event lookup
  const specificEvent = findMatchingEvent(q, ctx);
  if (specificEvent) {
    return withActionLinks(
      `**${specificEvent.name}** (${specificEvent.community})\n• **Date:** ${formatReadableDate(
        specificEvent.event_date
      )}${specificEvent.event_time ? ` at ${specificEvent.event_time}` : ""}\n• **Venue:** ${compactVenue(
        specificEvent.venue
      )}\n• **Registration:** ${specificEvent.registration_open ? "Open" : "Closed"}${
        specificEvent.description ? `\n\n${specificEvent.description.slice(0, 180)}` : ""
      }`,
      specificEvent.slug
        ? [{ label: "Open Event Page", to: `/events/${specificEvent.slug}`, hint: "View details & register" }]
        : [{ label: "Browse All Events", to: "/past-events" }]
    );
  }

  // 14. Community lookup
  const specificComm = findMatchingCommunity(q);
  if (specificComm) {
    const commEvents = ctx.events
      .filter((e) => e.community.toLowerCase() === specificComm.short.toLowerCase())
      .slice(0, 3);
    const evList =
      commEvents.length > 0
        ? `\n\n**Recent Events:**\n${commEvents
            .map((e) => `• **${e.name}** — ${formatReadableDate(e.event_date)}`)
            .join("\n")}`
        : "";
    return withActionLinks(
      `**${specificComm.short} — ${specificComm.name}**\n${specificComm.tagline}${evList}`,
      [
        { label: `View ${specificComm.short} ExeCom`, to: `/execom/${specificComm.key}`, hint: "Team members" },
        ...(specificComm.site_url
          ? []
          : [{ label: `Apply for ${specificComm.short}`, to: `/register/${specificComm.key}`, hint: "ExeCom form" }]),
      ]
    );
  }

  // 15. General upcoming/past events query
  if (/event|upcoming|past|workshop|hackathon|session|register|what'?s\s+next/i.test(q)) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const upcoming = ctx.events.filter(
      (e) => e.status === "published" && (!e.event_date || new Date(e.event_date) >= today)
    );
    if (upcoming.length > 0) {
      const list = upcoming
        .slice(0, 4)
        .map(
          (e) =>
            `• **${e.name}** (${e.community}) — ${formatReadableDate(e.event_date)} · ${compactVenue(
              e.venue
            )} · **${e.registration_open ? "Open" : "Closed"}**`
        )
        .join("\n");
      const actions: AssistantActionLink[] = upcoming
        .filter((e) => e.slug)
        .slice(0, 2)
        .map((e) => ({
          label: `Open ${e.name.length > 26 ? `${e.name.slice(0, 24)}...` : e.name}`,
          to: `/events/${e.slug}`,
          hint: "Register or view details",
        }));
      actions.push({ label: "All Past Events", to: "/past-events", hint: "Browse archive" });

      return withActionLinks(`**Upcoming Events on IEprn:**\n${list}`, actions);
    }

    return withActionLinks(
      `There are no upcoming open events scheduled right now. You can browse completed sessions or create a new event.`,
      [
        { label: "Browse Past Events", to: "/past-events", hint: "Completed events" },
        { label: "View Gallery", to: "/gallery", hint: "Campus highlights" },
      ]
    );
  }

  // 16. Helpful default directory response
  return withActionLinks(
    `I can take you straight to any tool or answer questions about **IEprn** (currently on \`${page}\`). Pick a quick action below or ask me anything:`,
    [
      { label: "Create New Event", to: "/events/new", hint: "Schedule an event" },
      { label: "Duty Leave Forms", to: "/dashboard?tab=duty-leave", hint: "Class-wise PDFs" },
      { label: "Certificate Studio", to: "/dashboard?tab=certificates", hint: "Participation & awards" },
      { label: "Past Events", to: "/past-events", hint: "Event archive" },
    ]
  );
}

export async function askAssistant(
  page: string,
  messages: ChatMessage[]
): Promise<{ reply: string }> {
  const ctx = await fetchAssistantContext();
  const autoKey = getAutoGeminiKey();
  const lastUserMsg = [...messages].reverse().find((m) => m.role === "user")?.content || "";

  if (autoKey) {
    for (const model of GEMINI_MODELS) {
      try {
        const systemPrompt = await buildSystemPrompt(page, ctx);
        const reply = await callGeminiModel(autoKey, model, systemPrompt, messages);
        return { reply };
      } catch {
        // Silently try next model or fall back to built-in instant engine
      }
    }
  }

  return {
    reply: replyBuiltInInstant(lastUserMsg, ctx, page),
  };
}
