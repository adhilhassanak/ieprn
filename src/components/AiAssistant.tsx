import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { buildSystemPrompt, chatLocal, deviceSupportsLocalAi, getEngine } from "@/lib/localAi";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Bot, Download, Loader2, Send, X } from "lucide-react";
import { jsPDF } from "jspdf";

type Msg = { role: "user" | "assistant"; content: string };

const QUICK = [
  "How do I create an event?",
  "Write a venue permission request to the Principal",
  "Write a fund request letter for our event",
  "How do I register for ExeCom?",
];

function downloadPdf(text: string) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  doc.setFont("times", "normal");
  doc.setFontSize(12);
  const lines = doc.splitTextToSize(text.trim(), 515);
  let y = 60;
  for (const l of lines) {
    if (y > 790) { doc.addPage(); y = 60; }
    doc.text(l, 40, y);
    y += 18;
  }
  doc.save("request.pdf");
}

function Bubble({ m }: { m: Msg }) {
  const parts = m.content.split(/<<<REQUEST|REQUEST>>>/);
  return (
    <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap ${m.role === "user" ? "ml-auto bg-primary text-primary-foreground shadow-sm" : "bg-secondary/80 text-foreground border border-border/60"}`}>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <div key={i} className="my-2 rounded-lg border border-border bg-white p-3 text-foreground shadow-sm">
            <div className="font-serif text-[13px]">{p.trim()}</div>
            <Button size="sm" className="mt-2" onClick={() => downloadPdf(p)}><Download className="h-3.5 w-3.5 mr-1" />Download PDF</Button>
          </div>
        ) : <span key={i}>{p.trim()}</span>,
      )}
    </div>
  );
}

export function AiAssistant() {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadingText, setLoadingText] = useState("");
  const { pathname } = useLocation();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, busy]);

  if (pathname.startsWith("/site/")) return null;

  const send = async (text?: string) => {
    const t = (text ?? input).trim();
    if (!t || busy) return;
    const next = [...msgs, { role: "user" as const, content: t }];
    setMsgs(next);
    setInput("");
    setBusy(true);
    if (!deviceSupportsLocalAi()) {
      setBusy(false);
      setMsgs([...next, { role: "assistant", content: "⚠️ This device or browser can't run the free on-device AI. Please open the site in the latest Chrome or Edge on a laptop/desktop (or a newer Android phone)." }]);
      return;
    }
    try {
      const [engine, system] = await Promise.all([
        getEngine((txt, pct) => setLoadingText(pct < 1 ? `Downloading AI to your device (first time only)… ${Math.round(pct * 100)}%` : txt)),
        buildSystemPrompt(pathname),
      ]);
      setLoadingText("");
      let out = "";
      setMsgs([...next, { role: "assistant", content: "" }]);
      for await (const d of chatLocal(engine, system, next.slice(-10))) {
        out += d;
        setMsgs([...next, { role: "assistant", content: out }]);
      }
      if (!out.trim()) setMsgs([...next, { role: "assistant", content: "⚠️ No answer, please try asking differently." }]);
    } catch (e: any) {
      setMsgs([...next, { role: "assistant", content: `⚠️ The on-device AI could not start: ${e?.message ?? "unknown error"}. Try the latest Chrome or Edge.` }]);
    } finally {
      setBusy(false);
      setLoadingText("");
    }
  };

  return (
    <>
      {!open && (
        <button
          aria-label="Open AI assistant"
          onClick={() => setOpen(true)}
          className="fixed bottom-5 right-5 z-50 h-13 w-13 rounded-full bg-gradient-emerald text-primary-foreground shadow-elevated grid place-items-center hover:scale-105 transition-smooth print:hidden p-3.5"
        >
          <Bot className="h-6 w-6" />
        </button>
      )}
      {open && (
        <div className="fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] max-w-sm h-[70vh] max-h-[600px] flex flex-col rounded-2xl border border-border bg-white shadow-2xl print:hidden overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-secondary/40">
            <div className="flex items-center gap-2 font-semibold text-foreground">
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-primary/10 text-primary">
                <Bot className="h-4 w-4" />
              </span>
              IEprn Assistant
            </div>
            <button
              aria-label="Close assistant"
              onClick={() => setOpen(false)}
              className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground transition-smooth"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-background/50">
            {msgs.length === 0 && (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground leading-relaxed rounded-xl bg-white border border-border p-3">
                  Hi! I can help you use this website and write requests (download as PDF). I run free on your own device — the first message downloads the AI once (about 1 GB).
                </p>
                {QUICK.map((q) => (
                  <button
                    key={q}
                    onClick={() => send(q)}
                    className="block w-full text-left text-xs rounded-xl border border-border bg-white px-3 py-2.5 hover:border-primary/40 hover:bg-primary/5 transition-smooth"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}
            {msgs.map((m, i) => <Bubble key={i} m={m} />)}
            {busy && <div className="text-xs text-muted-foreground flex items-center gap-1.5 px-1"><Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />{loadingText || "Thinking…"}</div>}
            <div ref={endRef} />
          </div>
          <div className="p-2.5 border-t border-border bg-white flex gap-2">
            <Textarea
              rows={1} value={input} placeholder="Ask anything…" className="min-h-[40px] resize-none bg-secondary/40"
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
            />
            <Button size="icon" onClick={() => send()} disabled={busy || !input.trim()} aria-label="Send" className="shrink-0">
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
