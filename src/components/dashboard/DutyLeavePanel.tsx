import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  FileText,
  Download,
  RefreshCw,
  Loader2,
  Printer,
  Eye,
  UserMinus,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  Clock,
  Calendar,
  BookOpen,
  Users,
  UserCheck,
  ClipboardCheck,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  DUTY_LEAVE_DEPARTMENTS,
  DUTY_LEAVE_SEMESTERS,
  ROWS_PER_FORM,
  parseStudentFromParticipant,
  groupDutyLeaveStudents,
  formatDutyLeaveDate,
  buildDateSubjectPeriodText,
  generateDutyLeavePdfBlob,
  buildDutyLeaveHtmlDocument,
  type DutyLeaveStudent,
  type DutyLeaveGroup,
  type DutyLeaveFormConfig,
  type ExecomProfileHint,
} from "@/lib/dutyLeave";

export interface DutyLeaveEventSummary {
  id: string;
  name: string;
  community: string;
  event_date: string | null;
  status: string;
}

interface DutyLeavePanelProps {
  events: DutyLeaveEventSummary[];
  coordinatorDefaultName?: string;
}

const PERIOD_PRESETS = [
  { label: "Full Day (P1–P7)", value: "Period 1–7" },
  { label: "Forenoon (P1–P4)", value: "Period 1–4" },
  { label: "Afternoon (P5–P7)", value: "Period 5–7" },
  { label: "P1–P2", value: "Period 1–2" },
  { label: "P3–P4", value: "Period 3–4" },
  { label: "P5–P6", value: "Period 5–6" },
];

const draftStorageKey = (eventId: string) => `ieprn-duty-leave-v2-${eventId}`;

export const DutyLeavePanel = ({
  events,
  coordinatorDefaultName,
}: DutyLeavePanelProps) => {
  const { user } = useAuth();
  const [selectedEventId, setSelectedEventId] = useState<string>(() => events[0]?.id ?? "");

  useEffect(() => {
    if (!selectedEventId && events.length > 0) {
      setSelectedEventId(events[0].id);
    } else if (selectedEventId && events.length > 0 && !events.some((e) => e.id === selectedEventId)) {
      setSelectedEventId(events[0].id);
    }
  }, [events, selectedEventId]);

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) ?? null,
    [events, selectedEventId]
  );

  const [loading, setLoading] = useState(false);
  const [totalRegistered, setTotalRegistered] = useState(0);
  const [presentCount, setPresentCount] = useState(0);
  const [students, setStudents] = useState<DutyLeaveStudent[]>([]);

  const [eventTitle, setEventTitle] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [subject, setSubject] = useState("");
  const [period, setPeriod] = useState("");
  const [coordinatorName, setCoordinatorName] = useState(
    coordinatorDefaultName || user?.user_metadata?.full_name || user?.email || ""
  );

  const [downloadingCombined, setDownloadingCombined] = useState(false);
  const [downloadingGroupKey, setDownloadingGroupKey] = useState<string | null>(null);
  const [alert, setAlert] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [previewTitle, setPreviewTitle] = useState("");
  const [previewHtml, setPreviewHtml] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);

  const loadPresentAttendees = async (
    evt: DutyLeaveEventSummary | null,
    ignoreDraft = false
  ) => {
    if (!evt) {
      setStudents([]);
      setTotalRegistered(0);
      setPresentCount(0);
      return;
    }

    setLoading(true);
    setAlert(null);

    try {
      const [{ data: parts, error: pErr }, { data: att, error: aErr }, { data: regs }] =
        await Promise.all([
          supabase
            .from("event_participants")
            .select("id, full_name, gmail, semester, answers")
            .eq("event_id", evt.id)
            .order("created_at", { ascending: true }),
          supabase
            .from("attendance")
            .select("participant_id, participant_gmail, present")
            .eq("event_id", evt.id)
            .eq("present", true),
          supabase
            .from("registrations")
            .select("gmail, branch, division, semester")
            .eq("status", "approved"),
        ]);

      if (pErr) throw pErr;
      if (aErr) throw aErr;

      const allParts = (parts ?? []) as Array<{
        id: string;
        full_name: string;
        gmail: string;
        semester: string | null;
        answers: Record<string, unknown> | null;
      }>;
      const presentAtt = att ?? [];
      const presentIdSet = new Set(presentAtt.map((a) => a.participant_id).filter(Boolean));
      const presentGmailSet = new Set(
        presentAtt
          .map((a) => String(a.participant_gmail ?? "").trim().toLowerCase())
          .filter(Boolean)
      );

      const hintMap = new Map<string, ExecomProfileHint>();
      for (const r of regs ?? []) {
        const gm = String(r.gmail ?? "").trim().toLowerCase();
        if (gm) hintMap.set(gm, r as ExecomProfileHint);
      }

      // Strictly include only attendance-marked (present === true) participants
      const presentRows = allParts.filter(
        (p) =>
          presentIdSet.has(p.id) ||
          presentGmailSet.has(String(p.gmail ?? "").trim().toLowerCase())
      );

      setTotalRegistered(allParts.length);
      setPresentCount(presentRows.length);

      const parsed = presentRows.map((row) =>
        parseStudentFromParticipant(
          row,
          hintMap.get(String(row.gmail ?? "").trim().toLowerCase())
        )
      );

      if (!ignoreDraft) {
        try {
          const rawDraft = localStorage.getItem(draftStorageKey(evt.id));
          if (rawDraft) {
            const draft = JSON.parse(rawDraft);
            if (typeof draft.eventTitle === "string") setEventTitle(draft.eventTitle);
            if (typeof draft.eventDate === "string") setEventDate(draft.eventDate);
            if (typeof draft.subject === "string") setSubject(draft.subject);
            if (typeof draft.period === "string") setPeriod(draft.period);
            if (typeof draft.coordinatorName === "string") setCoordinatorName(draft.coordinatorName);
            if (Array.isArray(draft.students)) {
              const savedMap = new Map<string, DutyLeaveStudent>(
                draft.students.map((s: DutyLeaveStudent) => [s.id, s])
              );
              // Keep only currently present attendees, applying any inline edits made to them
              const merged = parsed.map((s) => savedMap.get(s.id) ?? s);
              setStudents(merged);
              setLoading(false);
              return;
            }
          }
        } catch {
          // ignore malformed draft
        }
      }

      setStudents(parsed);
    } catch (err: any) {
      setAlert({ type: "error", text: err?.message || "Failed to load attendance-marked participants." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!selectedEvent) {
      setEventTitle("");
      setEventDate("");
      setSubject("");
      setPeriod("");
      setStudents([]);
      return;
    }

    setEventTitle(
      selectedEvent.community
        ? `${selectedEvent.community} — ${selectedEvent.name}`
        : selectedEvent.name
    );
    setEventDate(formatDutyLeaveDate(selectedEvent.event_date));
    setSubject("");
    setPeriod("");
    setCoordinatorName(
      coordinatorDefaultName || user?.user_metadata?.full_name || user?.email || ""
    );
    void loadPresentAttendees(selectedEvent, false);
  }, [selectedEvent?.id]);

  // Persist local draft automatically without touching database
  useEffect(() => {
    if (!selectedEvent || loading) return;
    try {
      localStorage.setItem(
        draftStorageKey(selectedEvent.id),
        JSON.stringify({
          eventTitle,
          eventDate,
          subject,
          period,
          coordinatorName,
          students,
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [selectedEvent?.id, loading, eventTitle, eventDate, subject, period, coordinatorName, students]);

  const config: DutyLeaveFormConfig = useMemo(
    () => ({
      eventTitle: eventTitle.trim() || selectedEvent?.name || "CEP Event",
      community: selectedEvent?.community || "IEprn",
      eventDate,
      subject,
      period,
      coordinatorName,
    }),
    [eventTitle, selectedEvent, eventDate, subject, period, coordinatorName]
  );

  const groups = useMemo(
    () => groupDutyLeaveStudents(students, config.eventTitle),
    [students, config.eventTitle]
  );

  const includedStudents = useMemo(() => students.filter((s) => s.included), [students]);
  const removedStudents = useMemo(() => students.filter((s) => !s.included), [students]);

  const unassignedCount = useMemo(
    () =>
      includedStudents.filter(
        (s) => s.department === "Unassigned" || s.semester === "Unassigned"
      ).length,
    [includedStudents]
  );

  const updateStudentField = (
    id: string,
    field: keyof DutyLeaveStudent,
    value: string | boolean
  ) => {
    setStudents((prev) => prev.map((s) => (s.id === id ? { ...s, [field]: value } : s)));
  };

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const ensurePeriodProvided = () => {
    if (!period.trim()) {
      setAlert({
        type: "error",
        text: "Specify Period(s) first (e.g., Period 1–4 or Full Day) before exporting or previewing.",
      });
      return false;
    }
    return true;
  };

  const handleDownloadGroupPdf = (group: DutyLeaveGroup) => {
    if (!ensurePeriodProvided()) return;
    setDownloadingGroupKey(group.key);
    setAlert(null);
    try {
      const blob = generateDutyLeavePdfBlob([group], config);
      triggerDownload(blob, group.pdfFilename);
      setAlert({
        type: "success",
        text: `Downloaded ${group.pdfFilename} (${group.students.length} student${group.students.length === 1 ? "" : "s"}).`,
      });
    } catch (err: any) {
      setAlert({ type: "error", text: err?.message || "Failed to generate PDF." });
    } finally {
      setDownloadingGroupKey(null);
    }
  };

  const handleDownloadCombinedPdf = () => {
    if (groups.length === 0 || !ensurePeriodProvided()) return;
    setDownloadingCombined(true);
    setAlert(null);
    try {
      const blob = generateDutyLeavePdfBlob(groups, config);
      const safeEvt = (config.eventTitle || "Event").replace(/[<>:"/\\|?*]+/g, "").replace(/\s+/g, "_");
      triggerDownload(blob, `All_Duty_Leave_${safeEvt}.pdf`);
      setAlert({
        type: "success",
        text: `Downloaded combined PDF covering ${groups.length} class group${groups.length === 1 ? "" : "s"}.`,
      });
    } catch (err: any) {
      setAlert({ type: "error", text: err?.message || "Failed to generate combined PDF." });
    } finally {
      setDownloadingCombined(false);
    }
  };

  const handlePreview = (targetGroups: DutyLeaveGroup[], label: string) => {
    if (targetGroups.length === 0 || !ensurePeriodProvided()) return;
    setPreviewTitle(label);
    setPreviewHtml(buildDutyLeaveHtmlDocument(targetGroups, config));
    setPreviewOpen(true);
  };

  const handlePrint = (targetGroups: DutyLeaveGroup[]) => {
    if (targetGroups.length === 0 || !ensurePeriodProvided()) return;
    const html = buildDutyLeaveHtmlDocument(targetGroups, config);
    const win = window.open("", "_blank");
    if (!win) {
      setAlert({
        type: "error",
        text: "Popup blocked — please allow popups or use Preview Sheet / Download PDF.",
      });
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    window.setTimeout(() => win.print(), 250);
  };

  const handleResetDraft = () => {
    if (!selectedEvent) return;
    localStorage.removeItem(draftStorageKey(selectedEvent.id));
    setEventTitle(
      selectedEvent.community
        ? `${selectedEvent.community} — ${selectedEvent.name}`
        : selectedEvent.name
    );
    setEventDate(formatDutyLeaveDate(selectedEvent.event_date));
    setSubject("");
    setPeriod("");
    void loadPresentAttendees(selectedEvent, true);
  };

  return (
    <div className="space-y-5">
      {/* CONFIGURATION HEADER CARD */}
      <div className="rounded-2xl border border-border bg-white p-5 md:p-6 shadow-sm space-y-5">
        <div className="flex flex-col gap-4 border-b border-border/70 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground">CEP Duty Leave Generator</h2>
              <p className="text-xs text-muted-foreground">
                Generates official CEP Request for Duty Leave sheets exclusively for participants marked Present.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select event"
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="h-9 rounded-xl border border-border bg-white px-3 text-xs font-semibold text-foreground max-w-[260px] sm:max-w-[320px] truncate"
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
              disabled={loading || !selectedEvent}
              onClick={() => void loadPresentAttendees(selectedEvent, false)}
              className="h-9 bg-white text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loading || !selectedEvent}
              onClick={handleResetDraft}
              className="h-9 bg-white text-xs"
              title="Reset local edits and reload attendance"
            >
              <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
              Reset
            </Button>

            {selectedEvent && (
              <Button
                asChild
                size="sm"
                className="h-9 bg-primary/10 text-primary hover:bg-primary/20 border-0 shadow-none text-xs font-semibold"
              >
                <Link to={`/events/${selectedEvent.id}/coordinator`}>
                  <ClipboardCheck className="h-3.5 w-3.5 mr-1.5" />
                  Mark Attendance
                </Link>
              </Button>
            )}
          </div>
        </div>

        {/* ATTENDANCE-ONLY POLICY BANNER */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-emerald-900">
            <UserCheck className="h-4 w-4 text-emerald-700 shrink-0" />
            <span>
              <strong>Attendance Verified Only:</strong> Duty leave is restricted to participants marked <strong>Present</strong> ({presentCount} of {totalRegistered} registered).
            </span>
          </div>
          {selectedEvent && (
            <Link
              to={`/events/${selectedEvent.id}/coordinator`}
              className="font-semibold text-primary hover:underline"
            >
              Open Participants &amp; Attendance →
            </Link>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-4 space-y-1.5">
            <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 text-primary" />
              Nature of duty / programme attended *
            </label>
            <Input
              value={eventTitle}
              onChange={(e) => setEventTitle(e.target.value)}
              placeholder="Event or workshop name"
              className="h-9 text-xs bg-secondary/20"
            />
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-primary" />
              Date
            </label>
            <Input
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              placeholder="DD/MM/YYYY"
              className="h-9 text-xs bg-secondary/20"
            />
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5 text-muted-foreground" />
              Subject
            </label>
            <Input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Optional"
              className="h-9 text-xs bg-secondary/20"
            />
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-gold" />
              Period(s) *
            </label>
            <Input
              value={period}
              onChange={(e) => {
                setPeriod(e.target.value);
                if (alert?.type === "error") setAlert(null);
              }}
              placeholder="e.g. Period 1–4"
              className={`h-9 text-xs font-semibold ${
                !period.trim() ? "border-amber-400 bg-amber-50/50" : "bg-secondary/20"
              }`}
            />
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <UserCheck className="h-3.5 w-3.5 text-primary" />
              Staff In Charge
            </label>
            <Input
              value={coordinatorName}
              onChange={(e) => setCoordinatorName(e.target.value)}
              placeholder="Coordinator name"
              className="h-9 text-xs bg-secondary/20"
            />
          </div>
        </div>

        {/* QUICK PERIOD PRESETS */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-muted-foreground mr-1">Quick Periods:</span>
          {PERIOD_PRESETS.map((preset) => (
            <button
              key={preset.value}
              type="button"
              onClick={() => {
                setPeriod(preset.value);
                if (alert?.type === "error") setAlert(null);
              }}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-smooth ${
                period === preset.value
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-secondary/40 text-muted-foreground border-border hover:text-foreground hover:bg-secondary"
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* ALERT */}
        {alert && (
          <div
            className={`rounded-xl border p-3 text-xs font-medium flex items-center justify-between gap-2 ${
              alert.type === "success"
                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                : "bg-red-50 text-destructive border-destructive/30"
            }`}
          >
            <div className="flex items-center gap-2">
              {alert.type === "success" ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 text-destructive shrink-0" />
              )}
              <span>{alert.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setAlert(null)}
              className="text-[11px] underline opacity-80 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* SUMMARY + BULK EXPORTS */}
        <div className="pt-4 border-t border-border/70 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="bg-secondary/40 text-xs font-semibold">
              <Users className="h-3 w-3 mr-1 text-primary" />
              {includedStudents.length} Eligible Present ({totalRegistered} registered)
            </Badge>
            <Badge className="bg-primary/10 text-primary border border-primary/20 hover:bg-primary/15 text-xs font-semibold">
              {groups.length} Class Form{groups.length === 1 ? "" : "s"}
            </Badge>
            {groups.map((g) => (
              <span
                key={g.key}
                className="rounded-md border border-border bg-secondary/40 px-2 py-0.5 text-[11px] font-medium text-foreground"
              >
                {g.classLabel} ({g.students.length})
              </span>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={groups.length === 0}
              onClick={() => handlePreview(groups, `All Forms (${groups.length} classes)`)}
              className="h-9 bg-white text-xs font-semibold"
            >
              <Eye className="h-3.5 w-3.5 mr-1.5" />
              Preview All
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={groups.length === 0}
              onClick={() => handlePrint(groups)}
              className="h-9 bg-white text-xs font-semibold"
            >
              <Printer className="h-3.5 w-3.5 mr-1.5" />
              Print All
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={groups.length === 0 || downloadingCombined}
              onClick={handleDownloadCombinedPdf}
              className="h-9 bg-gradient-emerald text-primary-foreground shadow-sm text-xs font-semibold"
            >
              {downloadingCombined ? (
                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5 mr-1.5" />
              )}
              Download Combined PDF
            </Button>
          </div>
        </div>
      </div>

      {/* UNASSIGNED WARNING */}
      {unassignedCount > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <strong>
              {unassignedCount} present student{unassignedCount === 1 ? " has" : "s have"} missing Department or Semester details.
            </strong>{" "}
            Select their Department, Semester, Division, and Roll No. in the table below — they will automatically regroup into the right class sheet.
          </div>
        </div>
      )}

      {/* STUDENTS / GROUPS LIST */}
      {loading ? (
        <div className="rounded-2xl border border-border bg-white p-12 text-center shadow-sm space-y-2">
          <Loader2 className="h-7 w-7 text-primary animate-spin mx-auto" />
          <p className="text-xs text-muted-foreground">Loading attendance-marked participants...</p>
        </div>
      ) : includedStudents.length === 0 && removedStudents.length === 0 ? (
        <div className="rounded-2xl border border-border bg-white p-10 text-center shadow-sm space-y-3">
          <Users className="h-10 w-10 text-muted-foreground/40 mx-auto" />
          <h3 className="text-sm font-bold text-foreground">No Attendance-Marked Participants Found</h3>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            {totalRegistered > 0
              ? `This event has ${totalRegistered} registered participant(s), but none are marked Present yet. Mark attendance first to generate Duty Leave forms.`
              : "No participants have been marked Present for this event yet."}
          </p>
          {selectedEvent && (
            <div className="pt-1">
              <Button asChild size="sm" className="bg-gradient-emerald text-primary-foreground text-xs font-semibold">
                <Link to={`/events/${selectedEvent.id}/coordinator`}>
                  <ClipboardCheck className="h-3.5 w-3.5 mr-1.5" />
                  Mark Attendance ({totalRegistered} Registered)
                </Link>
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((group) => {
            const pageCount = Math.ceil(group.students.length / ROWS_PER_FORM);
            const dspPreview = buildDateSubjectPeriodText(config);

            return (
              <div
                key={group.key}
                className="rounded-2xl border border-border bg-white shadow-sm overflow-hidden"
              >
                {/* GROUP HEADER */}
                <div className="px-4 py-3 bg-secondary/50 border-b border-border flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-foreground">{group.classLabel}</span>
                    <Badge variant="outline" className="bg-white text-[11px] font-semibold">
                      {group.students.length} present · {pageCount}{" "}
                      {pageCount === 1 ? "sheet" : "sheets"}
                    </Badge>
                    <span className="hidden md:inline rounded-md border border-border bg-white px-2 py-0.5 text-[11px] font-mono text-muted-foreground">
                      {group.pdfFilename}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handlePreview([group], `${group.classLabel} — ${group.pdfFilename}`)}
                      className="h-8 px-2.5 bg-white text-xs font-semibold"
                    >
                      <Eye className="h-3.5 w-3.5 mr-1" />
                      Preview
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handlePrint([group])}
                      className="h-8 px-2.5 bg-white text-xs font-semibold"
                    >
                      <Printer className="h-3.5 w-3.5 mr-1" />
                      Print
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={downloadingGroupKey === group.key}
                      onClick={() => handleDownloadGroupPdf(group)}
                      className="h-8 px-3 bg-primary/10 text-primary hover:bg-primary/20 text-xs font-semibold border-0 shadow-none"
                    >
                      {downloadingGroupKey === group.key ? (
                        <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5 mr-1" />
                      )}
                      PDF
                    </Button>
                  </div>
                </div>

                {/* STUDENT TABLE */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-border bg-white text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        <th className="py-2.5 px-3 w-10 text-center">Sl.</th>
                        <th className="py-2.5 px-3 min-w-[170px]">Student Name</th>
                        <th className="py-2.5 px-2.5 w-28">Department</th>
                        <th className="py-2.5 px-2.5 w-24">Semester</th>
                        <th className="py-2.5 px-2.5 w-20">Div</th>
                        <th className="py-2.5 px-2.5 w-24">Roll No.</th>
                        <th className="py-2.5 px-3 min-w-[160px]">Date, Subject and Period</th>
                        <th className="py-2.5 px-3 w-16 text-right">Drop</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {group.students.map((student, idx) => {
                        const isKnownDept = DUTY_LEAVE_DEPARTMENTS.includes(student.department as any);
                        return (
                          <tr key={student.id} className="hover:bg-secondary/20 transition-smooth">
                            <td className="py-2 px-3 text-center font-semibold text-muted-foreground">
                              {idx + 1}
                            </td>
                            <td className="py-2 px-3">
                              <Input
                                value={student.name}
                                onChange={(e) => updateStudentField(student.id, "name", e.target.value)}
                                className="h-8 text-xs font-semibold bg-white"
                              />
                              {student.rawSource && (
                                <span className="text-[10px] text-muted-foreground block mt-0.5 truncate max-w-[200px]">
                                  Reg: {student.rawSource}
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-2.5">
                              <select
                                value={isKnownDept ? student.department : "__custom__"}
                                onChange={(e) => {
                                  if (e.target.value === "__custom__") {
                                    const custom = window.prompt(
                                      "Enter Department code (e.g. CE):",
                                      student.department === "Unassigned" ? "" : student.department
                                    );
                                    if (custom?.trim()) {
                                      updateStudentField(student.id, "department", custom.trim().toUpperCase());
                                    }
                                  } else {
                                    updateStudentField(student.id, "department", e.target.value);
                                  }
                                }}
                                className={`h-8 w-full rounded-md border px-2 text-xs font-semibold bg-white ${
                                  student.department === "Unassigned"
                                    ? "border-amber-400 bg-amber-50 text-amber-800"
                                    : "border-input text-foreground"
                                }`}
                              >
                                <option value="__custom__">
                                  {student.department === "Unassigned"
                                    ? "Unassigned..."
                                    : isKnownDept
                                    ? "Custom..."
                                    : student.department}
                                </option>
                                {DUTY_LEAVE_DEPARTMENTS.map((dept) => (
                                  <option key={dept} value={dept}>{dept}</option>
                                ))}
                              </select>
                            </td>
                            <td className="py-2 px-2.5">
                              <select
                                value={student.semester}
                                onChange={(e) => updateStudentField(student.id, "semester", e.target.value)}
                                className={`h-8 w-full rounded-md border px-2 text-xs font-semibold bg-white ${
                                  student.semester === "Unassigned"
                                    ? "border-amber-400 bg-amber-50 text-amber-800"
                                    : "border-input text-foreground"
                                }`}
                              >
                                <option value="Unassigned">Select</option>
                                {DUTY_LEAVE_SEMESTERS.map((sem) => (
                                  <option key={sem} value={sem}>{sem}</option>
                                ))}
                              </select>
                            </td>
                            <td className="py-2 px-2.5">
                              <Input
                                value={student.division}
                                onChange={(e) =>
                                  updateStudentField(student.id, "division", e.target.value.toUpperCase())
                                }
                                placeholder="A"
                                maxLength={4}
                                className="h-8 text-xs text-center font-semibold bg-white"
                              />
                            </td>
                            <td className="py-2 px-2.5">
                              <Input
                                value={student.rollNo}
                                onChange={(e) => updateStudentField(student.id, "rollNo", e.target.value)}
                                placeholder="Roll"
                                className="h-8 text-xs text-center font-mono bg-white"
                              />
                            </td>
                            <td className="py-2 px-3">
                              <Input
                                value={student.customDateSubjectPeriod ?? ""}
                                onChange={(e) =>
                                  updateStudentField(student.id, "customDateSubjectPeriod", e.target.value)
                                }
                                placeholder={dspPreview || "Enter Period above"}
                                className="h-8 text-xs bg-white"
                              />
                            </td>
                            <td className="py-2 px-3 text-right">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => updateStudentField(student.id, "included", false)}
                                className="h-8 px-2 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                                title="Exclude student"
                              >
                                <UserMinus className="h-3.5 w-3.5" />
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* REMOVED STUDENTS TRAY */}
      {removedStudents.length > 0 && (
        <div className="rounded-2xl border border-border bg-secondary/40 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-foreground">
              Excluded from Duty Leave ({removedStudents.length})
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setStudents((prev) => prev.map((s) => ({ ...s, included: true })))}
              className="h-7 px-2.5 bg-white text-xs"
            >
              <RotateCcw className="h-3 w-3 mr-1" />
              Restore All
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {removedStudents.map((s) => (
              <div
                key={s.id}
                className="flex items-center gap-2 rounded-lg border border-border bg-white px-2.5 py-1 text-xs"
              >
                <span className="font-medium text-foreground">{s.name}</span>
                <button
                  type="button"
                  onClick={() => updateStudentField(s.id, "included", true)}
                  className="font-semibold text-primary hover:underline"
                >
                  Restore
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* LIVE A4 PREVIEW DIALOG */}
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-4xl w-[95vw] h-[90vh] flex flex-col p-0 overflow-hidden bg-slate-100">
          <DialogHeader className="px-5 py-3.5 bg-white border-b border-border shrink-0 flex flex-row items-center justify-between gap-4">
            <div>
              <DialogTitle className="text-sm font-bold text-foreground">
                Duty Leave Preview — {previewTitle}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Official A4 CEP Request for Duty Leave (20 rows per sheet, vacant rows struck out).
              </DialogDescription>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => handlePrint(groups)}
              className="bg-white text-xs mr-6"
            >
              <Printer className="h-3.5 w-3.5 mr-1.5" />
              Print
            </Button>
          </DialogHeader>
          <div className="flex-1 overflow-hidden">
            <iframe
              title="Duty Leave Form Preview"
              srcDoc={previewHtml}
              className="w-full h-full border-0 bg-slate-200"
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};
