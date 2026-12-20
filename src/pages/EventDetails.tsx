import { useEffect, useState, FormEvent } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Layout } from "@/components/Layout";
import { BackButton } from "@/components/BackButton";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Calendar, MapPin, Clock, Users, CheckCircle2, Instagram, Linkedin, Facebook, FileText, UserCircle2, MessageCircle, Mail, Phone, IndianRupee, QrCode, Upload, Copy, Loader2, Download } from "lucide-react";
import { COMMUNITY_LIST } from "@/lib/communities";
import { isEventRegistrationOpen } from "@/lib/eventRegistration";
import { QuestionFields, validateAnswers, type Question } from "@/components/events/RegistrationQuestions";
import { filterUserQuestions, extractPaymentConfig, PAYMENT_SCREENSHOT_KEY } from "@/lib/eventMeta";
import { compressImageFile, fileToDataUrl, formatFileSize } from "@/lib/imageCompression";

const STD_DEPARTMENTS = ["CSE", "EC", "ECS", "AI", "ME", "EEE", "Other"] as const;
const STD_SEMESTERS = ["S1", "S2", "S3", "S4", "S5", "S6", "S7", "S8"] as const;
const REDUNDANT_QUESTION_RE =
  /^(full\s*name|name|gmail(\s*id)?|e-?mail(\s*id|\s*address)?|phone(\s*number)?|mobile(\s*number)?|contact(\s*number)?|semester|sem|department|dept|branch|division|div|roll\s*no\.?|roll\s*number)$/i;

// UUID v4 pattern (case-insensitive)
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const EventDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [event, setEvent] = useState<any>(null);
  const [participantCount, setParticipantCount] = useState(0);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [regName, setRegName] = useState("");
  const [regGmail, setRegGmail] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regSemester, setRegSemester] = useState("");
  const [regDepartment, setRegDepartment] = useState("");
  const [regOtherDepartment, setRegOtherDepartment] = useState("");
  const [regDivision, setRegDivision] = useState("");
  const [regRollNo, setRegRollNo] = useState("");
  const [dbContacts, setDbContacts] = useState<{ name: string; gmail: string | null; phone: string | null }[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [paymentSsUrl, setPaymentSsUrl] = useState("");
  const [paymentSsBusy, setPaymentSsBusy] = useState(false);
  const [paymentSsInfo, setPaymentSsInfo] = useState("");

  useEffect(() => {
    if (!id) return;
    const loadEvent = async () => {
      const param = String(id);
      const isUuid = UUID_RE.test(param);

      // Try slug first; if that fails (or input looks like UUID), fall back to id lookup.
      let data: any = null;
      if (!isUuid) {
        const r = await supabase.from("events").select("*").eq("slug", param).maybeSingle();
        data = r.data;
      }
      if (!data) {
        const r = await supabase.from("events").select("*").eq("id", param).maybeSingle();
        data = r.data;
        // Redirect legacy UUID URLs to the slug URL.
        if (data?.slug && data.slug !== param) {
          navigate(`/events/${data.slug}`, { replace: true });
          return;
        }
      }
      setEvent(data);
      if (!data) return;

      const { count } = await supabase.from("event_participants").select("*", { count: "exact", head: true }).eq("event_id", data.id);
      setParticipantCount(count ?? 0);

      // Pull coordinator phone/Gmail from their approved ExeCom records
      const { data: contacts } = await supabase.rpc("get_event_coordinator_contacts", { _event_id: data.id } as any);
      setDbContacts((contacts ?? []) as any);

      // check existing registration by current user's email (if logged in)
      const { data: auth } = await supabase.auth.getUser();
      const authUser = auth?.user;
      if (authUser) {
        setRegName((prev) => prev || String(authUser.user_metadata?.full_name ?? authUser.user_metadata?.name ?? "").trim());
        setRegGmail((prev) => prev || String(authUser.email ?? "").trim());
      }
      const email = authUser?.email;
      if (email) {
        const { data: existing } = await supabase
          .from("event_participants")
          .select("id")
          .eq("event_id", data.id)
          .eq("gmail", email)
          .maybeSingle();
        setSubmitted(Boolean(existing));
      }
    };
    void loadEvent();
    const refresh = () => { void loadEvent(); };
    window.addEventListener("focus", refresh);
    const timer = window.setInterval(refresh, 30000);
    return () => {
      window.removeEventListener("focus", refresh);
      window.clearInterval(timer);
    };
  }, [id, navigate]);

  if (!event) return <Layout><div className="container py-20 text-center text-muted-foreground">Loading…</div></Layout>;

  const community = COMMUNITY_LIST.find((c) => c.short === event.community);
  const allUserQuestions: Question[] = filterUserQuestions<Question>(event.registration_questions);
  const extraQuestions = allUserQuestions.filter((q) => !REDUNDANT_QUESTION_RE.test(q.label.trim()));
  const paymentConfig = extractPaymentConfig(event.registration_questions);
  const canRegister = isEventRegistrationOpen(event);

  const handlePaymentScreenshot = async (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      return toast({ title: "Image required", description: "Please upload a screenshot image (PNG, JPG, or WebP).", variant: "destructive" });
    }
    if (file.size > 10 * 1024 * 1024) {
      return toast({ title: "File too large", description: "Please choose an image under 10 MB.", variant: "destructive" });
    }
    setPaymentSsBusy(true);
    setPaymentSsInfo(`Compressing ${file.name} to ≤10 KB...`);
    try {
      const compressed = await compressImageFile(file, {
        targetKb: 10,
        maxWidth: 960,
        maxHeight: 960,
        minDimension: 180,
        onProgress: (msg) => setPaymentSsInfo(msg),
      });

      const { data: { user } } = await supabase.auth.getUser();
      let finalUrl = "";
      if (user) {
        const path = `${user.id}/payments/${Date.now()}-${compressed.name.replace(/[^a-z0-9.\-]/gi, "_")}`;
        const { error: upErr } = await supabase.storage.from("event-posters").upload(path, compressed);
        if (!upErr) {
          finalUrl = supabase.storage.from("event-posters").getPublicUrl(path).data.publicUrl;
        }
      }
      // Always fall back to compact <=10 KB WebP data URL so students/guests never hit RLS upload blocks
      if (!finalUrl) {
        finalUrl = await fileToDataUrl(compressed);
      }

      setPaymentSsUrl(finalUrl);
      const summary = `Compressed: ${formatFileSize(file.size)} → ${formatFileSize(compressed.size)}`;
      setPaymentSsInfo(summary);
      toast({ title: "Payment screenshot ready", description: summary });
    } catch (err: any) {
      setPaymentSsInfo("");
      toast({ title: "Upload failed", description: err?.message || "Could not process screenshot.", variant: "destructive" });
    } finally {
      setPaymentSsBusy(false);
    }
  };

  const register = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = regName.trim();
    const cleanGmail = regGmail.trim();
    const cleanPhone = regPhone.trim();
    const cleanSem = regSemester.trim();
    const resolvedDept =
      regDepartment === "Other" ? regOtherDepartment.trim() : regDepartment.trim();
    const cleanDiv = regDivision.trim();
    const cleanRoll = regRollNo.trim();

    if (!cleanName) {
      return toast({ title: "Name required", description: "Please enter your full name.", variant: "destructive" });
    }
    if (!cleanGmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanGmail)) {
      return toast({ title: "Valid Gmail ID required", description: "Please enter a valid email address.", variant: "destructive" });
    }
    if (!cleanPhone || cleanPhone.replace(/\D/g, "").length < 10) {
      return toast({ title: "Phone number required", description: "Please enter a valid 10-digit phone number.", variant: "destructive" });
    }
    if (!cleanSem) {
      return toast({ title: "Semester required", description: "Please select your semester.", variant: "destructive" });
    }
    if (!resolvedDept) {
      return toast({ title: "Department required", description: "Please select or enter your department.", variant: "destructive" });
    }

    const qErr = validateAnswers(extraQuestions, answers);
    if (qErr) return toast({ title: "Check inputs", description: qErr, variant: "destructive" });
    if (paymentConfig?.isPaid && !paymentSsUrl) {
      return toast({ title: "Payment screenshot required", description: "Please pay the registration fee and upload your payment screenshot.", variant: "destructive" });
    }

    setLoading(true);
    const { data: currentEvent, error: statusError } = await supabase.from("events")
      .select("status, registration_open").eq("id", event.id).maybeSingle();
    if (statusError || !currentEvent) {
      setLoading(false);
      return toast({ title: "Unable to check registration", description: "Please try again.", variant: "destructive" });
    }
    if (!isEventRegistrationOpen(currentEvent)) {
      setEvent({ ...event, ...currentEvent });
      setLoading(false);
      return toast({ title: "Registration is closed for this event.", variant: "destructive" });
    }
    const { data: { user } } = await supabase.auth.getUser();
    const mergedAnswers: Record<string, any> = {
      ...answers,
      department: resolvedDept,
      ...(cleanDiv && cleanDiv !== "none" ? { division: cleanDiv } : {}),
      ...(cleanRoll ? { roll_no: cleanRoll } : {}),
      ...(paymentConfig?.isPaid && paymentSsUrl ? { [PAYMENT_SCREENSHOT_KEY]: paymentSsUrl } : {}),
    };
    const { error } = await supabase.from("event_participants").insert({
      event_id: event.id,
      user_id: user?.id ?? null,
      full_name: cleanName,
      gmail: cleanGmail,
      phone: cleanPhone,
      semester: cleanSem,
      answers: mergedAnswers,
    } as any);
    setLoading(false);
    if (error) return toast({ title: "Registration failed", description: error.message, variant: "destructive" });
    setParticipantCount((c) => c + 1);
    setSubmitted(true);
  };

  return (
    <Layout>
      <div className="container py-10 max-w-3xl">
        <BackButton />
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-3xl border border-border bg-card shadow-elevated overflow-hidden">
          {event.poster_url && (
            <div className="bg-secondary/40 border-b border-border/60">
              <img src={event.poster_url} alt={event.name} className="w-full max-h-[440px] object-cover" />
            </div>
          )}
          <div className="p-6 md:p-8">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-gradient-gold text-gold-foreground">{event.community}</Badge>
              {Array.isArray(event.collaborators) && event.collaborators.length > 0 && (
                <>
                  <span className="text-xs text-muted-foreground">in collaboration with</span>
                  {event.collaborators.map((c: string) => (
                    <Badge key={c} variant="outline" className="border-primary/40 text-primary">{c}</Badge>
                  ))}
                </>
              )}
              <Badge variant="outline" className="capitalize">{event.status}</Badge>
            </div>
            <h1 className="mt-3 text-3xl md:text-4xl font-bold">{event.name}</h1>
            {event.description && <p className="mt-3 text-muted-foreground whitespace-pre-wrap">{event.description}</p>}

            <div className="mt-6 grid sm:grid-cols-3 gap-3 text-sm">
              {event.event_date && <Info icon={Calendar} label={new Date(event.event_date).toLocaleDateString()} />}
              {event.event_time && <Info icon={Clock} label={event.event_time} />}
              {event.venue && <Info icon={MapPin} label={event.venue} />}
              {paymentConfig?.isPaid && (
                <Info icon={IndianRupee} label={`Fee: ₹${paymentConfig.fee || "Paid"}`} />
              )}
            </div>

            {/* Coordinators — name, email and phone are all shown publicly */}
            {(() => {
              type Coord = { name: string; gmail?: string; phone?: string };
              const contacts: Coord[] = Array.isArray(event.coordinator_contacts)
                ? event.coordinator_contacts.map((c: any) => ({ name: c?.name, gmail: c?.gmail, phone: c?.phone }))
                : [];
              const namesFromArray: Coord[] = (event.coordinator_names ?? [])
                .filter((n: string) => !contacts.some((c) => c.name === n))
                .map((n: string) => ({ name: n }));
              const all = [...contacts, ...namesFromArray].filter((c) => c.name).map((c) => {
                // Fill missing phone/Gmail from the coordinator's approved ExeCom record
                const match = dbContacts.find((d) => d.name.trim().toLowerCase() === c.name.trim().toLowerCase());
                return match ? { ...c, gmail: c.gmail || match.gmail || undefined, phone: c.phone || match.phone || undefined } : c;
              });
              if (all.length === 0) return null;
              return (
                <div className="mt-6">
                  <div className="text-xs uppercase tracking-wide text-gold mb-3">Coordinators</div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {all.map((c, i) => (
                      <div key={i} className="glass rounded-xl p-3 border border-border/60">
                        <div className="flex items-center gap-2 font-medium">
                          <UserCircle2 className="h-4 w-4 text-primary shrink-0" />
                          <span className="truncate">{c.name}</span>
                        </div>
                        {(c.gmail || c.phone) && (
                          <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                            {c.gmail && (
                              <a href={`mailto:${c.gmail}`} className="flex items-center gap-2 truncate hover:text-primary">
                                <Mail className="h-3 w-3 text-primary shrink-0" />
                                <span className="truncate">{c.gmail}</span>
                              </a>
                            )}
                            {c.phone && (
                              <a href={`tel:${c.phone}`} className="flex items-center gap-2 hover:text-primary">
                                <Phone className="h-3 w-3 text-primary shrink-0" />
                                <span>{c.phone}</span>
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {event.pdf_url && (
              <div className="mt-6">
                <Button asChild variant="outline" size="sm">
                  <a href={event.pdf_url} target="_blank" rel="noreferrer"><FileText className="h-4 w-4 mr-1" />Download brochure</a>
                </Button>
              </div>
            )}

            {community && (
              <div className="mt-6 flex items-center gap-3 text-sm text-muted-foreground">
                <span>Hosted by {community.short} ·</span>
                <div className="flex gap-2">
                  {community.social.instagram && <a href={community.social.instagram} target="_blank" rel="noreferrer" className="hover:text-primary"><Instagram className="h-4 w-4" /></a>}
                  {community.social.facebook && <a href={community.social.facebook} target="_blank" rel="noreferrer" className="hover:text-primary"><Facebook className="h-4 w-4" /></a>}
                  {community.social.linkedin && <a href={community.social.linkedin} target="_blank" rel="noreferrer" className="hover:text-primary"><Linkedin className="h-4 w-4" /></a>}
                </div>
              </div>
            )}
          </div>
        </motion.div>

        {/* Registration */}
        <div className="mt-8 rounded-3xl border border-border bg-card shadow-sm p-6 md:p-8">
          <h2 className="text-xl font-semibold flex items-center gap-2">
            Register
            {event.registration_mode === "external" && (
              <Badge variant="outline" className="text-xs">External Registration</Badge>
            )}
          </h2>
          {!canRegister ? (
            <p className="mt-2 text-sm text-muted-foreground">
              Registration is closed for this event.
            </p>
          ) : event.registration_mode === "external" && event.external_form_url ? (
            <div className="mt-4">
              <p className="text-sm text-muted-foreground mb-3">
                Registration for this event is handled via an external form.
              </p>
              <Button asChild className="bg-gradient-emerald text-primary-foreground shadow-glow-emerald">
                <a href={event.external_form_url} target="_blank" rel="noreferrer">
                  Register Now
                </a>
              </Button>
            </div>
          ) : submitted ? (
            <div className="mt-4 space-y-3">
              <div className="flex items-center gap-2 text-primary">
                <CheckCircle2 className="h-5 w-5" /> You're registered! See you there.
              </div>
              {event.whatsapp_link && (
                <Button asChild className="bg-primary text-primary-foreground hover:bg-primary/90">
                  <a href={event.whatsapp_link} target="_blank" rel="noreferrer">
                    <MessageCircle className="h-4 w-4 mr-2" /> Join our WhatsApp Group
                  </a>
                </Button>
              )}
            </div>
          ) : (
            <form onSubmit={register} className="mt-4 grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="reg-name">Name <span className="text-destructive">*</span></Label>
                <Input
                  id="reg-name"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Enter your full name"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reg-gmail">Gmail ID <span className="text-destructive">*</span></Label>
                <Input
                  id="reg-gmail"
                  type="email"
                  required
                  value={regGmail}
                  onChange={(e) => setRegGmail(e.target.value)}
                  placeholder="yourname@gmail.com"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reg-phone">Phone Number <span className="text-destructive">*</span></Label>
                <Input
                  id="reg-phone"
                  type="tel"
                  inputMode="numeric"
                  required
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Semester <span className="text-destructive">*</span></Label>
                <Select value={regSemester} onValueChange={setRegSemester}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select semester" />
                  </SelectTrigger>
                  <SelectContent>
                    {STD_SEMESTERS.map((s) => (
                      <SelectItem key={s} value={s}>{s}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Department <span className="text-destructive">*</span></Label>
                <Select value={regDepartment} onValueChange={setRegDepartment}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select department" />
                  </SelectTrigger>
                  <SelectContent>
                    {STD_DEPARTMENTS.map((d) => (
                      <SelectItem key={d} value={d}>{d}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {regDepartment === "Other" ? (
                <div className="space-y-1.5">
                  <Label htmlFor="reg-other-dept">Specify Department <span className="text-destructive">*</span></Label>
                  <Input
                    id="reg-other-dept"
                    required
                    value={regOtherDepartment}
                    onChange={(e) => setRegOtherDepartment(e.target.value)}
                    placeholder="Enter your department name"
                  />
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label>Division <span className="text-xs font-normal text-muted-foreground">(Optional)</span></Label>
                <Select value={regDivision || "none"} onValueChange={(v) => setRegDivision(v === "none" ? "" : v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Optional (A / B)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None / Not Applicable</SelectItem>
                    <SelectItem value="A">Division A</SelectItem>
                    <SelectItem value="B">Division B</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reg-roll">Roll Number <span className="text-xs font-normal text-muted-foreground">(Optional)</span></Label>
                <Input
                  id="reg-roll"
                  value={regRollNo}
                  onChange={(e) => setRegRollNo(e.target.value)}
                  placeholder="Optional roll number"
                />
              </div>

              <QuestionFields questions={extraQuestions} answers={answers} onChange={setAnswers} />

              {paymentConfig?.isPaid && (
                <div className="md:col-span-2 rounded-xl border border-primary/30 bg-primary/5 p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <IndianRupee className="h-4 w-4 text-primary" />
                      <h3 className="text-sm font-semibold text-foreground">
                        Payment Details
                      </h3>
                    </div>
                    <Badge className="bg-primary text-primary-foreground font-semibold">
                      Fee: ₹{paymentConfig.fee || "Paid"}
                    </Badge>
                  </div>

                  {(paymentConfig.qrUrl || paymentConfig.upiId) && (
                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                      {paymentConfig.qrUrl && (
                        <div className="shrink-0 space-y-1.5 text-center">
                          <div className="rounded-lg border border-border bg-white p-2 inline-block">
                            <img
                              src={paymentConfig.qrUrl}
                              alt="Event payment QR code"
                              className="h-44 w-44 object-contain"
                            />
                          </div>
                          <div>
                            <a
                              href={paymentConfig.qrUrl}
                              download={`${event.slug || "event"}-payment-qr.webp`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                            >
                              <Download className="h-3 w-3" />
                              Save QR Code
                            </a>
                          </div>
                        </div>
                      )}
                      <div className="space-y-2 text-xs text-muted-foreground min-w-0">
                        <p className="text-foreground font-medium flex items-center gap-1.5">
                          <QrCode className="h-3.5 w-3.5 text-primary shrink-0" />
                          Scan the QR code to pay ₹{paymentConfig.fee || "the fee"}
                        </p>
                        <p>
                          After completing payment, upload the payment screenshot below. It will be automatically compressed inside the browser to ~10 KB while keeping it readable for verification.
                        </p>
                        {paymentConfig.upiId && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <code className="rounded border border-border bg-background px-2 py-1 text-xs font-mono text-foreground">
                              {paymentConfig.upiId}
                            </code>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 px-2.5 text-xs"
                              onClick={() => {
                                navigator.clipboard?.writeText(paymentConfig.upiId || "");
                                toast({ title: "UPI ID copied", description: paymentConfig.upiId || "" });
                              }}
                            >
                              <Copy className="h-3 w-3 mr-1" />
                              Copy UPI
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2 pt-2 border-t border-border/60">
                    <Label htmlFor="payment-ss" className="text-xs font-semibold flex items-center gap-1.5">
                      <Upload className="h-3.5 w-3.5 text-primary" />
                      Upload Payment Screenshot <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="payment-ss"
                      type="file"
                      accept="image/*"
                      disabled={paymentSsBusy}
                      onChange={(e) => void handlePaymentScreenshot(e.target.files?.[0] ?? null)}
                    />
                    {paymentSsBusy && (
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>{paymentSsInfo}</span>
                      </div>
                    )}
                    {!paymentSsBusy && paymentSsInfo && (
                      <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{paymentSsInfo}</span>
                      </div>
                    )}
                    {paymentSsUrl && (
                      <div className="flex items-center gap-3 pt-1">
                        <img
                          src={paymentSsUrl}
                          alt="Payment screenshot preview"
                          className="h-20 w-20 rounded-lg border border-border object-cover bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setPaymentSsUrl("");
                            setPaymentSsInfo("");
                          }}
                          className="text-xs font-medium text-destructive hover:underline"
                        >
                          Remove screenshot
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <Button type="submit" disabled={loading || paymentSsBusy} className="md:col-span-2 bg-gradient-emerald text-primary-foreground shadow-glow-emerald">
                {loading ? "Submitting…" : "Register for event"}
              </Button>
            </form>
          )}
        </div>
      </div>
    </Layout>
  );
};

const Info = ({ icon: Icon, label }: { icon: any; label: string }) => (
  <div className="flex items-center gap-2.5 rounded-xl border border-border bg-secondary/30 px-3.5 py-2.5 text-foreground">
    <Icon className="h-4 w-4 text-primary shrink-0" />
    <span className="font-medium text-xs sm:text-sm truncate">{label}</span>
  </div>
);

export default EventDetails;
