import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import {
  askAssistant,
  clearAiConfig,
  getSavedAiConfig,
  saveAiConfig,
  verifyAiProviderKey,
  type AiProviderMode,
  type AssistantActionLink,
  type ChatMessage,
} from "@/lib/localAi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  RotateCcw,
  Send,
  Settings2,
  X,
} from "lucide-react";
import { jsPDF } from "jspdf";

const QUICK = [
  "What events are upcoming?",
  "Where to create a new event?",
  "How do I generate Duty Leave?",
  "Write a venue permission request to the Principal",
];

function downloadPdf(text: string) {
  const cleanText = text
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .trim();

  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const marginX = 56;
  const maxWidth = 595 - marginX * 2;
  let y = 58;

  const lines = cleanText.split("\n");
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      y += 10;
      continue;
    }

    const isHeading = /^(COLLEGE OF ENGINEERING|Subject:|NOTICE:|From,|To,|Respected|Date:)/i.test(
      trimmed
    );
    doc.setFont("times", isHeading ? "bold" : "normal");
    doc.setFontSize(isHeading && /^COLLEGE OF ENGINEERING/i.test(trimmed) ? 13 : 11.5);

    const wrapped = doc.splitTextToSize(trimmed, maxWidth);
    for (const wLine of wrapped) {
      if (y > 780) {
        doc.addPage();
        y = 58;
      }
      doc.text(wLine, marginX, y);
      y += 16.5;
    }
  }
  doc.save("official_request.pdf");
}

function renderInlineFormatted(text: string) {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith("**") && tok.endsWith("**") && tok.length > 4) {
      return (
        <strong key={i} className="font-semibold text-slate-900">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith("`") && tok.endsWith("`") && tok.length > 2) {
      return (
        <span
          key={i}
          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-blue-700"
        >
          {tok.slice(1, -1)}
        </span>
      );
    }
    return <span key={i}>{tok}</span>;
  });
}

function FormattedProse({ text }: { text: string }) {
  const lines = text.trim().split("\n");
  return (
    <div className="space-y-1.5 text-[13px] leading-relaxed text-slate-700">
      {lines.map((raw, idx) => {
        const line = raw.trim();
        if (!line) return <div key={idx} className="h-1" />;

        if (line.startsWith("•") || line.startsWith("- ")) {
          const content = line.replace(/^[•\-]\s*/, "");
          return (
            <div key={idx} className="flex items-start gap-2 pl-0.5">
              <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-blue-600 shrink-0" />
              <div className="flex-1 min-w-0">{renderInlineFormatted(content)}</div>
            </div>
          );
        }

        const numMatch = line.match(/^(\d+\.)\s+(.*)$/);
        if (numMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-0.5">
              <span className="font-bold text-blue-700 tabular-nums shrink-0">{numMatch[1]}</span>
              <div className="flex-1 min-w-0">{renderInlineFormatted(numMatch[2])}</div>
            </div>
          );
        }

        return <div key={idx}>{renderInlineFormatted(line)}</div>;
      })}
    </div>
  );
}

function parseAssistantMessage(raw: string): {
  bodyWithoutActions: string;
  actions: AssistantActionLink[];
} {
  let body = raw;
  let actions: AssistantActionLink[] = [];
  const actionMatch = body.match(/<<<ACTIONS\s*([\s\S]*?)\s*ACTIONS>>>/);
  if (actionMatch) {
    body = body.replace(actionMatch[0], "").trim();
    try {
      const parsed = JSON.parse(actionMatch[1]);
      if (Array.isArray(parsed)) {
        actions = parsed.filter(
          (a) => a && typeof a.label === "string" && typeof a.to === "string"
        );
      }
    } catch {
      actions = [];
    }
  }
  return { bodyWithoutActions: body, actions };
}

function Bubble({
  m,
  onNavigate,
}: {
  m: ChatMessage & { note?: string };
  onNavigate: (to: string) => void;
}) {
  const [copied, setCopied] = useState(false);

  if (m.role === "user") {
    return (
      <div className="ml-auto max-w-[86%] rounded-2xl rounded-br-sm bg-blue-600 px-3.5 py-2.5 text-[13px] font-medium text-white shadow-sm">
        {m.content}
      </div>
    );
  }

  const { bodyWithoutActions, actions } = parseAssistantMessage(m.content);
  const parts = bodyWithoutActions.split(/<<<REQUEST|REQUEST>>>/);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(
        bodyWithoutActions.replace(/<<<REQUEST\s*|\s*REQUEST>>>/g, "").trim()
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="mr-auto max-w-[94%] rounded-2xl rounded-bl-sm border border-slate-200 bg-white p-3.5 shadow-sm space-y-2.5">
      {m.note && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800">
          {m.note}
        </div>
      )}

      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <div
            key={i}
            className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 text-slate-900"
          >
            <div className="font-serif text-[12px] leading-relaxed whitespace-pre-wrap">
              {p.trim()}
            </div>
            <Button
              size="sm"
              className="mt-3 h-8 bg-blue-600 text-white hover:bg-blue-700 text-xs font-semibold"
              onClick={() => downloadPdf(p)}
            >
              <Download className="h-3.5 w-3.5 mr-1.5" />
              Download PDF
            </Button>
          </div>
        ) : (
          p.trim() && <FormattedProse key={i} text={p} />
        )
      )}

      {actions.length > 0 && (
        <div className="pt-1.5 space-y-1.5">
          {actions.map((act) => (
            <button
              key={act.to}
              type="button"
              onClick={() => onNavigate(act.to)}
              className="group flex w-full items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/80 px-3 py-2 text-left hover:border-blue-400 hover:bg-blue-100/70 transition-colors"
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-blue-800 truncate">{act.label}</div>
                {act.hint && (
                  <div className="text-[10.5px] text-blue-700/80 truncate">{act.hint}</div>
                )}
              </div>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-blue-600 transition-transform group-hover:translate-x-0.5" />
            </button>
          ))}
        </div>
      )}

      <div className="flex justify-end pt-0.5">
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 text-[10.5px] font-medium text-slate-400 hover:text-slate-700 transition-colors"
          title="Copy text"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-blue-600" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              Copy
            </>
          )}
        </button>
      </div>
    </div>
  );
}

export function AiAssistant() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Array<ChatMessage & { note?: string }>>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);

  const initialCfg = getSavedAiConfig();
  const [provider, setProvider] = useState<AiProviderMode>(initialCfg.provider);
  const [accountEmail, setAccountEmail] = useState<string>(
    initialCfg.email || user?.email || ""
  );
  const [geminiKey, setGeminiKey] = useState<string>(initialCfg.geminiKey);
  const [openaiKey, setOpenaiKey] = useState<string>(initialCfg.openaiKey);
  const [showSettings, setShowSettings] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const { pathname } = useLocation();
  const navigate = useNavigate();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (user?.email && !accountEmail) {
      setAccountEmail(user.email);
    }
  }, [user?.email]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, busy]);

  if (pathname.startsWith("/site/")) return null;

  const handleNavigate = (to: string) => {
    navigate(to);
  };

  const handleSaveAccount = async () => {
    if (provider === "auto") {
      saveAiConfig({ provider: "auto", email: accountEmail, geminiKey, openaiKey });
      setStatusMsg({ ok: true, text: "Using automatic IEprn AI (no login required)." });
      window.setTimeout(() => setShowSettings(false), 700);
      return;
    }

    if (accountEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(accountEmail.trim())) {
      setStatusMsg({ ok: false, text: "Enter a valid Gmail / account email." });
      return;
    }

    const activeKey = provider === "gemini" ? geminiKey : openaiKey;
    setVerifying(true);
    setStatusMsg(null);
    const check = await verifyAiProviderKey(provider, activeKey);
    setVerifying(false);

    if (!check.ok) {
      setStatusMsg({ ok: false, text: check.error || "Connection check failed." });
      return;
    }

    saveAiConfig({ provider, email: accountEmail, geminiKey, openaiKey });
    setStatusMsg({
      ok: true,
      text: `Connected ${provider === "gemini" ? "Google Gemini" : "ChatGPT"} (${check.model})${
        accountEmail.trim() ? ` as ${accountEmail.trim()}` : ""
      }!`,
    });
    window.setTimeout(() => setShowSettings(false), 900);
  };

  const handleResetAccount = () => {
    clearAiConfig();
    setProvider("auto");
    setGeminiKey("");
    setOpenaiKey("");
    setAccountEmail(user?.email || "");
    setStatusMsg({ ok: true, text: "Switched back to Automatic IEprn AI." });
  };

  const send = async (text?: string) => {
    const t = (text ?? input).trim();
    if (!t || busy) return;

    const nextHistory: ChatMessage[] = [
      ...msgs.map(({ role, content }) => ({ role, content })),
      { role: "user", content: t },
    ];
    setMsgs((prev) => [...prev, { role: "user", content: t }]);
    setInput("");
    setBusy(true);

    try {
      const res = await askAssistant(pathname, nextHistory, {
        provider,
        geminiKey,
        openaiKey,
      });
      setMsgs((prev) => [...prev, { role: "assistant", content: res.reply, note: res.note }]);
      if (res.navigateTo) {
        navigate(res.navigateTo);
      }
    } catch {
      setMsgs((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "Sorry, something went wrong. Please try again.",
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const providerLabel =
    provider === "gemini" && geminiKey
      ? `Gemini${accountEmail ? ` · ${accountEmail}` : ""}`
      : provider === "openai" && openaiKey
      ? `ChatGPT${accountEmail ? ` · ${accountEmail}` : ""}`
      : "Direct navigation, events & letters";

  return (
    <>
      {!open && (
        <button
          aria-label="Open AI assistant"
          onClick={() => setOpen(true)}
          className="fixed bottom-5 right-5 z-50 h-13 w-13 rounded-full bg-gradient-emerald text-primary-foreground shadow-glow-emerald grid place-items-center hover:scale-105 transition-smooth print:hidden p-3.5"
        >
          <Bot className="h-6 w-6" />
        </button>
      )}
      {open && (
        <div className="fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] max-w-sm h-[75vh] max-h-[640px] flex flex-col rounded-2xl border border-border bg-white shadow-2xl print:hidden overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-slate-50">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-blue-600 text-white shadow-sm">
                <Bot className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900 truncate">IEprn Assistant</div>
                <div className="text-[11px] font-medium text-slate-500 truncate">
                  {providerLabel}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setStatusMsg(null);
                  setShowSettings((v) => !v);
                }}
                aria-label="Gemini Account Login"
                title="Login with Gemini account (Optional)"
                className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-smooth ${
                  showSettings || provider !== "auto"
                    ? "bg-blue-100 text-blue-700"
                    : "text-slate-600 hover:bg-slate-200/70 hover:text-slate-900"
                }`}
              >
                {provider === "gemini" ? "Gemini ✓" : "Gemini"}
              </button>
              {msgs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMsgs([])}
                  aria-label="New chat"
                  title="Clear chat"
                  className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 transition-smooth"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                aria-label="Close assistant"
                onClick={() => setOpen(false)}
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 transition-smooth"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Optional AI Account Drawer (Gmail Gemini or ChatGPT) */}
          {showSettings && (
            <div className="border-b border-border bg-slate-50 p-3.5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">AI Engine / Account (Optional)</span>
                {provider !== "auto" && (
                  <button
                    type="button"
                    onClick={handleResetAccount}
                    className="text-[11px] font-semibold text-slate-500 hover:text-red-600"
                  >
                    Use Auto
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: "auto", label: "Auto (Free)" },
                    { id: "gemini", label: "Gmail Gemini" },
                    { id: "openai", label: "ChatGPT" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setProvider(opt.id);
                      setStatusMsg(null);
                    }}
                    className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                      provider === opt.id
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:border-blue-300"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {provider !== "auto" && (
                <div className="space-y-2 pt-0.5">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600">
                      {provider === "gemini" ? "Gmail ID" : "ChatGPT Email ID"}
                    </label>
                    <Input
                      type="email"
                      value={accountEmail}
                      onChange={(e) => setAccountEmail(e.target.value)}
                      placeholder="yourname@gmail.com"
                      className="mt-1 h-8 text-xs bg-white"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-semibold text-slate-600">
                        {provider === "gemini" ? "Gemini Key (Google AI Studio)" : "OpenAI API Key"}
                      </label>
                      <a
                        href={
                          provider === "gemini"
                            ? "https://aistudio.google.com/apikey"
                            : "https://platform.openai.com/api-keys"
                        }
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-blue-600 hover:underline"
                      >
                        Get Key
                        <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    </div>
                    <div className="mt-1 flex items-center gap-1.5">
                      <Input
                        type="password"
                        value={provider === "gemini" ? geminiKey : openaiKey}
                        onChange={(e) =>
                          provider === "gemini"
                            ? setGeminiKey(e.target.value)
                            : setOpenaiKey(e.target.value)
                        }
                        placeholder={provider === "gemini" ? "AIza..." : "sk-..."}
                        className="h-8 text-xs font-mono bg-white"
                      />
                      <Button
                        type="button"
                        size="sm"
                        disabled={verifying}
                        onClick={() => void handleSaveAccount()}
                        className="h-8 px-3 text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 shrink-0"
                      >
                        {verifying ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Connect"}
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {statusMsg && (
                <div
                  className={`flex items-center gap-1.5 text-[11px] font-semibold ${
                    statusMsg.ok ? "text-blue-700" : "text-red-600"
                  }`}
                >
                  {statusMsg.ok && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                  <span>{statusMsg.text}</span>
                </div>
              )}
            </div>
          )}

          {/* Chat Feed */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-50/60">
            {msgs.length === 0 && (
              <div className="space-y-2.5">
                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 text-xs text-slate-600 leading-relaxed shadow-sm">
                  Hi! Ask me to open any event page (e.g. &ldquo;Open Figma Workshop&rdquo;), jump straight to Dashboard tools, or generate official PDF request letters.
                </div>
                <div className="space-y-1.5">
                  {QUICK.map((q) => (
                    <button
                      key={q}
                      onClick={() => void send(q)}
                      className="flex w-full items-center justify-between gap-2 text-left text-xs font-medium rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-800 transition-smooth"
                    >
                      <span>{q}</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    </button>
                  ))}
                </div>
              </div>
            )}
            {msgs.map((m, i) => (
              <Bubble key={i} m={m} onNavigate={handleNavigate} />
            ))}
            {busy && (
              <div className="text-xs text-slate-500 flex items-center gap-1.5 px-1">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                Finding answer…
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Input */}
          <div className="p-2.5 border-t border-border bg-white flex gap-2">
            <Textarea
              rows={1}
              value={input}
              placeholder="Ask anything or type an event name…"
              className="min-h-[40px] resize-none bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400"
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
            />
            <Button
              size="icon"
              onClick={() => void send()}
              disabled={busy || !input.trim()}
              aria-label="Send"
              className="shrink-0 bg-blue-600 text-white hover:bg-blue-700"
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
