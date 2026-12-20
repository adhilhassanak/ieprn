import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  GEMINI_MODELS,
  askAssistant,
  clearSavedGeminiKey,
  getSavedGeminiKey,
  getSavedGeminiModel,
  setSavedGeminiKey,
  setSavedGeminiModel,
  verifyGeminiKey,
  type ChatMessage,
} from "@/lib/localAi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { jsPDF } from "jspdf";

const QUICK = [
  "What events are upcoming?",
  "How do I register for ExeCom?",
  "Write a venue permission request to the Principal",
  "Write a fund request letter for our event",
];

function downloadPdf(text: string) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  doc.setFont("times", "normal");
  doc.setFontSize(12);
  const lines = doc.splitTextToSize(text.trim(), 515);
  let y = 60;
  for (const l of lines) {
    if (y > 790) {
      doc.addPage();
      y = 60;
    }
    doc.text(l, 40, y);
    y += 18;
  }
  doc.save("request.pdf");
}

function Bubble({
  m,
}: {
  m: ChatMessage & { note?: string; mode?: "gemini" | "builtin" };
}) {
  const [copied, setCopied] = useState(false);
  const parts = m.content.split(/<<<REQUEST|REQUEST>>>/);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(
        m.content.replace(/<<<REQUEST\s*|\s*REQUEST>>>/g, "").trim()
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div
      className={`group relative max-w-[90%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap ${
        m.role === "user"
          ? "ml-auto bg-primary text-primary-foreground shadow-sm"
          : "bg-secondary/90 text-foreground border border-border"
      }`}
    >
      {m.note && (
        <div className="mb-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-medium text-amber-200">
          {m.note}
        </div>
      )}
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <div
            key={i}
            className="my-2 rounded-lg border border-border bg-white p-3 text-slate-900 shadow-sm"
          >
            <div className="font-serif text-[13px] whitespace-pre-wrap">{p.trim()}</div>
            <Button
              size="sm"
              className="mt-2 bg-blue-600 text-white hover:bg-blue-700"
              onClick={() => downloadPdf(p)}
            >
              <Download className="h-3.5 w-3.5 mr-1" />
              Download PDF
            </Button>
          </div>
        ) : (
          <span key={i}>{p.trim()}</span>
        )
      )}

      {m.role === "assistant" && (
        <div className="mt-1.5 pt-1 border-t border-border/50 flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
          <span>{m.mode === "gemini" ? "Powered by your Gmail Gemini" : "Instant Built-in AI"}</span>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
            title="Copy response"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-sky-300" />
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
      )}
    </div>
  );
}

export function AiAssistant() {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<
    Array<ChatMessage & { note?: string; mode?: "gemini" | "builtin" }>
  >([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);

  const [geminiKey, setGeminiKey] = useState<string>(() => getSavedGeminiKey());
  const [keyDraft, setKeyDraft] = useState<string>(() => getSavedGeminiKey());
  const [selectedModel, setSelectedModel] = useState<string>(() => getSavedGeminiModel());
  const [showKeySetup, setShowKeySetup] = useState(false);
  const [verifyingKey, setVerifyingKey] = useState(false);
  const [keyStatus, setKeyStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  const { pathname } = useLocation();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, busy]);

  if (pathname.startsWith("/site/")) return null;

  const handleSaveKey = async () => {
    const clean = keyDraft.trim();
    if (!clean) {
      clearSavedGeminiKey();
      setGeminiKey("");
      setKeyStatus({ ok: true, msg: "Key cleared. Using Instant Built-in AI." });
      return;
    }

    setVerifyingKey(true);
    setKeyStatus(null);
    const check = await verifyGeminiKey(clean, selectedModel);
    setVerifyingKey(false);

    if (!check.ok) {
      setKeyStatus({
        ok: false,
        msg: check.error || "Key check failed. Make sure you copied a valid Gemini API key.",
      });
      return;
    }

    setSavedGeminiKey(clean);
    setGeminiKey(clean);
    if (check.model) {
      setSelectedModel(check.model);
      setSavedGeminiModel(check.model);
    }
    setKeyStatus({
      ok: true,
      msg: `Connected! Using your Gmail Gemini (${check.model || selectedModel}).`,
    });
    window.setTimeout(() => setShowKeySetup(false), 900);
  };

  const handleRemoveKey = () => {
    clearSavedGeminiKey();
    setGeminiKey("");
    setKeyDraft("");
    setKeyStatus({ ok: true, msg: "Disconnected. Using Instant Built-in AI." });
  };

  const send = async (text?: string) => {
    const t = (text ?? input).trim();
    if (!t || busy) return;

    const historyForModel: ChatMessage[] = [
      ...msgs.map(({ role, content }) => ({ role, content })),
      { role: "user", content: t },
    ];
    setMsgs((prev) => [...prev, { role: "user", content: t }]);
    setInput("");
    setBusy(true);

    try {
      const res = await askAssistant(pathname, historyForModel, geminiKey, selectedModel);
      if (res.model) {
        setSelectedModel(res.model);
        setSavedGeminiModel(res.model);
      }
      setMsgs((prev) => [
        ...prev,
        {
          role: "assistant",
          content: res.reply,
          note: res.warning,
          mode: res.mode,
        },
      ]);
    } catch (e: any) {
      setMsgs((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `Could not answer right now: ${e?.message || "Please try again."}`,
          mode: "builtin",
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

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
        <div className="fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] max-w-sm h-[75vh] max-h-[640px] flex flex-col rounded-2xl border border-border bg-card shadow-2xl print:hidden overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-border bg-secondary/70">
            <div className="flex items-center gap-2 min-w-0">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-primary/20 text-primary">
                <Bot className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-bold text-foreground truncate">IEprn AI Assistant</div>
                <div className="text-[10px] font-medium text-muted-foreground flex items-center gap-1 truncate">
                  <Sparkles className="h-2.5 w-2.5 text-primary shrink-0" />
                  {geminiKey ? `Gmail Gemini (${selectedModel})` : "Instant AI Active · Zero Download"}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setKeyStatus(null);
                  setShowKeySetup((v) => !v);
                }}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
                  geminiKey
                    ? "border-primary/40 bg-primary/15 text-primary"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
                title="Connect your own free Gmail Gemini API key"
              >
                <KeyRound className="h-3 w-3" />
                <span>{geminiKey ? "Gemini ✓" : "Gmail Key"}</span>
              </button>
              {msgs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMsgs([])}
                  aria-label="New chat"
                  title="Clear chat"
                  className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground transition-smooth"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                aria-label="Close assistant"
                onClick={() => setOpen(false)}
                className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground transition-smooth"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Gmail Gemini API Key Drawer */}
          {showKeySetup && (
            <div className="border-b border-border bg-secondary/40 p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-foreground">Use Your Own Gmail Gemini Credits</span>
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline shrink-0"
                >
                  Get Free Key
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <p className="text-[11px] text-muted-foreground leading-snug">
                Paste your free Google AI Studio key from your Gmail account (kept only in this browser — zero portal credits).
              </p>
              <div className="flex items-center gap-1.5">
                <Input
                  type="password"
                  value={keyDraft}
                  onChange={(e) => setKeyDraft(e.target.value)}
                  placeholder="AIza..."
                  className="h-8 text-xs bg-background font-mono"
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={verifyingKey}
                  onClick={() => void handleSaveKey()}
                  className="h-8 px-3 text-xs font-semibold bg-primary text-primary-foreground shrink-0"
                >
                  {verifyingKey ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Save"}
                </Button>
                {geminiKey && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={handleRemoveKey}
                    className="h-8 px-2 text-destructive hover:bg-destructive/15"
                    title="Disconnect Gmail Gemini key"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] text-muted-foreground">Gemini Model:</label>
                <select
                  value={selectedModel}
                  onChange={(e) => {
                    setSelectedModel(e.target.value);
                    setSavedGeminiModel(e.target.value);
                  }}
                  className="h-7 rounded-md border border-border bg-background px-2 text-[11px] font-medium text-foreground"
                >
                  {GEMINI_MODELS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              {keyStatus && (
                <div
                  className={`flex items-center gap-1.5 text-[11px] font-semibold ${
                    keyStatus.ok ? "text-sky-300" : "text-destructive"
                  }`}
                >
                  {keyStatus.ok && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                  <span>{keyStatus.msg}</span>
                </div>
              )}
            </div>
          )}

          {/* Chat Feed */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-background/60">
            {msgs.length === 0 && (
              <div className="space-y-2">
                <div className="text-xs text-muted-foreground leading-relaxed rounded-xl bg-secondary/60 border border-border p-3 space-y-1.5">
                  <p>
                    <span className="font-semibold text-foreground">Fast &amp; Ready!</span> Ask about live events, leadership, ExeCom, Duty Leave, Certificates, captions, or official request letters (PDF).
                  </p>
                  {!geminiKey && (
                    <p className="text-[11px]">
                      Want full generative AI?{" "}
                      <button
                        type="button"
                        onClick={() => setShowKeySetup(true)}
                        className="font-semibold text-primary hover:underline"
                      >
                        Connect your free Gmail Gemini key →
                      </button>
                    </p>
                  )}
                </div>
                {QUICK.map((q) => (
                  <button
                    key={q}
                    onClick={() => void send(q)}
                    className="block w-full text-left text-xs rounded-xl border border-border bg-card px-3 py-2.5 text-foreground hover:border-primary/50 hover:bg-primary/10 transition-smooth"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}
            {msgs.map((m, i) => (
              <Bubble key={i} m={m} />
            ))}
            {busy && (
              <div className="text-xs text-muted-foreground flex items-center gap-1.5 px-1">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                {geminiKey ? "Asking your Gmail Gemini…" : "Thinking…"}
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Input */}
          <div className="p-2.5 border-t border-border bg-card flex gap-2">
            <Textarea
              rows={1}
              value={input}
              placeholder={geminiKey ? "Ask Gemini anything…" : "Ask IEprn AI anything…"}
              className="min-h-[40px] resize-none bg-secondary/60 border-border text-foreground placeholder:text-muted-foreground"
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
              className="shrink-0 bg-primary text-primary-foreground hover:bg-primary/90"
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
