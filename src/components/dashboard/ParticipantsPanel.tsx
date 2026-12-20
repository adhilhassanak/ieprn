import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Users,
  Calendar,
  Clock,
  MapPin,
  Search,
  CheckCircle2,
  Circle,
  Download,
  RefreshCw,
  Loader2,
  Mail,
  Phone,
  UserCheck,
  ExternalLink,
  FileText,
  Settings2,
  Trash2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { isEventRegistrationOpen } from "@/lib/eventRegistration";
import { filterUserQuestions } from "@/lib/eventMeta";

export interface ParticipantsEventSummary {
  id: string;
  slug?: string | null;
  name: string;
  community: string;
  event_date: string | null;
  event_time?: string | null;
  venue?: string | null;
  status: string;
  registration_open?: boolean;
  description?: string | null;
  registration_questions?: any;
}

interface ParticipantsPanelProps {
  events: ParticipantsEventSummary[];
  selectedEventId?: string;
  onSelectEventId?: (eventId: string) => void;
  onOpenDutyLeave?: (eventId: string) => void;
}

export const ParticipantsPanel = ({
  events,
  selectedEventId: controlledEventId,
  onSelectEventId,
  onOpenDutyLeave,
}: ParticipantsPanelProps) => {
  const { user } = useAuth();
  const [internalEventId, setInternalEventId] = useState<string>(() => events[0]?.id ?? "");
  const selectedEventId = controlledEventId ?? internalEventId;

  const setSelectedEventId = (id: string) => {
    if (onSelectEventId) onSelectEventId(id);
    else setInternalEventId(id);
  };

  useEffect(() => {
    if (!selectedEventId && events.length > 0) {
      setSelectedEventId(events[0].id);
    } else if (selectedEventId && events.length > 0 && !events.some((e) => e.id === selectedEventId)) {
      setSelectedEventId(events[0].id);
    }
  }, [events, selectedEventId]);

  const selectedSummary = useMemo(
    () => events.find((e) => e.id === selectedEventId) ?? null,
    [events, selectedEventId]
  );

  const [eventDetails, setEventDetails] = useState<any>(null);
  const [participants, setParticipants] = useState<any[]>([]);
  const [attendance, setAttendance] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [search, setSearch] = useState("");
  const [attendanceFilter, setAttendanceFilter] = useState<"all" | "present" | "absent">("all");

  const keyFor = (p: any) => String(p.gmail ?? "").trim().toLowerCase();
  const metaFor = (p: any) => {
    const a = p?.answers && typeof p.answers === "object" ? p.answers : {};
    return {
      department: String(a.department ?? a.dept ?? "").trim(),
      division: String(a.division ?? a.div ?? "").trim(),
      rollNo: String(a.roll_no ?? a.rollNo ?? "").trim(),
    };
  };

  const load = async (eventId: string) => {
    if (!eventId) {
      setEventDetails(null);
      setParticipants([]);
      setAttendance({});
      return;
    }

    setLoading(true);
    const [{ data: ev }, { data: ps }, { data: att }] = await Promise.all([
      supabase.from("events").select("*").eq("id", eventId).maybeSingle(),
      supabase
        .from("event_participants")
        .select("*")
        .eq("event_id", eventId)
        .order("created_at", { ascending: false }),
      supabase.from("attendance").select("*").eq("event_id", eventId),
    ]);

    setEventDetails(ev);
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
    if (selectedEventId) {
      void load(selectedEventId);
    } else {
      setEventDetails(null);
      setParticipants([]);
      setAttendance({});
    }
  }, [selectedEventId]);

  const activeEvent = eventDetails ?? selectedSummary;
  const userQuestions = useMemo(
    () => filterUserQuestions<{ id: string; label: string; type?: string }>(activeEvent?.registration_questions),
    [activeEvent?.registration_questions]
  );

  const toggleAttendance = async (p: any) => {
    if (!activeEvent || !user) return;
    const key = keyFor(p);
    if (!key) {
      toast({
        title: "Missing email",
        description: "Participant must have an email address to record attendance.",
        variant: "destructive",
      });
      return;
    }

    const nextPresent = !attendance[key];
    setTogglingId(p.id);
    setAttendance((prev) => ({ ...prev, [key]: nextPresent }));

    const { error } = await supabase.from("attendance").upsert(
      {
        event_id: activeEvent.id,
        participant_id: p.id,
        participant_name: p.full_name,
        participant_gmail: p.gmail,
        present: nextPresent,
        marked_by: user.id,
      },
      { onConflict: "event_id,participant_gmail" }
    );

    setTogglingId(null);
    if (error) {
      setAttendance((prev) => ({ ...prev, [key]: !nextPresent }));
      toast({ title: "Attendance failed", description: error.message, variant: "destructive" });
      return;
    }

    toast({
      title: nextPresent ? "Marked Present" : "Marked Absent",
      description: `${p.full_name} — ${nextPresent ? "eligible for Duty Leave" : "removed from Duty Leave"}`,
    });
  };

  const markAll = async (presentValue: boolean) => {
    if (!activeEvent || !user || participants.length === 0) return;
    setMarkingAll(true);
    const rows = participants
      .filter((p) => keyFor(p))
      .map((p) => ({
        event_id: activeEvent.id,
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

  const deleteParticipant = async (p: any) => {
    if (!activeEvent) return;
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
          "Delete permission denied (admin access required) or participant was already removed.",
        variant: "destructive",
      });
      return;
    }

    setParticipants((prev) => prev.filter((row) => row.id !== p.id));
    const key = keyFor(p);
    if (key) {
      setAttendance((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
    toast({
      title: "Participant deleted",
      description: `${p.full_name} has been removed from ${activeEvent.name}.`,
    });
  };

  const downloadCsv = () => {
    if (!activeEvent || participants.length === 0) return;
    const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const head = [
      "Name",
      "Gmail",
      "Phone",
      "Semester",
      "Department",
      "Division",
      "Roll No",
      ...userQuestions.map((q) => q.label),
      "Attendance",
      "Registered At",
    ];
    const rows = participants.map((p) => {
      const m = metaFor(p);
      return [
        p.full_name,
        p.gmail,
        p.phone,
        p.semester ?? "",
        m.department,
        m.division,
        m.rollNo,
        ...userQuestions.map((q) => {
          const v = p.answers?.[q.id];
          return Array.isArray(v) ? v.join("; ") : v ?? "";
        }),
        attendance[keyFor(p)] ? "Present" : "Absent",
        new Date(p.created_at).toLocaleString(),
      ];
    });
    const csv = "\uFEFF" + [head, ...rows].map((r) => r.map(esc).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `${activeEvent.slug || activeEvent.name}-participants.csv`;
    a.click();
  };

  const presentCount = useMemo(
    () => participants.filter((p) => attendance[keyFor(p)]).length,
    [participants, attendance]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return participants.filter((p) => {
      const isPresent = Boolean(attendance[keyFor(p)]);
      if (attendanceFilter === "present" && !isPresent) return false;
      if (attendanceFilter === "absent" && isPresent) return false;
      if (!q) return true;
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
  }, [participants, search, attendance, attendanceFilter]);

  return (
    <div className="space-y-5">
      {/* EVENT SELECTOR & EVENT DETAILS CARD */}
      <div className="rounded-2xl border border-border bg-card p-5 md:p-6 shadow-sm space-y-5">
        <div className="flex flex-col gap-4 border-b border-border/70 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground">Event Participants &amp; Attendance</h2>
              <p className="text-xs text-muted-foreground">
                Inspect your event details, view registered participants, and mark attendance for Duty Leave eligibility.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select event"
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="h-9 rounded-xl border border-border bg-secondary/70 px-3 text-xs font-semibold text-foreground max-w-[260px] sm:max-w-[320px] truncate"
            >
              {events.length === 0 && <option value="">No events available</option>}
              {events.map((evt) => (
                <option key={evt.id} value={evt.id}>
                  {evt.community ? `[${evt.community}] ` : ""}
                  {evt.name}
                </option>
              ))}
            </select>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loading || !selectedEventId}
              onClick={() => void load(selectedEventId)}
              className="h-9 bg-secondary/60 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>

            {activeEvent && onOpenDutyLeave && (
              <Button
                type="button"
                size="sm"
                onClick={() => onOpenDutyLeave(activeEvent.id)}
                className="h-9 bg-gradient-emerald text-primary-foreground text-xs font-semibold shadow-sm"
              >
                <FileText className="h-3.5 w-3.5 mr-1.5" />
                Open Duty Leave ({presentCount})
              </Button>
            )}
          </div>
        </div>

        {/* SELECTED EVENT DETAILS SUMMARY */}
        {activeEvent ? (
          <div className="rounded-2xl border border-border bg-secondary/35 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="bg-primary/15 text-primary border border-primary/25 hover:bg-primary/20 text-[11px] font-semibold">
                    {activeEvent.community}
                  </Badge>
                  <Badge variant="outline" className="capitalize bg-secondary/60 text-[11px]">
                    {activeEvent.status}
                  </Badge>
                  {isEventRegistrationOpen(activeEvent) ? (
                    <Badge className="bg-emerald-500/15 text-emerald-300 border border-emerald-400/35 hover:bg-emerald-500/20 text-[11px]">
                      Registrations Open
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="text-[11px]">
                      Registrations Closed
                    </Badge>
                  )}
                </div>
                <h3 className="text-lg font-bold text-foreground">{activeEvent.name}</h3>
                {activeEvent.description && (
                  <p className="text-xs text-muted-foreground line-clamp-2 max-w-3xl">
                    {activeEvent.description}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button asChild size="sm" variant="outline" className="h-8 bg-secondary/60 text-xs">
                  <Link to={`/events/${activeEvent.slug ?? activeEvent.id}`}>
                    <ExternalLink className="h-3.5 w-3.5 mr-1" />
                    Public Page
                  </Link>
                </Button>
                <Button asChild size="sm" variant="outline" className="h-8 bg-secondary/60 text-xs">
                  <Link to={`/events/${activeEvent.id}/manage`}>
                    <Settings2 className="h-3.5 w-3.5 mr-1" />
                    Manage Event
                  </Link>
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 pt-3 border-t border-border/70 text-xs">
              <div className="rounded-xl border border-border bg-card px-3 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                  <Calendar className="h-3 w-3 text-primary" />
                  Date &amp; Time
                </div>
                <div className="mt-1 font-semibold text-foreground truncate">
                  {activeEvent.event_date ? new Date(activeEvent.event_date).toLocaleDateString() : "TBA"}
                  {activeEvent.event_time ? ` · ${activeEvent.event_time}` : ""}
                </div>
              </div>

              <div className="rounded-xl border border-border bg-card px-3 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                  <MapPin className="h-3 w-3 text-primary" />
                  Venue
                </div>
                <div className="mt-1 font-semibold text-foreground truncate">
                  {activeEvent.venue || "TBA"}
                </div>
              </div>

              <div className="rounded-xl border border-border bg-card px-3 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                  <Users className="h-3 w-3 text-primary" />
                  Registered
                </div>
                <div className="mt-1 font-bold text-foreground tabular-nums">
                  {participants.length} Participant{participants.length === 1 ? "" : "s"}
                </div>
              </div>

              <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300 flex items-center gap-1">
                  <UserCheck className="h-3 w-3" />
                  Marked Present
                </div>
                <div className="mt-1 font-bold text-emerald-200 tabular-nums">
                  {presentCount} / {participants.length} Present
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-secondary/20 p-6 text-center text-sm text-muted-foreground">
            You do not have any created or coordinated events yet.
          </div>
        )}
      </div>

      {/* PARTICIPANTS LIST & ATTENDANCE MARKING AREA */}
      {activeEvent && (
        <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-border flex flex-wrap items-center justify-between gap-3 bg-secondary/40">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search participant, email, phone..."
                  className="h-9 pl-9 bg-background text-xs"
                />
              </div>

              <div className="inline-flex rounded-lg border border-border bg-background p-0.5">
                {(["all", "present", "absent"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setAttendanceFilter(f)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold capitalize transition-smooth ${
                      attendanceFilter === f
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={markingAll || participants.length === 0}
                onClick={() => void markAll(true)}
                className="h-9 bg-emerald-500/15 text-xs font-semibold border-emerald-400/35 text-emerald-300 hover:bg-emerald-500/25"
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

          {loading ? (
            <div className="p-12 text-center">
              <Loader2 className="h-7 w-7 text-primary animate-spin mx-auto mb-2" />
              <p className="text-xs text-muted-foreground">Loading participants list...</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="border-b border-border bg-secondary/40 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    <th className="py-3 px-4 w-12 text-center">#</th>
                    <th className="py-3 px-4 min-w-[180px]">Participant</th>
                    <th className="py-3 px-4 min-w-[200px]">Contact</th>
                    <th className="py-3 px-4 min-w-[140px]">Class / Roll</th>
                    {userQuestions.map((q) => (
                      <th key={q.id} className="py-3 px-4 min-w-[130px]">
                        {q.label}
                      </th>
                    ))}
                    <th className="py-3 px-4 text-right min-w-[190px]">Attendance / Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filtered.map((p, idx) => {
                    const isPresent = Boolean(attendance[keyFor(p)]);
                    const busy = togglingId === p.id;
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
                          <div className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
                            <Clock className="h-3 w-3" />
                            {new Date(p.created_at).toLocaleDateString()}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-muted-foreground space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <Mail className="h-3 w-3 text-primary shrink-0" />
                            <span className="truncate max-w-[220px]">{p.gmail}</span>
                          </div>
                          {p.phone && (
                            <div className="flex items-center gap-1.5">
                              <Phone className="h-3 w-3 text-primary shrink-0" />
                              <span>{p.phone}</span>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs font-medium text-foreground">
                          <div>{classParts || "—"}</div>
                          {m.rollNo && (
                            <div className="text-[11px] text-muted-foreground">Roll: {m.rollNo}</div>
                          )}
                        </td>
                        {userQuestions.map((q) => {
                          const v = p.answers?.[q.id];
                          return (
                            <td key={q.id} className="py-3 px-4 text-xs text-muted-foreground">
                              {q.type === "file" && v ? (
                                <a
                                  href={v}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-primary underline"
                                >
                                  View file
                                </a>
                              ) : Array.isArray(v) ? (
                                v.join(", ")
                              ) : (
                                v || "—"
                              )}
                            </td>
                          );
                        })}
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
                      <td
                        colSpan={5 + userQuestions.length}
                        className="py-10 text-center text-sm text-muted-foreground"
                      >
                        {participants.length === 0
                          ? "No participants registered for this event yet."
                          : "No participants match your current filter."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

