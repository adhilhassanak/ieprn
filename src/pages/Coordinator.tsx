import { useEffect, useMemo, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { Layout } from "@/components/Layout";
import { BackButton } from "@/components/BackButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { isImageOrUrlValue, PAYMENT_SCREENSHOT_KEY } from "@/lib/eventMeta";
import {
  Calendar,
  MapPin,
  Users,
  Mail,
  Phone,
  CheckCircle2,
  Circle,
  Search,
  Download,
  UserCheck,
  Loader2,
  ExternalLink,
  Trash2,
} from "lucide-react";

const Coordinator = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const [event, setEvent] = useState<any>(null);
  const [participants, setParticipants] = useState<any[]>([]);
  const [attendance, setAttendance] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [togglingKey, setTogglingKey] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [previewImg, setPreviewImg] = useState<{ title: string; url: string } | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [search, setSearch] = useState("");

  const load = async () => {
    if (!id) return;
    setLoading(true);
    const [{ data: ev }, { data: ps }, { data: att }] = await Promise.all([
      supabase.from("events").select("*").eq("id", id).maybeSingle(),
      supabase
        .from("event_participants")
        .select("*")
        .eq("event_id", id)
        .order("created_at", { ascending: false }),
      supabase.from("attendance").select("*").eq("event_id", id),
    ]);

    setEvent(ev);
    setParticipants(ps ?? []);
    const map: Record<string, boolean> = {};
    (att ?? []).forEach((a: any) => {
      if (a.participant_gmail) {
        map[String(a.participant_gmail).trim().toLowerCase()] = Boolean(a.present);
      }
    });
    setAttendance(map);
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, [id]);

  const keyFor = (p: any) => String(p.gmail ?? "").trim().toLowerCase();
  const metaFor = (p: any) => {
    const a = p?.answers && typeof p.answers === "object" ? p.answers : {};
    return {
      department: String(a.department ?? a.dept ?? "").trim(),
      division: String(a.division ?? a.div ?? "").trim(),
      rollNo: String(a.roll_no ?? a.rollNo ?? "").trim(),
    };
  };

  const deleteParticipant = async (p: any) => {
    if (!event) return;
    if (!confirm(`Delete participant "${p.full_name}" (${p.gmail || "no email"}) from this event?`)) {
      return;
    }
    setDeletingId(p.id);
    const { data: deleted, error } = await supabase
      .from("event_participants")
      .delete()
      .eq("id", p.id)
      .select("id");
    setDeletingId(null);
    if (error || !deleted || deleted.length === 0) {
      toast({
        title: "Could not delete participant",
        description:
          error?.message ||
          "Delete permission denied (admin access required) or participant already removed.",
        variant: "destructive",
      });
      return;
    }
    setParticipants((prev) => prev.filter((row) => row.id !== p.id));
    const k = keyFor(p);
    if (k) {
      setAttendance((prev) => {
        const next = { ...prev };
        delete next[k];
        return next;
      });
    }
    toast({ title: "Participant deleted", description: `${p.full_name} removed.` });
  };

  const toggleAttendance = async (p: any) => {
    if (!event || !user) return;
    const key = keyFor(p);
    if (!key) {
      toast({
        title: "Missing email",
        description: "Participant must have an email to record attendance.",
        variant: "destructive",
      });
      return;
    }

    const nextPresent = !attendance[key];
    setTogglingKey(p.id);
    setAttendance((prev) => ({ ...prev, [key]: nextPresent }));

    const { error } = await supabase.from("attendance").upsert(
      {
        event_id: event.id,
        participant_id: p.id,
        participant_name: p.full_name,
        participant_gmail: p.gmail,
        present: nextPresent,
        marked_by: user.id,
      },
      { onConflict: "event_id,participant_gmail" }
    );

    setTogglingKey(null);
    if (error) {
      setAttendance((prev) => ({ ...prev, [key]: !nextPresent }));
      toast({ title: "Attendance update failed", description: error.message, variant: "destructive" });
      return;
    }
    toast({
      title: nextPresent ? "Marked Present" : "Marked Absent",
      description: `${p.full_name} — ${nextPresent ? "eligible for Duty Leave" : "removed from Duty Leave"}`,
    });
  };

  const markAllPresent = async (presentValue: boolean) => {
    if (!event || !user || participants.length === 0) return;
    setMarkingAll(true);
    const rows = participants
      .filter((p) => keyFor(p))
      .map((p) => ({
        event_id: event.id,
        participant_id: p.id,
        participant_name: p.full_name,
        participant_gmail: p.gmail,
        present: presentValue,
        marked_by: user.id,
      }));

    const { error } = await supabase
      .from("attendance")
      .upsert(rows, { onConflict: "event_id,participant_gmail" });

    setMarkingAll(false);
    if (error) {
      toast({ title: "Bulk update failed", description: error.message, variant: "destructive" });
      return;
    }

    const nextMap: Record<string, boolean> = {};
    rows.forEach((r) => {
      nextMap[String(r.participant_gmail).trim().toLowerCase()] = presentValue;
    });
    setAttendance(nextMap);
    toast({
      title: presentValue ? "All participants marked Present" : "All participants marked Absent",
    });
  };

  const downloadCsv = () => {
    if (!event || participants.length === 0) return;
    const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const head = ["Name", "Gmail", "Phone", "Semester", "Department", "Division", "Roll No", "Payment Screenshot", "Attendance", "Registered At"];
    const rows = participants.map((p) => {
      const m = metaFor(p);
      const ssVal = p?.answers?.[PAYMENT_SCREENSHOT_KEY];
      return [
        p.full_name,
        p.gmail,
        p.phone,
        p.semester ?? "",
        m.department,
        m.division,
        m.rollNo,
        typeof ssVal === "string" && ssVal.startsWith("data:") ? "Uploaded (view in portal)" : ssVal ?? "",
        attendance[keyFor(p)] ? "Present" : "Absent",
        new Date(p.created_at).toLocaleString(),
      ];
    });
    const csv = "\uFEFF" + [head, ...rows].map((r) => r.map(esc).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `${event.slug || event.name}-participants.csv`;
    a.click();
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return participants;
    return participants.filter((p) => {
      const m = metaFor(p);
      return (
        String(p.full_name ?? "").toLowerCase().includes(q) ||
        String(p.gmail ?? "").toLowerCase().includes(q) ||
        String(p.phone ?? "").toLowerCase().includes(q) ||
        String(p.semester ?? "").toLowerCase().includes(q) ||
        m.department.toLowerCase().includes(q) ||
        m.division.toLowerCase().includes(q) ||
        m.rollNo.toLowerCase().includes(q)
      );
    });
  }, [participants, search]);

  const presentCount = useMemo(
    () => participants.filter((p) => attendance[keyFor(p)]).length,
    [participants, attendance]
  );

  return (
    <Layout>
      <div className="container py-8 md:py-10 max-w-5xl space-y-6">
        <BackButton />
        {loading ? (
          <div className="rounded-2xl border border-border bg-white p-16 text-center shadow-sm">
            <Loader2 className="h-7 w-7 text-primary animate-spin mx-auto mb-2" />
            <p className="text-sm text-muted-foreground">Loading participants and attendance...</p>
          </div>
        ) : !event ? (
          <div className="rounded-2xl border border-border bg-white p-12 text-center text-muted-foreground shadow-sm">
            Event not found or you do not have coordinator access.
          </div>
        ) : (
          <>
            {/* HEADER */}
            <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-gold">
                    {event.community} · Participants &amp; Attendance
                  </div>
                  <h1 className="mt-1 text-2xl md:text-3xl font-bold text-foreground">{event.name}</h1>
                  <div className="mt-3 flex flex-wrap items-center gap-3 text-xs sm:text-sm text-muted-foreground">
                    {event.event_date && (
                      <span className="flex items-center gap-1.5">
                        <Calendar className="h-4 w-4 text-primary" />
                        {new Date(event.event_date).toLocaleDateString()}
                      </span>
                    )}
                    {event.venue && (
                      <span className="flex items-center gap-1.5">
                        <MapPin className="h-4 w-4 text-primary" />
                        {event.venue}
                      </span>
                    )}
                    <Badge variant="outline" className="capitalize bg-white">
                      {event.status}
                    </Badge>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button asChild size="sm" variant="outline" className="bg-secondary/60">
                    <Link to={`/events/${event.slug ?? event.id}`}>
                      <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                      Event Page
                    </Link>
                  </Button>
                  <Button asChild size="sm" variant="outline" className="bg-secondary/60">
                    <Link to="/dashboard">Go to Duty Leave</Link>
                  </Button>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-border/70 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="bg-secondary/40 text-xs font-semibold">
                    <Users className="h-3.5 w-3.5 mr-1 text-primary" />
                    {participants.length} Registered
                  </Badge>
                  <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-50 text-xs font-semibold">
                    <UserCheck className="h-3.5 w-3.5 mr-1" />
                    {presentCount} Marked Present (Eligible for Duty Leave)
                  </Badge>
                </div>
              </div>
            </div>

            {/* PARTICIPANTS & ATTENDANCE TABLE */}
            <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-border flex flex-wrap items-center justify-between gap-3 bg-secondary/40">
                <div className="relative flex-1 min-w-[210px] max-w-sm">
                  <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search name, email, phone, sem..."
                    className="h-9 pl-9 bg-background text-xs"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={markingAll || participants.length === 0}
                    onClick={() => void markAllPresent(true)}
                    className="h-9 bg-emerald-50 text-xs font-semibold border-emerald-300 text-emerald-700 hover:bg-emerald-100"
                  >
                    {markingAll ? (
                      <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                    )}
                    Mark All Present
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={participants.length === 0}
                    onClick={downloadCsv}
                    className="h-9 bg-secondary/60 text-xs font-semibold"
                  >
                    <Download className="h-3.5 w-3.5 mr-1.5" />
                    Export CSV
                  </Button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-border bg-secondary/40 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      <th className="py-3 px-4 w-12 text-center">#</th>
                      <th className="py-3 px-4">Participant</th>
                      <th className="py-3 px-4">Contact</th>
                      <th className="py-3 px-4">Class / Roll</th>
                      <th className="py-3 px-4 text-right">Attendance / Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {filtered.map((p, idx) => {
                      const isPresent = Boolean(attendance[keyFor(p)]);
                      const busy = togglingKey === p.id;
                      const deleting = deletingId === p.id;
                      const m = metaFor(p);
                      const classParts = [p.semester, m.department, m.division].filter(Boolean).join(" · ");
                      return (
                        <tr key={p.id} className="hover:bg-secondary/20 transition-smooth">
                          <td className="py-3 px-4 text-center text-xs font-semibold text-muted-foreground">
                            {idx + 1}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-foreground">{p.full_name}</div>
                            <div className="text-[11px] text-muted-foreground">
                              Registered {new Date(p.created_at).toLocaleDateString()}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-muted-foreground space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <Mail className="h-3 w-3 text-primary shrink-0" />
                              <span>{p.gmail}</span>
                            </div>
                            {p.phone && (
                              <div className="flex items-center gap-1.5">
                                <Phone className="h-3 w-3 text-primary shrink-0" />
                                <span>{p.phone}</span>
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs text-foreground">
                            <div>{classParts || "—"}</div>
                            {m.rollNo && (
                              <div className="text-[11px] text-muted-foreground">Roll: {m.rollNo}</div>
                            )}
                            {(() => {
                              const ans = p?.answers && typeof p.answers === "object" ? p.answers : {};
                              const entries = Object.entries(ans).filter(([, v]) => isImageOrUrlValue(v)) as Array<[string, string]>;
                              if (entries.length === 0) return null;
                              return (
                                <div className="mt-1 flex flex-wrap gap-1.5">
                                  {entries.map(([k, u], idx) => (
                                    <button
                                      key={k}
                                      type="button"
                                      onClick={() =>
                                        setPreviewImg({
                                          title: `${p.full_name} — ${k === PAYMENT_SCREENSHOT_KEY ? "Payment Screenshot" : `Attachment ${idx + 1}`}`,
                                          url: u,
                                        })
                                      }
                                      className="inline-flex items-center gap-1 rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary hover:bg-primary/20"
                                    >
                                      {k === PAYMENT_SCREENSHOT_KEY
                                        ? "View Payment SS"
                                        : `View Screenshot${entries.length > 1 ? ` ${idx + 1}` : ""}`}
                                    </button>
                                  ))}
                                </div>
                              );
                            })()}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                disabled={busy || deleting}
                                variant={isPresent ? "default" : "outline"}
                                onClick={() => void toggleAttendance(p)}
                                className={`h-8 px-3 text-xs font-semibold ${
                                  isPresent
                                    ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                                    : "bg-secondary/60 text-muted-foreground hover:text-foreground"
                                }`}
                              >
                                {busy ? (
                                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                                ) : isPresent ? (
                                  <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                                ) : (
                                  <Circle className="h-3.5 w-3.5 mr-1.5" />
                                )}
                                {isPresent ? "Present" : "Mark Present"}
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={deleting || busy}
                                onClick={() => void deleteParticipant(p)}
                                title={`Delete ${p.full_name}`}
                                className="h-8 px-2.5 bg-secondary/60 text-destructive border-destructive/30 hover:bg-destructive/15 hover:text-destructive"
                              >
                                {deleting ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {filtered.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
                          {participants.length === 0
                            ? "No participants registered yet."
                            : "No matching participants found."}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>

      <Dialog open={Boolean(previewImg)} onOpenChange={(open) => !open && setPreviewImg(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-sm">{previewImg?.title}</DialogTitle>
          </DialogHeader>
          {previewImg && (
            <div className="space-y-3">
              <div className="rounded-lg border border-border bg-secondary/30 p-2 flex items-center justify-center">
                <img
                  src={previewImg.url}
                  alt={previewImg.title}
                  className="max-h-[65vh] w-auto object-contain rounded"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button asChild size="sm" variant="outline">
                  <a href={previewImg.url} download="payment-screenshot.webp" target="_blank" rel="noopener noreferrer">
                    <Download className="h-3.5 w-3.5 mr-1.5" />
                    Download
                  </a>
                </Button>
                <Button size="sm" onClick={() => setPreviewImg(null)}>Close</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Layout>
  );
};

export default Coordinator;
