import { useEffect, useMemo, useRef, useState } from "react";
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
  Save,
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
import {
  extractDutyLeaveSnapshot,
  mergeDutyLeaveSnapshot,
  type DutyLeaveDbSnapshot,
} from "@/lib/eventMeta";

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
  selectedEventId?: string;
  onSelectEventId?: (eventId: string) => void;
  onOpenParticipants?: (eventId: string) => void;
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
  selectedEventId: controlledEventId,
  onSelectEventId,
  onOpenParticipants,
}: DutyLeavePanelProps) => {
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

  const [saveState, setSaveState] = useState<"idle" | "unsaved" | "saving" | "saved" | "error">("idle");
  const isHydratingRef = useRef(true);
  const autoSaveTimerRef = useRef<number | null>(null);
  const rawQuestionsRef = useRef<unknown>([]);

  const [downloadingCombined, setDownloadingCombined] = useState(false);
  const [downloadingGroupKey, setDownloadingGroupKey] = useState<string | null>(null);
  const [alert, setAlert] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [previewTitle, setPreviewTitle] = useState("");
  const [previewHtml, setPreviewHtml] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);

  const loadPresentAttendees = async (
    evt: DutyLeaveEventSummary | null,
    ignoreSaved = false
  ) => {
    if (!evt) {
      setStudents([]);
      setTotalRegistered(0);
      setPresentCount(0);
      isHydratingRef.current = false;
      return;
    }

    isHydratingRef.current = true;
    setLoading(true);
    setAlert(null);

    try {
      const [{ data: evRow, error: evErr }, { data: parts, error: pErr }, { data: att, error: aErr }, { data: regs }] =
        await Promise.all([
          supabase
            .from("events")
            .select("id, registration_questions")
            .eq("id", evt.id)
            .maybeSingle(),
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

      if (evErr) throw evErr;
      if (pErr) throw pErr;
      if (aErr) throw aErr;

      rawQuestionsRef.current = evRow?.registration_questions ?? [];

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

      if (!ignoreSaved) {
        // Priority 1: Database snapshot on events.registration_questions
        const dbSnap = extractDutyLeaveSnapshot(evRow?.registration_questions);
        let localSnap: Partial<DutyLeaveDbSnapshot> | null = null;
        try {
          const rawLocal = localStorage.getItem(draftStorageKey(evt.id));
          if (rawLocal) localSnap = JSON.parse(rawLocal);
        } catch {
          localSnap = null;
        }

        const snap = dbSnap ?? localSnap;
        if (snap) {
          if (typeof snap.eventTitle === "string" && snap.eventTitle.trim()) {
            setEventTitle(snap.eventTitle);
          }
          if (typeof snap.eventDate === "string") setEventDate(snap.eventDate);
          if (typeof snap.subject === "string") setSubject(snap.subject);
          if (typeof snap.period === "string") setPeriod(snap.period);
          if (typeof snap.coordinatorName === "string" && snap.coordinatorName.trim()) {
            setCoordinatorName(snap.coordinatorName);
          }
          if (Array.isArray(snap.students)) {
            const savedMap = new Map<string, DutyLeaveStudent>(
              snap.students.map((s) => [s.id, s])
            );
            const merged = parsed.map((s) => savedMap.get(s.id) ?? s);
            setStudents(merged);
            setSaveState(dbSnap ? "saved" : "idle");
            return;
          }
        }
      }

      setStudents(parsed);
      setSaveState("idle");
    } catch (err: any) {
      setAlert({ type: "error", text: err?.message || "Failed to load attendance-marked participants." });
    } finally {
      setLoading(false);
      window.setTimeout(() => {
        isHydratingRef.current = false;
      }, 60);
    }
  };

  useEffect(() => {
    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }

    if (!selectedEvent) {
      setEventTitle("");
      setEventDate("");
      setSubject("");
      setPeriod("");
      setStudents([]);
      isHydratingRef.current = false;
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

  const persistToDatabase = async (
    evt: DutyLeaveEventSummary,
    snapshot: DutyLeaveDbSnapshot,
    showSuccessAlert = false
  ) => {
    setSaveState("saving");
    try {
      const nextQuestions = mergeDutyLeaveSnapshot(rawQuestionsRef.current, snapshot);
      const { error } = await supabase
        .from("events")
        .update({ registration_questions: nextQuestions } as any)
        .eq("id", evt.id);

      if (error) throw error;

      rawQuestionsRef.current = nextQuestions;
      try {
        localStorage.setItem(draftStorageKey(evt.id), JSON.stringify(snapshot));
      } catch {
        // ignore localStorage quota error
      }
      setSaveState("saved");
      if (showSuccessAlert) {
        setAlert({
          type: "success",
          text: "Duty leave edits (programme, date, subject, period & student details) saved to database.",
        });
      }
    } catch (err: any) {
      setSaveState("error");
      if (showSuccessAlert) {
        setAlert({
          type: "error",
          text: err?.message || "Could not save edits to database. Check your coordinator/admin permissions.",
        });
      }
    }
  };

  // Auto-save edits to Supabase database (debounced 700ms) + localStorage backup
  useEffect(() => {
    if (isHydratingRef.current || !selectedEvent || loading) return;

    const snapshot: DutyLeaveDbSnapshot = {
      eventTitle,
      eventDate,
      subject,
      period,
      coordinatorName,
      students,
      updatedAt: new Date().toISOString(),
    };

    try {
      localStorage.setItem(draftStorageKey(selectedEvent.id), JSON.stringify(snapshot));
    } catch {
      // ignore localStorage quota error
    }

    setSaveState("unsaved");
    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = window.setTimeout(() => {
      void persistToDatabase(selectedEvent, snapshot, false);
    }, 700);

    return () => {
      if (autoSaveTimerRef.current) {
        window.clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, [selectedEvent?.id, loading, eventTitle, eventDate, subject, period, coordinatorName, students]);

  const handleManualSave = () => {
    if (!selectedEvent) return;
    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    void persistToDatabase(
      selectedEvent,
      {
        eventTitle,
        eventDate,
        subject,
        period,
        coordinatorName,
        students,
        updatedAt: new Date().toISOString(),
      },
      true
    );
  };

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

  const handleResetDraft = async () => {
    if (!selectedEvent) return;
    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    localStorage.removeItem(draftStorageKey(selectedEvent.id));
    const cleared = mergeDutyLeaveSnapshot(rawQuestionsRef.current, null);
    await supabase
      .from("events")
      .update({ registration_questions: cleared } as any)
      .eq("id", selectedEvent.id);
    rawQuestionsRef.current = cleared;
    setEventTitle(
      selectedEvent.community
        ? `${selectedEvent.community} — ${selectedEvent.name}`
        : selectedEvent.name
    );
    setEventDate(formatDutyLeaveDate(selectedEvent.event_date));
    setSubject("");
    setPeriod("");
    await loadPresentAttendees(selectedEvent, true);
    setAlert({ type: "success", text: "Reset duty leave edits and reloaded present attendees." });
  };

  return (
    <div className="space-y-5">
      {/* CONFIGURATION HEADER CARD */}
      <div className="rounded-2xl border border-border bg-card p-5 md:p-6 shadow-sm space-y-5">
        <div className="flex flex-col gap-4 border-b border-border/70 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-foreground">CEP Duty Leave Generator</h2>
                {saveState === "saving" && (
                  <Badge variant="outline" className="text-[10px] bg-amber-500/15 text-amber-300 border-amber-400/35">
                    <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                    Saving to DB...
                  </Badge>
                )}
                {saveState === "saved" && (
                  <Badge variant="outline" className="text-[10px] bg-emerald-500/15 text-emerald-300 border-emerald-400/35">
                    <CheckCircle2 className="h-3 w-3 mr-1" />
                    Saved in Database
                  </Badge>
                )}
                {saveState === "unsaved" && (
                  <Badge variant="outline" className="text-[10px] bg-amber-500/15 text-amber-300 border-amber-400/35">
                    Unsaved changes
                  </Badge>
                )}
                {saveState === "error" && (
                  <Badge variant="destructive" className="text-[10px]">
                    DB Save Failed
                  </Badge>
                )}
              </div>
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
              disabled={loading || !selectedEvent}
              onClick={() => void loadPresentAttendees(selectedEvent, false)}
              className="h-9 bg-secondary/60 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>

            <Button
              type="button"
              size="sm"
              disabled={loading || !selectedEvent || saveState === "saving"}
              onClick={handleManualSave}
              className="h-9 bg-gradient-emerald text-primary-foreground text-xs font-semibold shadow-sm"
            >
              {saveState === "saving" ? (
                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5 mr-1.5" />
              )}
              Save Edits
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loading || !selectedEvent}
              onClick={() => void handleResetDraft()}
              className="h-9 bg-secondary/60 text-xs"
              title="Reset saved edits and reload attendance"
            >
              <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
              Reset
            </Button>
          </div>
        </div>

        {/* ATTENDANCE-ONLY POLICY BANNER */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-emerald-200">
            <UserCheck className="h-4 w-4 text-emerald-300 shrink-0" />
            <span>
              <strong>Attendance Verified Only:</strong> Duty leave is restricted to participants marked <strong>Present</strong> ({presentCount} of {totalRegistered} registered).
            </span>
          </div>
          {selectedEvent && (
            onOpenParticipants ? (
              <button
                type="button"
                onClick={() => onOpenParticipants(selectedEvent.id)}
                className="font-semibold text-primary hover:underline inline-flex items-center gap-1"
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                Open Participants &amp; Attendance →
              </button>
            ) : (
              <Link
                to={`/events/${selectedEvent.id}/coordinator`}
                className="font-semibold text-primary hover:underline inline-flex items-center gap-1"
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                Open Participants &amp; Attendance →
              </Link>
            )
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
                !period.trim() ? "border-amber-400/60 bg-amber-500/15" : "bg-secondary/30"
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
                ? "bg-emerald-500/15 text-emerald-200 border-emerald-400/35"
                : "bg-destructive/15 text-destructive border-destructive/35"
            }`}
          >
            <div className="flex items-center gap-2">
              {alert.type === "success" ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-300 shrink-0" />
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
              className="h-9 bg-secondary/60 text-xs font-semibold"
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
              className="h-9 bg-secondary/60 text-xs font-semibold"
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
        <div className="rounded-xl border border-amber-400/35 bg-amber-500/15 p-3.5 text-xs text-amber-200 flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
          <div>
            <strong>
              {unassignedCount} present student{unassignedCount === 1 ? " has" : "s have"} missing Department or Semester details.
            </strong>{" "}
            Select their Department, Semester, Division, and Roll No. in the table below — your changes save automatically to the database.
          </div>
        </div>
      )}

      {/* STUDENTS / GROUPS LIST */}
      {loading ? (
        <div className="rounded-2xl border border-border bg-card p-12 text-center shadow-sm space-y-2">
          <Loader2 className="h-7 w-7 text-primary animate-spin mx-auto" />
          <p className="text-xs text-muted-foreground">Loading attendance-marked participants...</p>
        </div>
      ) : includedStudents.length === 0 && removedStudents.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-10 text-center shadow-sm space-y-3">
          <Users className="h-10 w-10 text-muted-foreground/40 mx-auto" />
          <h3 className="text-sm font-bold text-foreground">No Attendance-Marked Participants Found</h3>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            {totalRegistered > 0
              ? `This event has ${totalRegistered} registered participant(s), but none are marked Present yet. Mark attendance in the Participants tab first.`
              : "No participants have been marked Present for this event yet."}
          </p>
          {selectedEvent && (
            <div className="pt-1">
              {onOpenParticipants ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => onOpenParticipants(selectedEvent.id)}
                  className="bg-gradient-emerald text-primary-foreground text-xs font-semibold"
                >
                  <ClipboardCheck className="h-3.5 w-3.5 mr-1.5" />
                  Mark Attendance ({totalRegistered} Registered)
                </Button>
              ) : (
                <Button asChild size="sm" className="bg-gradient-emerald text-primary-foreground text-xs font-semibold">
                  <Link to={`/events/${selectedEvent.id}/coordinator`}>
                    <ClipboardCheck className="h-3.5 w-3.5 mr-1.5" />
                    Mark Attendance ({totalRegistered} Registered)
                  </Link>
                </Button>
              )}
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
                className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden"
              >
                {/* GROUP HEADER */}
                <div className="px-4 py-3 bg-secondary/50 border-b border-border flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-foreground">{group.classLabel}</span>
                    <Badge variant="outline" className="bg-secondary/60 text-[11px] font-semibold">
                      {group.students.length} present · {pageCount}{" "}
                      {pageCount === 1 ? "sheet" : "sheets"}
                    </Badge>
                    <span className="hidden md:inline rounded-md border border-border bg-secondary/60 px-2 py-0.5 text-[11px] font-mono text-muted-foreground">
                      {group.pdfFilename}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handlePreview([group], `${group.classLabel} — ${group.pdfFilename}`)}
                      className="h-8 px-2.5 bg-secondary/60 text-xs font-semibold"
                    >
                      <Eye className="h-3.5 w-3.5 mr-1" />
                      Preview
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handlePrint([group])}
                      className="h-8 px-2.5 bg-secondary/60 text-xs font-semibold"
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
                      <tr className="border-b border-border bg-secondary/40 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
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
                                className="h-8 text-xs font-semibold bg-background"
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
                                className={`h-8 w-full rounded-md border px-2 text-xs font-semibold bg-background ${
                                  student.department === "Unassigned"
                                    ? "border-amber-400/50 bg-amber-500/15 text-amber-200"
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
                                className={`h-8 w-full rounded-md border px-2 text-xs font-semibold bg-background ${
                                  student.semester === "Unassigned"
                                    ? "border-amber-400/50 bg-amber-500/15 text-amber-200"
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
                                className="h-8 text-xs text-center font-semibold bg-background"
                              />
                            </td>
                            <td className="py-2 px-2.5">
                              <Input
                                value={student.rollNo}
                                onChange={(e) => updateStudentField(student.id, "rollNo", e.target.value)}
                                placeholder="Roll"
                                className="h-8 text-xs text-center font-mono bg-background"
                              />
                            </td>
                            <td className="py-2 px-3">
                              <Input
                                value={student.customDateSubjectPeriod ?? ""}
                                onChange={(e) =>
                                  updateStudentField(student.id, "customDateSubjectPeriod", e.target.value)
                                }
                                placeholder={dspPreview || "Enter Period above"}
                                className="h-8 text-xs bg-background"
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
              className="h-7 px-2.5 bg-secondary/60 text-xs"
            >
              <RotateCcw className="h-3 w-3 mr-1" />
              Restore All
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {removedStudents.map((s) => (
              <div
                key={s.id}
                className="flex items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1 text-xs"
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
        <DialogContent className="max-w-4xl w-[95vw] h-[90vh] flex flex-col p-0 overflow-hidden bg-background">
          <DialogHeader className="px-5 py-3.5 bg-card border-b border-border shrink-0 flex flex-row items-center justify-between gap-4">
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
              className="bg-secondary/60 text-xs mr-6"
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
