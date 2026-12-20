import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  askAssistant,
  type AssistantActionLink,
  type ChatMessage,
} from "@/lib/localAi";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  ArrowRight,
  Bot,
  Check,
  Copy,
  Download,
  Loader2,
  RotateCcw,
  Send,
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

function renderInlineFormatted(text: string) {
  // Turn **bold** and `code` into clean styled spans without raw markdown characters
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith("**") && tok.endsWith("**") && tok.length > 4) {
      return (
        <strong key={i} className="font-semibold text-foreground">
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
  m: ChatMessage;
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
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <div
            key={i}
            className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-slate-900"
          >
            <div className="font-serif text-[12.5px] leading-relaxed whitespace-pre-wrap">
              {p.trim()}
            </div>
            <Button
              size="sm"
              className="mt-2.5 h-8 bg-blue-600 text-white hover:bg-blue-700 text-xs font-semibold"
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
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);

  const { pathname } = useLocation();
  const navigate = useNavigate();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, busy]);

  if (pathname.startsWith("/site/")) return null;

  const handleNavigate = (to: string) => {
    navigate(to);
    setOpen(false);
  };

  const send = async (text?: string) => {
    const t = (text ?? input).trim();
    if (!t || busy) return;

    const nextHistory: ChatMessage[] = [...msgs, { role: "user", content: t }];
    setMsgs(nextHistory);
    setInput("");
    setBusy(true);

    try {
      const res = await askAssistant(pathname, nextHistory);
      setMsgs((prev) => [...prev, { role: "assistant", content: res.reply }]);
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
        <div className="fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] max-w-sm h-[74vh] max-h-[620px] flex flex-col rounded-2xl border border-border bg-white shadow-2xl print:hidden overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-slate-50">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-blue-600 text-white shadow-sm">
                <Bot className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900 truncate">IEprn Assistant</div>
                <div className="text-[11px] font-medium text-slate-500 truncate">
                  Direct navigation, events &amp; letters
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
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

          {/* Chat Feed */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-50/60">
            {msgs.length === 0 && (
              <div className="space-y-2.5">
                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 text-xs text-slate-600 leading-relaxed shadow-sm">
                  Hi! Ask me about upcoming events, jump straight to any Dashboard tool, or generate official PDF request letters.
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
              placeholder="Ask anything or go to a page…"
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
