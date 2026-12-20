import { useState, FormEvent, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { z } from "zod";
import { Layout } from "@/components/Layout";
import { BackButton } from "@/components/BackButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { COMMUNITY_LIST } from "@/lib/communities";
import { toast } from "@/hooks/use-toast";
import { compressImageFile, formatFileSize } from "@/lib/imageCompression";
import { mergePaymentConfig } from "@/lib/eventMeta";
import { Loader2, Upload, X, Plus, FileText, QrCode, IndianRupee } from "lucide-react";
import { QuestionBuilder, type Question } from "@/components/events/RegistrationQuestions";

const POSTER_MAX = 500 * 1024;
const PDF_MAX = 1024 * 1024;

const schema = z.object({
  name: z.string().trim().min(2).max(150),
  description: z.string().trim().max(2000).optional(),
  community: z.string().min(1),
  event_date: z.string().optional(),
  event_time: z.string().optional(),
  venue: z.string().trim().max(150).optional(),
  expected_participants: z.coerce.number().int().min(0).default(0),
  status: z.enum(["draft", "pending"]),
});

const EventCreate = () => {
  const { user, isApprovedExecutive, isAdmin } = useAuth();
  
  const navigate = useNavigate();
  const posterRef = useRef<HTMLInputElement>(null);
  const pdfRef = useRef<HTMLInputElement>(null);
  const qrRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [poster, setPoster] = useState<File | null>(null);
  const [posterPreview, setPosterPreview] = useState<string>("");
  const [pdf, setPdf] = useState<File | null>(null);
  const [execList, setExecList] = useState<Array<{ user_id: string; full_name: string; community: string }>>([]);
  const [primaryCoord, setPrimaryCoord] = useState<string>("");
  const [secondaryCoord, setSecondaryCoord] = useState<string>("");
  const [manualCoords, setManualCoords] = useState<Array<{ name: string; gmail: string; phone: string }>>([]);
  const [collaborators, setCollaborators] = useState<string[]>([]);
  const [visibleTo, setVisibleTo] = useState<string[]>(["IIC"]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [isPaidEvent, setIsPaidEvent] = useState(false);
  const [registrationFee, setRegistrationFee] = useState("");
  const [upiId, setUpiId] = useState("");
  const [qrFile, setQrFile] = useState<File | null>(null);
  const [qrPreview, setQrPreview] = useState("");
  const [qrCompressing, setQrCompressing] = useState(false);
  const [form, setForm] = useState({
    name: "",
    description: "",
    community: "IIC",
    event_date: "",
    event_time: "",
    venue: "",
    expected_participants: "0",
    whatsapp_link: "",
    registration_mode: "internal" as "internal" | "external",
    external_form_url: "",
    status: "pending" as "draft" | "pending",
  });
  const set = (k: keyof typeof form, v: string) => {
    setForm((p) => ({ ...p, [k]: v }));
    if (k === "community") {
      setVisibleTo((prev) => (prev.includes(v) ? prev : [v, ...prev]));
    }
  };
  const toggleVisible = (short: string) => {
    if (short === form.community) return; // owner always included
    setVisibleTo((prev) => (prev.includes(short) ? prev.filter((c) => c !== short) : [...prev, short]));
  };

  useEffect(() => {
    (async () => {
      const { data } = await supabase.rpc("list_approved_execom");
      setExecList(((data ?? []) as any[]).sort((a, b) => String(a.full_name).localeCompare(String(b.full_name))));
    })();
  }, []);


  const onPoster = async (f: File | null) => {
    if (!f) return;
    toast({ title: "Compressing...", description: `Compressing ${f.name} to <=500 KB...` });
    const compressed = await compressImageFile(f, { targetKb: 500, maxWidth: 1600, maxHeight: 1600 });
    setPoster(compressed);
    setPosterPreview(URL.createObjectURL(compressed));
    toast({
      title: "Compressed",
      description: `${(compressed.size / 1024).toFixed(1)} KB ready for upload.`,
    });
  };
  const onQr = async (f: File | null) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) {
      return toast({ title: "Must be an image", description: "Upload a PNG, JPG, or WebP QR code.", variant: "destructive" });
    }
    setQrCompressing(true);
    try {
      const compressed = await compressImageFile(f, { targetKb: 120, maxWidth: 1024, maxHeight: 1024 });
      setQrFile(compressed);
      setQrPreview(URL.createObjectURL(compressed));
      toast({
        title: "QR Code ready",
        description: `${formatFileSize(f.size)} → ${formatFileSize(compressed.size)} (kept sharp for scanning)`,
      });
    } finally {
      setQrCompressing(false);
    }
  };

  const onPdf = (f: File | null) => {
    if (!f) return;
    if (f.size > PDF_MAX) return toast({ title: "PDF too large", description: "Max 1 MB", variant: "destructive" });
    if (f.type !== "application/pdf") return toast({ title: "Must be a PDF", variant: "destructive" });
    setPdf(f);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!isApprovedExecutive) {
      return toast({ title: "Not approved", description: "Only approved executive members can create events.", variant: "destructive" });
    }
    const selected = [primaryCoord, secondaryCoord].filter(Boolean);
    if (!primaryCoord) {
      return toast({ title: "Primary coordinator required", description: "Select at least one approved executive as coordinator.", variant: "destructive" });
    }
    if (secondaryCoord && secondaryCoord === primaryCoord) {
      return toast({ title: "Pick a different secondary", description: "Primary and secondary coordinators must be different.", variant: "destructive" });
    }
    const coordRecords = selected
      .map((uid) => execList.find((m) => m.user_id === uid))
      .filter(Boolean) as Array<{ user_id: string; full_name: string; community: string }>;
    const validCoords = coordRecords.map((m) => m.full_name);
    if (form.registration_mode === "external" && !form.external_form_url.trim()) {
      return toast({ title: "Add Google Form link", description: "External registration requires a form URL.", variant: "destructive" });
    }
    if (form.registration_mode === "internal" && isPaidEvent && !registrationFee.trim()) {
      return toast({ title: "Registration fee required", description: "Enter the registration fee amount for this paid event.", variant: "destructive" });
    }

    const parsed = schema.safeParse(form);
    if (!parsed.success) return toast({ title: "Check inputs", description: parsed.error.issues[0].message, variant: "destructive" });

    setLoading(true);
    try {
      let poster_url: string | null = null;
      let pdf_url: string | null = null;

      if (poster) {
        const compressedPoster = await compressImageFile(poster, {
          targetKb: 500,
          maxWidth: 1600,
          maxHeight: 1600,
          onProgress: (msg) => toast({ title: "Compressing...", description: msg }),
        });
        const path = `${user.id}/${Date.now()}-${compressedPoster.name.replace(/[^a-z0-9.\-]/gi, "_")}`;
        const { error } = await supabase.storage.from("event-posters").upload(path, compressedPoster);
        if (error) throw error;
        poster_url = supabase.storage.from("event-posters").getPublicUrl(path).data.publicUrl;
      }
      if (pdf) {
        const path = `${user.id}/${Date.now()}-${pdf.name.replace(/[^a-z0-9.\-]/gi, "_")}`;
        const { error } = await supabase.storage.from("event-pdfs").upload(path, pdf);
        if (error) throw error;
        pdf_url = supabase.storage.from("event-pdfs").getPublicUrl(path).data.publicUrl;
      }
      let qr_url: string | null = null;
      if (form.registration_mode === "internal" && isPaidEvent && qrFile) {
        const compressedQr = await compressImageFile(qrFile, { targetKb: 120, maxWidth: 1024, maxHeight: 1024 });
        const path = `${user.id}/qr/${Date.now()}-${compressedQr.name.replace(/[^a-z0-9.\-]/gi, "_")}`;
        const { error } = await supabase.storage.from("event-posters").upload(path, compressedQr);
        if (error) throw error;
        qr_url = supabase.storage.from("event-posters").getPublicUrl(path).data.publicUrl;
      }

      const validManual = manualCoords
        .map((c) => ({ name: c.name.trim(), gmail: c.gmail.trim(), phone: c.phone.trim() }))
        .filter((c) => c.name && c.gmail && /^\d{10}$/.test(c.phone));
      const payload: any = {
        ...parsed.data,
        event_date: parsed.data.event_date || null,
        created_by: user.id,
        poster_url,
        pdf_url,
        coordinator_names: [...validCoords, ...validManual.map((c) => c.name)],
        coordinator_contacts: validManual,
        registration_open: false,
        whatsapp_link: form.whatsapp_link.trim() || null,
        registration_mode: form.registration_mode,
        external_form_url: form.registration_mode === "external" ? form.external_form_url.trim() : null,
        collaborators: collaborators.map((c) => c.trim()).filter(Boolean).slice(0, 5),
        visible_to: Array.from(new Set([form.community, ...visibleTo])),
        registration_questions: form.registration_mode === "internal"
          ? mergePaymentConfig(
              questions.filter((q) => q.label.trim()).map((q) => ({ ...q, options: q.options.filter((o) => o.trim()) })),
              isPaidEvent
                ? {
                    isPaid: true,
                    fee: registrationFee.trim().replace(/^₹\s*/, ""),
                    qrUrl: qr_url,
                    upiId: upiId.trim() || null,
                  }
                : null
            )
          : [],
      };
      const { data, error } = await supabase.from("events").insert(payload).select().single();
      if (error) throw error;

      // Grant edit access to selected executive coordinators
      for (const c of coordRecords) {
        const { error: ce } = await supabase.rpc("assign_event_coordinator", { _event_id: data.id, _user_id: c.user_id });
        if (ce) toast({ title: `Could not add ${c.full_name} as coordinator`, description: ce.message, variant: "destructive" });
      }

      toast({ title: "Event created" });
      navigate(`/events/${data.id}/manage`);
    } catch (err: any) {
      toast({ title: "Failed", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Layout>
      <div className="container py-10 max-w-2xl">
        <BackButton />
        <div className="mb-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">Event Studio</p>
          <h1 className="mt-1 text-3xl font-bold text-foreground">Create <span className="text-gradient-emerald">Event</span></h1>
        </div>
        {!isApprovedExecutive ? (
          <div className="mt-4 rounded-xl border border-destructive/30 bg-red-50/80 p-4 text-sm text-destructive">
            Your executive application must be approved before you can create events.
          </div>
        ) : (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-sm text-amber-900">
            Your event will be saved as <span className="font-semibold">pending</span>. An admin or co-admin will review and publish it.
          </div>
        )}

        <form onSubmit={submit} className="mt-6 rounded-2xl border border-border bg-card shadow-sm p-6 md:p-8 space-y-5">
          <div><Label>Event name</Label><Input value={form.name} onChange={(e) => set("name", e.target.value)} required /></div>
          <div><Label>Description</Label><Textarea rows={4} value={form.description} onChange={(e) => set("description", e.target.value)} /></div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Community</Label>
              <Select value={form.community} onValueChange={(v) => set("community", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {COMMUNITY_LIST.map((c) => <SelectItem key={c.key} value={c.short}>{c.short}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => set("status", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="draft">Draft (only you see it)</SelectItem>
                  <SelectItem value="pending">Submit for approval</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label>Date</Label><Input type="date" value={form.event_date} onChange={(e) => set("event_date", e.target.value)} /></div>
            <div><Label>Time</Label><Input value={form.event_time} placeholder="e.g. 10:00 AM" onChange={(e) => set("event_time", e.target.value)} /></div>
            <div className="col-span-2"><Label>Venue</Label><Input value={form.venue} onChange={(e) => set("venue", e.target.value)} /></div>
            <div><Label>Expected participants</Label><Input type="number" min={0} value={form.expected_participants} onChange={(e) => set("expected_participants", e.target.value)} /></div>
            <div>
              <Label>Registration mode</Label>
              <Select value={form.registration_mode} onValueChange={(v) => set("registration_mode", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="internal">Register on Website</SelectItem>
                  <SelectItem value="external">Google Form</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {form.registration_mode === "internal" && (
              <>
                <div className="col-span-2 rounded-xl border border-border bg-secondary/30 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-sm font-medium text-foreground cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isPaidEvent}
                        onChange={(e) => setIsPaidEvent(e.target.checked)}
                        className="h-4 w-4 rounded border-border accent-primary"
                      />
                      <IndianRupee className="h-4 w-4 text-primary" />
                      <span>Paid Event (Registration Fee &amp; Payment QR Code)</span>
                    </label>
                  </div>

                  {isPaidEvent && (
                    <div className="space-y-3 pt-1">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label htmlFor="reg-fee" className="text-xs">Registration Fee (₹) *</Label>
                          <Input
                            id="reg-fee"
                            type="text"
                            placeholder="e.g. 100"
                            value={registrationFee}
                            onChange={(e) => setRegistrationFee(e.target.value)}
                            required={isPaidEvent}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="upi-id" className="text-xs">UPI ID <span className="text-muted-foreground font-normal">(optional)</span></Label>
                          <Input
                            id="upi-id"
                            type="text"
                            placeholder="e.g. club@okaxis"
                            value={upiId}
                            onChange={(e) => setUpiId(e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs flex items-center gap-1.5">
                          <QrCode className="h-3.5 w-3.5 text-primary" />
                          Payment QR Code
                        </Label>
                        <input
                          ref={qrRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => onQr(e.target.files?.[0] ?? null)}
                        />
                        <div className="flex flex-wrap items-center gap-3">
                          {qrPreview ? (
                            <div className="relative rounded-lg border border-border bg-white p-1.5">
                              <img src={qrPreview} alt="Payment QR preview" className="h-24 w-24 object-contain" />
                              <button
                                type="button"
                                onClick={() => {
                                  setQrFile(null);
                                  setQrPreview("");
                                  if (qrRef.current) qrRef.current.value = "";
                                }}
                                aria-label="Remove QR code"
                                className="absolute -top-2 -right-2 rounded-full bg-destructive p-1 text-destructive-foreground shadow-sm"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </div>
                          ) : null}
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={qrCompressing}
                            onClick={() => qrRef.current?.click()}
                          >
                            {qrCompressing ? (
                              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                            ) : (
                              <Upload className="h-3.5 w-3.5 mr-1.5" />
                            )}
                            {qrPreview ? "Replace QR Code" : "Upload QR Code"}
                          </Button>
                          {qrFile && (
                            <span className="text-xs text-muted-foreground">
                              {formatFileSize(qrFile.size)} (ready)
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          Participants will see this fee &amp; QR code and upload a payment screenshot (auto-compressed in-site to ~10 KB).
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="col-span-2">
                  <Label>Extra registration questions <span className="text-muted-foreground text-xs">(asked in addition to Name, Gmail ID, Phone Number, Semester, Department, Division &amp; Roll Number)</span></Label>
                  <div className="mt-2"><QuestionBuilder value={questions} onChange={setQuestions} /></div>
                </div>
              </>
            )}
            {form.registration_mode === "external" && (
              <div className="col-span-2">
                <Label>Google Form link</Label>
                <Input
                  type="url"
                  placeholder="https://forms.gle/..."
                  value={form.external_form_url}
                  onChange={(e) => set("external_form_url", e.target.value)}
                />
              </div>
            )}
            <div className="col-span-2">
              <Label>WhatsApp group link <span className="text-muted-foreground text-xs">(shown only after registration)</span></Label>
              <Input type="url" placeholder="https://chat.whatsapp.com/..." value={form.whatsapp_link} onChange={(e) => set("whatsapp_link", e.target.value)} />
            </div>
          </div>

          {/* Visible-to communities */}
          <div>
            <Label>Visible to communities <span className="text-muted-foreground text-xs">(owner is always included; other selected communities can view but not edit)</span></Label>
            <div className="flex flex-wrap gap-2 mt-2">
              {COMMUNITY_LIST.map((c) => {
                const on = visibleTo.includes(c.short) || c.short === form.community;
                const owner = c.short === form.community;
                return (
                  <button
                    type="button"
                    key={c.key}
                    onClick={() => toggleVisible(c.short)}
                    disabled={owner}
                    className={`px-3 py-1.5 rounded-full text-xs border transition-smooth ${
                      on ? "bg-primary text-primary-foreground border-primary" : "border-border hover:border-primary/60"
                    } ${owner ? "opacity-80 cursor-not-allowed" : ""}`}
                  >
                    {c.short}{owner ? " (owner)" : ""}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Coordinators — must be approved executive members (1 required, max 2) */}
          <div>
            <Label>Coordinators <span className="text-muted-foreground text-xs">(any approved ExeCom member from any community — 1 required, max 2)</span></Label>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-1">
              <div>
                <Label className="text-xs text-muted-foreground">Primary coordinator *</Label>
                <Select value={primaryCoord} onValueChange={setPrimaryCoord}>
                  <SelectTrigger><SelectValue placeholder="Select primary" /></SelectTrigger>
                  <SelectContent>
                    {execList.map((m) => (
                      <SelectItem key={m.user_id} value={m.user_id}>{m.full_name} <span className="text-xs text-muted-foreground">· {m.community}</span></SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Secondary coordinator (optional)</Label>
                <div className="flex gap-1">
                  <Select value={secondaryCoord || "__none__"} onValueChange={(v) => setSecondaryCoord(v === "__none__" ? "" : v)}>
                    <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">None</SelectItem>
                      {execList.filter((m) => m.user_id !== primaryCoord).map((m) => (
                        <SelectItem key={m.user_id} value={m.user_id}>{m.full_name} <span className="text-xs text-muted-foreground">· {m.community}</span></SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
            <p className="text-xs text-muted-foreground mt-2">Selected coordinators automatically get edit access to this event.</p>
          </div>


          {/* Poster upload */}
          <div>
            <Label>Poster (image, max 500 KB)</Label>
            <input ref={posterRef} type="file" accept="image/*" className="hidden" onChange={(e) => onPoster(e.target.files?.[0] ?? null)} />
            <button type="button" onClick={() => posterRef.current?.click()} className="mt-1 w-full rounded-xl p-5 border-2 border-dashed border-border bg-secondary/25 hover:bg-primary/5 hover:border-primary/50 flex items-center justify-center gap-3 text-sm text-muted-foreground transition-smooth">
              {posterPreview ? <img src={posterPreview} alt="" className="h-24 rounded-lg object-cover" /> : <><Upload className="h-4 w-4" /> Click to upload poster</>}
            </button>
          </div>

          {/* Manual coordinator entries (optional) */}
          <div>
            <Label>Manual coordinators <span className="text-muted-foreground text-xs">(name, gmail, phone — phone shown publicly)</span></Label>
            <div className="mt-2 space-y-2">
              {manualCoords.map((c, i) => (
                <div key={i} className="grid grid-cols-1 md:grid-cols-[1fr,1fr,1fr,auto] gap-2 items-start glass rounded-lg p-2">
                  <Input placeholder="Name" value={c.name} onChange={(e) => setManualCoords((prev) => prev.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} />
                  <Input type="email" placeholder="Gmail" value={c.gmail} onChange={(e) => setManualCoords((prev) => prev.map((x, j) => j === i ? { ...x, gmail: e.target.value } : x))} />
                  <Input inputMode="numeric" maxLength={10} placeholder="Phone (10 digits)" value={c.phone} onChange={(e) => setManualCoords((prev) => prev.map((x, j) => j === i ? { ...x, phone: e.target.value.replace(/\D/g, "") } : x))} />
                  <Button type="button" variant="ghost" size="sm" onClick={() => setManualCoords((prev) => prev.filter((_, j) => j !== i))}><X className="h-4 w-4" /></Button>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={() => setManualCoords((prev) => [...prev, { name: "", gmail: "", phone: "" }])}>
                <Plus className="h-4 w-4 mr-1" /> Add coordinator
              </Button>
            </div>
            <p className="text-xs text-muted-foreground mt-2">Name, gmail and phone are all shown publicly on the event page.</p>
          </div>

          {/* Collaborating communities / clubs (optional, max 5) */}
          <div>
            <Label>
              Collaborating communities / clubs{" "}
              <span className="text-muted-foreground text-xs">(optional, max 5)</span>
            </Label>
            <div className="mt-2 space-y-2">
              {collaborators.map((c, i) => (
                <div key={i} className="flex gap-2 items-center">
                  <Input
                    placeholder="e.g. IIC, IEEE Student Branch, Robotics Club"
                    value={c}
                    onChange={(e) =>
                      setCollaborators((prev) => prev.map((x, j) => (j === i ? e.target.value : x)))
                    }
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setCollaborators((prev) => prev.filter((_, j) => j !== i))}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              {collaborators.length < 5 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setCollaborators((prev) => [...prev, ""])}
                >
                  <Plus className="h-4 w-4 mr-1" /> Add collaborator
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              Name is optional — blank rows are ignored. Shown publicly on the event card and details page.
            </p>
          </div>




          {/* PDF upload */}
          <div>
            <Label>PDF brochure (optional, max 1 MB)</Label>
            <input ref={pdfRef} type="file" accept="application/pdf" className="hidden" onChange={(e) => onPdf(e.target.files?.[0] ?? null)} />
            <button type="button" onClick={() => pdfRef.current?.click()} className="mt-1 w-full rounded-xl p-5 border-2 border-dashed border-border bg-secondary/25 hover:bg-primary/5 hover:border-primary/50 flex items-center justify-center gap-3 text-sm text-muted-foreground transition-smooth">
              {pdf ? <><FileText className="h-4 w-4 text-primary" /> {pdf.name}</> : <><Upload className="h-4 w-4" /> Click to upload PDF</>}
            </button>
          </div>

          <Button type="submit" disabled={loading || !isApprovedExecutive} className="w-full bg-gradient-emerald text-primary-foreground shadow-glow-emerald">
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Create event
          </Button>
        </form>
      </div>
    </Layout>
  );
};

export default EventCreate;
