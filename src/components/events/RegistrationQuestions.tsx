import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { compressImageFile, fileToDataUrl, formatFileSize } from "@/lib/imageCompression";
import { Plus, X, ImagePlus, Trash2, ArrowUp, ArrowDown, Loader2, CheckCircle2 } from "lucide-react";

export type QType = "short" | "paragraph" | "choice" | "checkbox" | "dropdown" | "date" | "file";
export type Question = { id: string; label: string; type: QType; options: string[]; required: boolean; image_url?: string };

const TYPES: { v: QType; l: string }[] = [
  { v: "short", l: "Short answer" },
  { v: "paragraph", l: "Paragraph" },
  { v: "choice", l: "Multiple choice" },
  { v: "checkbox", l: "Checkboxes" },
  { v: "dropdown", l: "Dropdown" },
  { v: "date", l: "Date" },
  { v: "file", l: "File upload" },
];
const hasOptions = (t: QType) => t === "choice" || t === "checkbox" || t === "dropdown";
const IMG_MAX = 5 * 1024 * 1024;
const FILE_MAX = 5 * 1024 * 1024;

async function uploadFile(
  f: File,
  sub: string,
  options?: { targetKb?: number; allowDataUrlFallback?: boolean; onStatus?: (s: string) => void }
): Promise<{ url: string; originalSize: number; compressedSize: number }> {
  const originalSize = f.size;
  let fileToUpload = f;
  const targetKb = options?.targetKb ?? (sub === "answers" ? 10 : 120);

  if (f.type.startsWith("image/")) {
    options?.onStatus?.(`Compressing ${f.name} to ≤${targetKb} KB...`);
    fileToUpload = await compressImageFile(f, {
      targetKb,
      maxWidth: targetKb <= 15 ? 960 : 1280,
      maxHeight: targetKb <= 15 ? 960 : 1280,
      onProgress: options?.onStatus,
    });
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    const path = `${user.id}/${sub}/${Date.now()}-${fileToUpload.name.replace(/[^a-z0-9.\-]/gi, "_")}`;
    const { error } = await supabase.storage.from("event-posters").upload(path, fileToUpload);
    if (!error) {
      return {
        url: supabase.storage.from("event-posters").getPublicUrl(path).data.publicUrl,
        originalSize,
        compressedSize: fileToUpload.size,
      };
    }
    if (!options?.allowDataUrlFallback) throw error;
  } else if (!options?.allowDataUrlFallback) {
    throw new Error("Please sign in to upload files");
  }

  if (fileToUpload.type.startsWith("image/")) {
    const dataUrl = await fileToDataUrl(fileToUpload);
    return { url: dataUrl, originalSize, compressedSize: fileToUpload.size };
  }
  throw new Error("Please sign in to upload non-image files");
}

export const QuestionBuilder = ({ value, onChange }: { value: Question[]; onChange: (q: Question[]) => void }) => {
  const upd = (i: number, patch: Partial<Question>) => onChange(value.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= value.length) return;
    const n = [...value];
    [n[i], n[j]] = [n[j], n[i]];
    onChange(n);
  };
  const add = () => onChange([...value, { id: crypto.randomUUID(), label: "", type: "short", options: [], required: false }]);

  return (
    <div className="space-y-3">
      {value.map((q, i) => (
        <QuestionCard key={q.id} q={q} i={i} total={value.length} upd={upd} move={move} remove={() => onChange(value.filter((_, j) => j !== i))} />
      ))}
      <Button type="button" variant="outline" size="sm" onClick={add}><Plus className="h-4 w-4 mr-1" /> Add question</Button>
    </div>
  );
};

const QuestionCard = ({ q, i, total, upd, move, remove }: any) => {
  const imgRef = useRef<HTMLInputElement>(null);
  const onImg = async (f?: File) => {
    if (!f) return;
    if (f.size > IMG_MAX) return toast({ title: "Image too large", description: "Max 5 MB", variant: "destructive" });
    try {
      const res = await uploadFile(f, "questions", { targetKb: 120 });
      upd(i, { image_url: res.url });
      toast({
        title: "Image uploaded",
        description: `${formatFileSize(res.originalSize)} → ${formatFileSize(res.compressedSize)}`,
      });
    } catch (e: any) {
      toast({ title: "Upload failed", description: e.message, variant: "destructive" });
    }
  };
  return (
    <div className="glass rounded-xl p-4 space-y-3">
      <div className="flex gap-2 items-start">
        <Input placeholder={`Question ${i + 1}`} value={q.label} onChange={(e) => upd(i, { label: e.target.value })} />
        <Select value={q.type} onValueChange={(v) => upd(i, { type: v, options: hasOptions(v as QType) && q.options.length === 0 ? ["Option 1"] : q.options })}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>{TYPES.map((t) => <SelectItem key={t.v} value={t.v}>{t.l}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {q.image_url && (
        <div className="relative inline-block">
          <img src={q.image_url} alt="" className="max-h-40 rounded-lg" />
          <button type="button" onClick={() => upd(i, { image_url: undefined })} className="absolute top-1 right-1 rounded-full bg-background/80 p-1"><X className="h-3 w-3" /></button>
        </div>
      )}
      {hasOptions(q.type) && (
        <div className="space-y-2 pl-2">
          {q.options.map((o: string, k: number) => (
            <div key={k} className="flex gap-2">
              <Input value={o} onChange={(e) => upd(i, { options: q.options.map((x: string, m: number) => (m === k ? e.target.value : x)) })} />
              <Button type="button" variant="ghost" size="sm" onClick={() => upd(i, { options: q.options.filter((_: string, m: number) => m !== k) })}><X className="h-4 w-4" /></Button>
            </div>
          ))}
          <Button type="button" variant="ghost" size="sm" onClick={() => upd(i, { options: [...q.options, `Option ${q.options.length + 1}`] })}><Plus className="h-4 w-4 mr-1" /> Add option</Button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <div className="flex items-center gap-2 text-sm"><Switch checked={q.required} onCheckedChange={(v) => upd(i, { required: v })} /> Required</div>
        <div className="flex gap-1">
          <input ref={imgRef} type="file" accept="image/*" className="hidden" onChange={(e) => onImg(e.target.files?.[0])} />
          <Button type="button" variant="ghost" size="sm" onClick={() => imgRef.current?.click()}><ImagePlus className="h-4 w-4" /></Button>
          <Button type="button" variant="ghost" size="sm" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></Button>
          <Button type="button" variant="ghost" size="sm" disabled={i === total - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></Button>
          <Button type="button" variant="ghost" size="sm" onClick={remove}><Trash2 className="h-4 w-4" /></Button>
        </div>
      </div>
    </div>
  );
};

export const validateAnswers = (qs: Question[], a: Record<string, any>) => {
  for (const q of qs) {
    if (!q.required) continue;
    const v = a[q.id];
    if (v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0)) return `"${q.label || "Question"}" is required`;
  }
  return null;
};

export const QuestionFields = ({ questions, answers, onChange }: { questions: Question[]; answers: Record<string, any>; onChange: (a: Record<string, any>) => void }) => {
  const set = (id: string, v: any) => onChange({ ...answers, [id]: v });
  const [uploadState, setUploadState] = useState<Record<string, { busy?: boolean; info?: string }>>({});

  return (
    <>
      {questions.map((q) => (
        <div key={q.id} className="md:col-span-2 space-y-2">
          <Label>{q.label}{q.required && <span className="text-destructive"> *</span>}</Label>
          {q.image_url && (
            <img
              src={q.image_url}
              alt={`Reference for ${q.label || "registration question"}`}
              className="h-auto max-h-80 w-full rounded-lg border border-border object-contain bg-white p-2"
            />
          )}
          {q.type === "short" && <Input value={answers[q.id] ?? ""} onChange={(e) => set(q.id, e.target.value)} maxLength={500} />}
          {q.type === "paragraph" && <Textarea rows={3} value={answers[q.id] ?? ""} onChange={(e) => set(q.id, e.target.value)} maxLength={3000} />}
          {q.type === "date" && <Input type="date" value={answers[q.id] ?? ""} onChange={(e) => set(q.id, e.target.value)} />}
          {q.type === "dropdown" && (
            <Select value={answers[q.id] ?? ""} onValueChange={(v) => set(q.id, v)}>
              <SelectTrigger><SelectValue placeholder="Choose" /></SelectTrigger>
              <SelectContent>{q.options.filter(Boolean).map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
            </Select>
          )}
          {q.type === "choice" && q.options.filter(Boolean).map((o) => (
            <label key={o} className="flex items-center gap-2 text-sm">
              <input type="radio" name={q.id} checked={answers[q.id] === o} onChange={() => set(q.id, o)} /> {o}
            </label>
          ))}
          {q.type === "checkbox" && q.options.filter(Boolean).map((o) => {
            const cur: string[] = answers[q.id] ?? [];
            return (
              <label key={o} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={cur.includes(o)} onChange={(e) => set(q.id, e.target.checked ? [...cur, o] : cur.filter((x) => x !== o))} /> {o}
              </label>
            );
          })}
          {q.type === "file" && (
            <div className="space-y-1.5">
              <Input
                type="file"
                disabled={uploadState[q.id]?.busy}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  if (f.size > FILE_MAX) return toast({ title: "File too large", description: "Max 5 MB", variant: "destructive" });
                  setUploadState((prev) => ({ ...prev, [q.id]: { busy: true, info: "Compressing..." } }));
                  try {
                    const res = await uploadFile(f, "answers", {
                      targetKb: 10,
                      allowDataUrlFallback: true,
                      onStatus: (msg) => setUploadState((prev) => ({ ...prev, [q.id]: { busy: true, info: msg } })),
                    });
                    set(q.id, res.url);
                    const info = f.type.startsWith("image/")
                      ? `Compressed: ${formatFileSize(res.originalSize)} → ${formatFileSize(res.compressedSize)}`
                      : `Uploaded (${formatFileSize(res.compressedSize)})`;
                    setUploadState((prev) => ({ ...prev, [q.id]: { busy: false, info } }));
                    toast({ title: "File ready", description: info });
                  } catch (err: any) {
                    setUploadState((prev) => ({ ...prev, [q.id]: { busy: false } }));
                    toast({ title: "Upload failed", description: err.message, variant: "destructive" });
                  }
                }}
              />
              {uploadState[q.id]?.busy && (
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>{uploadState[q.id]?.info}</span>
                </div>
              )}
              {!uploadState[q.id]?.busy && uploadState[q.id]?.info && (
                <div className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{uploadState[q.id]?.info}</span>
                </div>
              )}
              {answers[q.id] && (
                <div className="flex items-center gap-3">
                  {/^data:image\/|\.(webp|png|jpe?g|gif)(\?|$)/i.test(String(answers[q.id])) && (
                    <img
                      src={answers[q.id]}
                      alt="Uploaded preview"
                      className="h-16 w-16 rounded-lg border border-border object-cover bg-card"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      set(q.id, "");
                      setUploadState((prev) => ({ ...prev, [q.id]: {} }));
                    }}
                    className="text-xs text-destructive hover:underline"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      ))}
    </>
  );
};
