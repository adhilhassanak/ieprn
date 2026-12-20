import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Award,
  Calendar,
  Download,
  Eye,
  FileImage,
  FileText,
  Loader2,
  MapPin,
  Palette,
  PenTool,
  Plus,
  RefreshCw,
  RotateCcw,
  Upload,
  UserMinus,
  UserPlus,
  Users,
  X,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useCommunityLogos, getLogoFor } from "@/hooks/useCommunityLogos";
import { useFaculty, usePrincipal } from "@/hooks/useFaculty";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  CERTIFICATE_THEME_PRESETS,
  DEFAULT_CERTIFICATE_THEME,
  buildCertificateId,
  formatCertificateDate,
  formatCertificateFilename,
  generateAttendeeCertificate,
  generateBatchCertificatesPdf,
  type CertificateAttendee,
  type CertificateKind,
  type CertificatePresetKey,
  type CertificateRecipientCategory,
  type CertificateSignatureSlot,
  type CertificateThemeConfig,
} from "@/lib/certificateGenerator";

export interface CertificateEventSummary {
  id: string;
  name: string;
  community: string;
  event_date: string | null;
  venue?: string | null;
  status: string;
  coordinator_names?: string[] | null;
}

interface CertificatePanelProps {
  events: CertificateEventSummary[];
  coordinatorDefaultName?: string;
  selectedEventId?: string;
  onSelectEventId?: (eventId: string) => void;
}

const toDateInputValue = (value: string | null | undefined): string => {
  if (!value) return "";
  const trimmed = String(value).trim();
  const ymd = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (ymd) return ymd[1];
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return "";
  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, "0");
  const day = String(parsed.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const TITLE_SUGGESTIONS = [
  "CERTIFICATE OF PARTICIPATION",
  "CERTIFICATE OF APPRECIATION",
  "CERTIFICATE OF MERIT",
  "CERTIFICATE OF ACHIEVEMENT",
];

const certDraftKey = (eventId: string) => `ieprn-cert-studio-v1-${eventId}`;

const readFileAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve(reader.result)
        : reject(new Error("Could not read file"));
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });

export const CertificatePanel = ({
  events,
  coordinatorDefaultName,
  selectedEventId: controlledEventId,
  onSelectEventId,
}: CertificatePanelProps) => {
  const { user } = useAuth();
  const { logos } = useCommunityLogos();
  const { principal } = usePrincipal();
  const { faculty } = useFaculty(true);

  const [internalEventId, setInternalEventId] = useState<string>(() => events[0]?.id ?? "");
  const selectedEventId = controlledEventId ?? internalEventId;
  const setSelectedEventId = (id: string) => {
    setInternalEventId(id);
    onSelectEventId?.(id);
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

  const defaultSignatures = useMemo<CertificateSignatureSlot[]>(() => {
    const coord =
      selectedEvent?.coordinator_names?.[0] ||
      coordinatorDefaultName ||
      user?.user_metadata?.full_name ||
      "Event Coordinator";
    const fac1 = faculty[0];
    const fac2 = faculty[1];

    return [
      { name: coord.toUpperCase(), role: "EVENT COORDINATOR", imageSrc: null },
      {
        name: (fac1?.name || "FACULTY COORDINATOR").toUpperCase(),
        role: (fac1?.designation || "FACULTY COORDINATOR").toUpperCase(),
        imageSrc: null,
      },
      {
        name: (fac2?.name || `${selectedEvent?.community || "COMMUNITY"} LEAD`).toUpperCase(),
        role: (fac2?.designation || "COMMUNITY LEAD").toUpperCase(),
        imageSrc: null,
      },
      {
        name: (principal?.name || "PRINCIPAL").toUpperCase(),
        role: (principal?.designation || "PRINCIPAL").toUpperCase(),
        imageSrc: null,
      },
    ];
  }, [selectedEvent, coordinatorDefaultName, user, faculty, principal]);

  const [loading, setLoading] = useState(false);
  const [sourceMode, setSourceMode] = useState<"present" | "all">("present");
  const [categoryFilter, setCategoryFilter] = useState<"all" | CertificateRecipientCategory>("all");
  const [totalRegistered, setTotalRegistered] = useState(0);
  const [presentCount, setPresentCount] = useState(0);
  const [attendees, setAttendees] = useState<CertificateAttendee[]>([]);

  const [theme, setTheme] = useState<CertificateThemeConfig>(DEFAULT_CERTIFICATE_THEME);
  const [signatures, setSignatures] = useState<CertificateSignatureSlot[]>(defaultSignatures);
  const [crestLogoUrl, setCrestLogoUrl] = useState<string | null>(null);
  const [customCommunityLogoUrl, setCustomCommunityLogoUrl] = useState<string | null>(null);

  const [eventTitleOverride, setEventTitleOverride] = useState("");
  const [eventDateOverride, setEventDateOverride] = useState("");
  const [eventPlaceOverride, setEventPlaceOverride] = useState("");
  const [includeDateOnCert, setIncludeDateOnCert] = useState(true);
  const [showCustomize, setShowCustomize] = useState(true);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newCategory, setNewCategory] = useState<CertificateRecipientCategory>("participant");
  const [newCertificateType, setNewCertificateType] = useState<CertificateKind>("participation");
  const [newWinnerPosition, setNewWinnerPosition] = useState("1st Place");

  const [busyId, setBusyId] = useState<string | null>(null);
  const [batchProgress, setBatchProgress] = useState<string | null>(null);
  const [alert, setAlert] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewData, setPreviewData] = useState<{
    pngDataUrl: string;
    pdfBlob: Blob;
    filename: string;
    certificateId: string;
    attendeeName: string;
  } | null>(null);

  const dbCommunityLogo = useMemo(
    () => getLogoFor(logos, selectedEvent?.community),
    [logos, selectedEvent?.community]
  );

  const effectiveCommunityLogo = customCommunityLogoUrl ?? dbCommunityLogo ?? null;

  const presetForCommunity = (community?: string): CertificatePresetKey => {
    const c = (community || "").toLowerCase();
    if (c.includes("cell")) return "gold";
    if (c.includes("ed")) return "violet";
    if (c.includes("r&d") || c.includes("rnd")) return "navy";
    return "evergreen";
  };

  const loadAttendees = async (
    evt: CertificateEventSummary | null,
    mode: "present" | "all",
    ignoreDraft = false
  ) => {
    if (!evt) {
      setAttendees([]);
      setTotalRegistered(0);
      setPresentCount(0);
      return;
    }

    setLoading(true);
    setAlert(null);

    try {
      const [{ data: parts, error: pErr }, { data: att, error: aErr }] = await Promise.all([
        supabase
          .from("event_participants")
          .select("id, full_name, gmail")
          .eq("event_id", evt.id)
          .order("created_at", { ascending: true }),
        supabase
          .from("attendance")
          .select("participant_id, participant_gmail, present")
          .eq("event_id", evt.id)
          .eq("present", true),
      ]);

      if (pErr) throw pErr;
      if (aErr) throw aErr;

      const allParts = parts ?? [];
      const presentAtt = att ?? [];
      const presentIds = new Set(presentAtt.map((a) => a.participant_id).filter(Boolean));
      const presentGmails = new Set(
        presentAtt.map((a) => String(a.participant_gmail ?? "").trim().toLowerCase()).filter(Boolean)
      );

      const presentRows = allParts.filter(
        (p) =>
          presentIds.has(p.id) ||
          presentGmails.has(String(p.gmail ?? "").trim().toLowerCase())
      );

      setTotalRegistered(allParts.length);
      setPresentCount(presentRows.length);

      const targetRows = mode === "present" ? presentRows : allParts;
      const mapped: CertificateAttendee[] = targetRows.map((row, idx) => ({
        id: row.id,
        fullName: row.full_name,
        email: row.gmail,
        certificateId: buildCertificateId(row.id, idx),
        included: true,
      }));

      if (!ignoreDraft) {
        try {
          const raw = localStorage.getItem(certDraftKey(evt.id));
          if (raw) {
            const draft = JSON.parse(raw);
            if (draft.theme) setTheme({ ...DEFAULT_CERTIFICATE_THEME, ...draft.theme });
            if (Array.isArray(draft.signatures) && draft.signatures.length > 0) {
              setSignatures(draft.signatures);
            }
            if (typeof draft.crestLogoUrl === "string") setCrestLogoUrl(draft.crestLogoUrl);
            if (typeof draft.customCommunityLogoUrl === "string") {
              setCustomCommunityLogoUrl(draft.customCommunityLogoUrl);
            }
            if (typeof draft.eventTitleOverride === "string") {
              setEventTitleOverride(draft.eventTitleOverride);
            }
            if (typeof draft.eventDateOverride === "string") {
              setEventDateOverride(draft.eventDateOverride);
            }
            if (typeof draft.eventPlaceOverride === "string") {
              setEventPlaceOverride(draft.eventPlaceOverride);
            }
            if (typeof draft.includeDateOnCert === "boolean") {
              setIncludeDateOnCert(draft.includeDateOnCert);
            }
            if (Array.isArray(draft.attendees)) {
              const savedMap = new Map<string, CertificateAttendee>(
                draft.attendees.map((a: CertificateAttendee) => [a.id, a])
              );
              const merged = mapped.map((m) => savedMap.get(m.id) ?? m);
              const manuals = draft.attendees.filter((a: CertificateAttendee) =>
                a.id.startsWith("manual_")
              );
              setAttendees([...merged, ...manuals]);
              setLoading(false);
              return;
            }
          }
        } catch {
          // ignore invalid draft
        }
      }

      setAttendees(mapped);
    } catch (err: any) {
      setAlert({ type: "error", text: err?.message || "Failed to load participants." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!selectedEvent) {
      setAttendees([]);
      return;
    }

    const preset = CERTIFICATE_THEME_PRESETS[presetForCommunity(selectedEvent.community)];
    setTheme({
      ...DEFAULT_CERTIFICATE_THEME,
      primaryColor: preset.primaryColor,
      darkColor: preset.darkColor,
      accentColor: preset.accentColor,
      borderColor: preset.borderColor,
      paperBgColor: preset.paperBgColor,
      orgLabel: `${selectedEvent.community || "IEPRN"} | COLLEGE OF ENGINEERING PERUMON`.toUpperCase(),
    });
    setSignatures(defaultSignatures);
    setCrestLogoUrl(null);
    setCustomCommunityLogoUrl(null);
    setEventTitleOverride(selectedEvent.name);
    setEventDateOverride(toDateInputValue(selectedEvent.event_date) || selectedEvent.event_date || "");
    setEventPlaceOverride(selectedEvent.venue || "");
    setIncludeDateOnCert(true);

    void loadAttendees(selectedEvent, sourceMode, false);
  }, [selectedEvent?.id]);

  // Persist local studio state without touching DB
  useEffect(() => {
    if (!selectedEvent || loading) return;
    try {
      localStorage.setItem(
        certDraftKey(selectedEvent.id),
        JSON.stringify({
          theme,
          signatures,
          crestLogoUrl,
          customCommunityLogoUrl,
          eventTitleOverride,
          eventDateOverride,
          eventPlaceOverride,
          includeDateOnCert,
          attendees,
        })
      );
    } catch {
      // ignore storage quota errors (e.g., very large signature images)
    }
  }, [
    selectedEvent?.id,
    loading,
    theme,
    signatures,
    crestLogoUrl,
    customCommunityLogoUrl,
    eventTitleOverride,
    eventDateOverride,
    eventPlaceOverride,
    includeDateOnCert,
    attendees,
  ]);

  const includedAttendees = useMemo(() => attendees.filter((a) => a.included), [attendees]);
  const removedAttendees = useMemo(() => attendees.filter((a) => !a.included), [attendees]);
  const visibleIncludedAttendees = useMemo(
    () =>
      categoryFilter === "all"
        ? includedAttendees
        : includedAttendees.filter((a) => (a.category ?? "participant") === categoryFilter),
    [includedAttendees, categoryFilter]
  );

  const categoryCounts = useMemo(() => {
    const counts = { participant: 0, volunteer: 0, winner: 0 };
    includedAttendees.forEach((a) => {
      const cat = a.category ?? "participant";
      counts[cat] += 1;
    });
    return counts;
  }, [includedAttendees]);

  const updateAttendeeCategory = (id: string, nextCat: CertificateRecipientCategory) => {
    setAttendees((prev) =>
      prev.map((x) => {
        if (x.id !== id) return x;
        const defaultKind: CertificateKind = nextCat === "participant" ? "participation" : "appreciation";
        return {
          ...x,
          category: nextCat,
          certificateType: defaultKind,
          winnerPosition: nextCat === "winner" ? x.winnerPosition || "1st Place" : x.winnerPosition,
        };
      })
    );
  };

  const triggerDownload = (blobOrUrl: Blob | string, filename: string) => {
    const url = typeof blobOrUrl === "string" ? blobOrUrl : URL.createObjectURL(blobOrUrl);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (typeof blobOrUrl !== "string") {
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  };

  const renderSingle = async (attendee: CertificateAttendee) => {
    if (!selectedEvent) return null;
    return generateAttendeeCertificate({
      eventName: eventTitleOverride.trim() || selectedEvent.name,
      community: selectedEvent.community || "IEprn",
      eventDate: eventDateOverride || selectedEvent.event_date,
      eventPlace: eventPlaceOverride,
      includeDate: includeDateOnCert,
      attendee,
      theme,
      signatures,
      crestLogoUrl,
      communityLogoUrl: effectiveCommunityLogo,
    });
  };

  const handlePreviewAttendee = async (attendee: CertificateAttendee) => {
    setBusyId(attendee.id);
    setAlert(null);
    try {
      const res = await renderSingle(attendee);
      if (!res) return;
      setPreviewData({
        ...res,
        attendeeName: attendee.fullName,
      });
      setPreviewOpen(true);
    } catch (err: any) {
      setAlert({ type: "error", text: err?.message || "Could not render certificate preview." });
    } finally {
      setBusyId(null);
    }
  };

  const handleDownloadSingle = async (attendee: CertificateAttendee, format: "pdf" | "png") => {
    setBusyId(attendee.id);
    setAlert(null);
    try {
      const res = await renderSingle(attendee);
      if (!res) return;
      if (format === "pdf") {
        triggerDownload(res.pdfBlob, res.filename);
      } else {
        triggerDownload(
          res.pngDataUrl,
          formatCertificateFilename(attendee.fullName, res.certificateId, "png")
        );
      }
      setAlert({
        type: "success",
        text: `Downloaded ${format.toUpperCase()} certificate for ${attendee.fullName}.`,
      });
    } catch (err: any) {
      setAlert({ type: "error", text: err?.message || "Certificate export failed." });
    } finally {
      setBusyId(null);
    }
  };

  const handleBatchPdf = async () => {
    if (!selectedEvent || visibleIncludedAttendees.length === 0) return;
    setBatchProgress(`Preparing 1 / ${visibleIncludedAttendees.length}...`);
    setAlert(null);
    try {
      const blob = await generateBatchCertificatesPdf(
        {
          eventName: eventTitleOverride.trim() || selectedEvent.name,
          community: selectedEvent.community || "IEprn",
          eventDate: eventDateOverride || selectedEvent.event_date,
          eventPlace: eventPlaceOverride,
          includeDate: includeDateOnCert,
          theme,
          signatures,
          crestLogoUrl,
          communityLogoUrl: effectiveCommunityLogo,
        },
        visibleIncludedAttendees,
        (cur, tot, name) => setBatchProgress(`Generating ${cur} / ${tot} (${name})...`)
      );
      const safeName = (selectedEvent.name || "Event").replace(/[<>:"/\\|?*]+/g, "").replace(/\s+/g, "_");
      const groupLabel = categoryFilter === "all" ? "All" : `${categoryFilter.charAt(0).toUpperCase()}${categoryFilter.slice(1)}s`;
      triggerDownload(blob, `${safeName}_${groupLabel}_Certificates_${visibleIncludedAttendees.length}.pdf`);
      setAlert({
        type: "success",
        text: `Exported batch PDF with ${visibleIncludedAttendees.length} A4 landscape certificate${visibleIncludedAttendees.length === 1 ? "" : "s"}.`,
      });
    } catch (err: any) {
      setAlert({ type: "error", text: err?.message || "Batch export failed." });
    } finally {
      setBatchProgress(null);
    }
  };

  const handleAddManual = (e: FormEvent) => {
    e.preventDefault();
    const clean = newName.trim();
    if (!clean) return;
    const id = `manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setAttendees((prev) => [
      ...prev,
      {
        id,
        fullName: clean,
        email: newEmail.trim(),
        certificateId: buildCertificateId(id, prev.length),
        category: newCategory,
        certificateType: newCertificateType,
        winnerPosition: newCategory === "winner" ? newWinnerPosition.trim() || "1st Place" : "",
        included: true,
      },
    ]);
    setNewName("");
    setNewEmail("");
    setAlert({
      type: "success",
      text: `Added ${clean} (${newCategory} · ${newCertificateType}).`,
    });
  };

  const handleReset = () => {
    if (!selectedEvent) return;
    localStorage.removeItem(certDraftKey(selectedEvent.id));
    const preset = CERTIFICATE_THEME_PRESETS[presetForCommunity(selectedEvent.community)];
    setTheme({
      ...DEFAULT_CERTIFICATE_THEME,
      primaryColor: preset.primaryColor,
      darkColor: preset.darkColor,
      accentColor: preset.accentColor,
      borderColor: preset.borderColor,
      paperBgColor: preset.paperBgColor,
      orgLabel: `${selectedEvent.community || "IEPRN"} | COLLEGE OF ENGINEERING PERUMON`.toUpperCase(),
    });
    setSignatures(defaultSignatures);
    setCrestLogoUrl(null);
    setCustomCommunityLogoUrl(null);
    setEventTitleOverride(selectedEvent.name);
    setEventDateOverride(toDateInputValue(selectedEvent.event_date) || selectedEvent.event_date || "");
    setEventPlaceOverride(selectedEvent.venue || "");
    setIncludeDateOnCert(true);
    void loadAttendees(selectedEvent, sourceMode, true);
  };

  return (
    <div className="space-y-5">
      {/* HEADER + CONTROLS */}
      <div className="rounded-2xl border border-border bg-card p-5 md:p-6 shadow-sm space-y-5">
        <div className="flex flex-col gap-4 border-b border-border/70 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-500/15 text-amber-300">
              <Award className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground">CEP Certificate Generator</h2>
              <p className="text-xs text-muted-foreground">
                A4 Landscape certificates with QR verification, 4 signatory blocks, custom branding, and PDF / PNG export.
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
              onClick={() => void loadAttendees(selectedEvent, sourceMode, false)}
              className="h-9 bg-secondary/60 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loading || !selectedEvent}
              onClick={handleReset}
              className="h-9 bg-secondary/60 text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
              Reset
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowCustomize((s) => !s)}
              className={`h-9 text-xs font-semibold ${
                showCustomize ? "border-primary/40 bg-primary/15 text-primary" : "bg-secondary/60"
              }`}
            >
              <Palette className="h-3.5 w-3.5 mr-1.5" />
              {showCustomize ? "Hide Studio" : "Design & Signatures"}
            </Button>
          </div>
        </div>

        {/* EVENT DETAILS & DATE PLACED ON CERTIFICATE */}
        {selectedEvent && (
          <div className="rounded-xl border border-primary/30 bg-primary/10 p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-primary" />
                Event Details &amp; Date Printed on Certificate
              </span>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeDateOnCert}
                  onChange={(e) => setIncludeDateOnCert(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-border accent-primary cursor-pointer"
                />
                <span>Place Date on Certificate</span>
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <label className="text-[11px] font-semibold text-muted-foreground">
                  Event Title on Certificate
                </label>
                <Input
                  value={eventTitleOverride}
                  onChange={(e) => setEventTitleOverride(e.target.value)}
                  placeholder="Enter event name"
                  className="mt-1 h-9 text-xs bg-background font-semibold"
                />
              </div>

              <div className="sm:col-span-4">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-semibold text-muted-foreground">
                    Event Date (Calendar or Custom Text)
                  </label>
                  {includeDateOnCert && (
                    <span className="text-[10px] font-semibold text-primary truncate max-w-[140px]">
                      Prints: {formatCertificateDate(eventDateOverride || selectedEvent.event_date)}
                    </span>
                  )}
                </div>
                <div className="mt-1 flex items-center gap-1.5">
                  <Input
                    type="date"
                    aria-label="Pick event date"
                    value={toDateInputValue(eventDateOverride)}
                    onChange={(e) => setEventDateOverride(e.target.value)}
                    disabled={!includeDateOnCert}
                    className="h-9 w-[138px] shrink-0 text-xs bg-background"
                  />
                  <Input
                    type="text"
                    aria-label="Custom event date text"
                    value={eventDateOverride}
                    onChange={(e) => setEventDateOverride(e.target.value)}
                    disabled={!includeDateOnCert}
                    placeholder="e.g. 14–16 March 2026"
                    className="h-9 text-xs bg-background font-medium"
                  />
                </div>
              </div>

              <div className="sm:col-span-3">
                <label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                  <MapPin className="h-3 w-3 text-primary" />
                  Place / Venue (Optional)
                </label>
                <Input
                  value={eventPlaceOverride}
                  onChange={(e) => setEventPlaceOverride(e.target.value)}
                  placeholder="e.g. Seminar Hall, CEP"
                  className="mt-1 h-9 text-xs bg-background"
                />
              </div>
            </div>
          </div>
        )}

        {/* SOURCE MODE + CATEGORY FILTER + BATCH EXPORT BAR */}
        <div className="rounded-xl border border-border bg-secondary/25 px-4 py-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-foreground">Source:</span>
              <div className="inline-flex rounded-lg border border-border bg-background p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setSourceMode("present");
                    void loadAttendees(selectedEvent, "present", false);
                  }}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-smooth ${
                    sourceMode === "present"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Present Only ({presentCount})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSourceMode("all");
                    void loadAttendees(selectedEvent, "all", false);
                  }}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-smooth ${
                    sourceMode === "all"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  All Registered ({totalRegistered})
                </button>
              </div>
              <Badge variant="outline" className="bg-secondary/60 text-[11px] font-semibold">
                {visibleIncludedAttendees.length} Showing
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!selectedEvent}
                onClick={() => setShowAddForm((p) => !p)}
                className="h-8 bg-secondary/60 text-xs font-semibold"
              >
                {showAddForm ? <X className="h-3.5 w-3.5 mr-1" /> : <UserPlus className="h-3.5 w-3.5 mr-1" />}
                Add Recipient
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={visibleIncludedAttendees.length === 0 || Boolean(busyId)}
                onClick={() =>
                  visibleIncludedAttendees[0] && void handlePreviewAttendee(visibleIncludedAttendees[0])
                }
                className="h-8 bg-secondary/60 text-xs font-semibold"
              >
                <Eye className="h-3.5 w-3.5 mr-1.5" />
                Preview Sample
              </Button>

              <Button
                type="button"
                size="sm"
                disabled={visibleIncludedAttendees.length === 0 || Boolean(batchProgress)}
                onClick={handleBatchPdf}
                className="h-8 bg-gradient-emerald text-primary-foreground shadow-sm text-xs font-semibold"
              >
                {batchProgress ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                    {batchProgress}
                  </>
                ) : (
                  <>
                    <Download className="h-3.5 w-3.5 mr-1.5" />
                    Download{" "}
                    {categoryFilter === "all"
                      ? "Batch PDF"
                      : `${categoryFilter.charAt(0).toUpperCase()}${categoryFilter.slice(1)}s PDF`}{" "}
                    ({visibleIncludedAttendees.length})
                  </>
                )}
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-foreground mr-1">Group:</span>
              {(
                [
                  { id: "all", label: `All (${includedAttendees.length})` },
                  { id: "participant", label: `Participants (${categoryCounts.participant})` },
                  { id: "volunteer", label: `Volunteers (${categoryCounts.volunteer})` },
                  { id: "winner", label: `Winners (${categoryCounts.winner})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategoryFilter(tab.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold border transition-smooth ${
                    categoryFilter === tab.id
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-card text-muted-foreground border-border hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {visibleIncludedAttendees.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-muted-foreground">Set shown to:</span>
                <button
                  type="button"
                  onClick={() => {
                    const visibleIds = new Set(visibleIncludedAttendees.map((v) => v.id));
                    setAttendees((prev) =>
                      prev.map((x) =>
                        visibleIds.has(x.id) ? { ...x, certificateType: "participation" } : x
                      )
                    );
                  }}
                  className="rounded-md border border-border bg-card px-2 py-0.5 text-[11px] font-semibold text-foreground hover:border-primary/40 hover:text-primary"
                >
                  Participation
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const visibleIds = new Set(visibleIncludedAttendees.map((v) => v.id));
                    setAttendees((prev) =>
                      prev.map((x) =>
                        visibleIds.has(x.id) ? { ...x, certificateType: "appreciation" } : x
                      )
                    );
                  }}
                  className="rounded-md border border-border bg-card px-2 py-0.5 text-[11px] font-semibold text-amber-300 hover:border-amber-400"
                >
                  Appreciation
                </button>
              </div>
            )}
          </div>
        </div>

        {/* STUDIO DESIGN & SIGNATURES */}
        {showCustomize && (
          <div className="grid gap-5 lg:grid-cols-2 pt-2">
            {/* Left: Theme & Copy */}
            <div className="rounded-2xl border border-border bg-secondary/20 p-4 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                  <Palette className="h-3.5 w-3.5 text-primary" />
                  Template Theme &amp; Wording
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(Object.keys(CERTIFICATE_THEME_PRESETS) as CertificatePresetKey[]).map((key) => {
                  const p = CERTIFICATE_THEME_PRESETS[key];
                  const active = theme.primaryColor.toLowerCase() === p.primaryColor.toLowerCase();
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        setTheme((prev) => ({
                          ...prev,
                          primaryColor: p.primaryColor,
                          darkColor: p.darkColor,
                          accentColor: p.accentColor,
                          borderColor: p.borderColor,
                          paperBgColor: p.paperBgColor,
                        }))
                      }
                      className={`rounded-xl border p-2 text-left transition-smooth ${
                        active
                          ? "border-primary bg-card shadow-sm ring-1 ring-primary/30"
                          : "border-border bg-card/60 hover:border-primary/40"
                      }`}
                    >
                      <div className="flex gap-1 mb-1.5">
                        <span className="h-3.5 w-3.5 rounded-full border border-black/10" style={{ background: p.primaryColor }} />
                        <span className="h-3.5 w-3.5 rounded-full border border-black/10" style={{ background: p.accentColor }} />
                      </div>
                      <div className="text-[11px] font-semibold text-foreground truncate">{p.label}</div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="text-[11px] font-semibold text-muted-foreground">Primary</label>
                  <div className="mt-1 flex items-center gap-1.5">
                    <input
                      type="color"
                      value={theme.primaryColor}
                      onChange={(e) => setTheme({ ...theme, primaryColor: e.target.value })}
                      className="h-8 w-10 rounded border border-border bg-background p-0.5 cursor-pointer"
                    />
                    <Input
                      value={theme.primaryColor}
                      onChange={(e) => setTheme({ ...theme, primaryColor: e.target.value })}
                      className="h-8 text-xs font-mono bg-background"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-muted-foreground">Dark Panel</label>
                  <div className="mt-1 flex items-center gap-1.5">
                    <input
                      type="color"
                      value={theme.darkColor}
                      onChange={(e) => setTheme({ ...theme, darkColor: e.target.value })}
                      className="h-8 w-10 rounded border border-border bg-background p-0.5 cursor-pointer"
                    />
                    <Input
                      value={theme.darkColor}
                      onChange={(e) => setTheme({ ...theme, darkColor: e.target.value })}
                      className="h-8 text-xs font-mono bg-background"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-muted-foreground">Accent</label>
                  <div className="mt-1 flex items-center gap-1.5">
                    <input
                      type="color"
                      value={theme.accentColor}
                      onChange={(e) => setTheme({ ...theme, accentColor: e.target.value })}
                      className="h-8 w-10 rounded border border-border bg-background p-0.5 cursor-pointer"
                    />
                    <Input
                      value={theme.accentColor}
                      onChange={(e) => setTheme({ ...theme, accentColor: e.target.value })}
                      className="h-8 text-xs font-mono bg-background"
                    />
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-[11px] font-semibold text-muted-foreground">Certificate Title</label>
                  <Input
                    value={theme.titleText}
                    onChange={(e) => setTheme({ ...theme, titleText: e.target.value })}
                    className="mt-1 h-8 text-xs bg-background font-semibold"
                  />
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {TITLE_SUGGESTIONS.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTheme({ ...theme, titleText: t })}
                        className="rounded border border-border bg-card px-1.5 py-0.5 text-[10px] text-muted-foreground hover:text-primary"
                      >
                        {t.replace("CERTIFICATE OF ", "")}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-muted-foreground">Organization Header</label>
                  <Input
                    value={theme.orgLabel}
                    onChange={(e) => setTheme({ ...theme, orgLabel: e.target.value })}
                    className="mt-1 h-8 text-xs bg-background"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-muted-foreground">Appreciation Line</label>
                <Textarea
                  rows={2}
                  value={theme.appreciationText}
                  onChange={(e) => setTheme({ ...theme, appreciationText: e.target.value })}
                  className="mt-1 text-xs bg-background"
                />
              </div>
            </div>

            {/* Right: Logos & 4 Signatures */}
            <div className="rounded-2xl border border-border bg-secondary/20 p-4 space-y-4">
              <span className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                <PenTool className="h-3.5 w-3.5 text-primary" />
                Logos &amp; Signatories (4 Slots)
              </span>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 cursor-pointer hover:border-primary/40">
                  <span className="text-xs font-medium text-foreground truncate">
                    {crestLogoUrl ? "College Crest ✓" : "Upload College Crest"}
                  </span>
                  <Upload className="h-3.5 w-3.5 text-primary shrink-0" />
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) setCrestLogoUrl(await readFileAsDataUrl(f));
                    }}
                  />
                </label>

                <label className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 cursor-pointer hover:border-primary/40">
                  <span className="text-xs font-medium text-foreground truncate">
                    {effectiveCommunityLogo ? "Community Logo ✓" : "Upload Community Logo"}
                  </span>
                  <Upload className="h-3.5 w-3.5 text-primary shrink-0" />
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) setCustomCommunityLogoUrl(await readFileAsDataUrl(f));
                    }}
                  />
                </label>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                {signatures.map((sig, idx) => (
                  <div key={idx} className="rounded-xl border border-border bg-card p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Signatory {idx + 1}
                      </span>
                      <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary cursor-pointer hover:underline">
                        <Upload className="h-3 w-3" />
                        {sig.imageSrc ? "Replace Sig" : "Upload Sig"}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            const url = await readFileAsDataUrl(f);
                            setSignatures((prev) =>
                              prev.map((x, j) => (j === idx ? { ...x, imageSrc: url } : x))
                            );
                          }}
                        />
                      </label>
                    </div>
                    <Input
                      value={sig.name}
                      placeholder="Signatory Name"
                      onChange={(e) =>
                        setSignatures((prev) =>
                          prev.map((x, j) => (j === idx ? { ...x, name: e.target.value } : x))
                        )
                      }
                      className="h-8 text-xs font-semibold"
                    />
                    <Input
                      value={sig.role}
                      placeholder="Role / Title"
                      onChange={(e) =>
                        setSignatures((prev) =>
                          prev.map((x, j) => (j === idx ? { ...x, role: e.target.value } : x))
                        )
                      }
                      className="h-7 text-[11px]"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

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
      </div>

      {/* MANUAL RECIPIENT FORM */}
      {showAddForm && (
        <div className="rounded-2xl border border-primary/35 bg-primary/10 p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-foreground flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-primary" />
              Add Speaker, Winner, Volunteer, or Custom Recipient
            </span>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-md p-1 text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <form onSubmit={handleAddManual} className="grid gap-3 sm:grid-cols-12 items-end">
            <div className="sm:col-span-3 space-y-1">
              <label className="text-[11px] font-semibold text-foreground">Recipient Name *</label>
              <Input
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Full name on certificate"
                className="h-9 text-xs bg-background"
              />
            </div>
            <div className="sm:col-span-2 space-y-1">
              <label className="text-[11px] font-semibold text-foreground">Email (optional)</label>
              <Input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="name@gmail.com"
                className="h-9 text-xs bg-background"
              />
            </div>
            <div className="sm:col-span-2 space-y-1">
              <label className="text-[11px] font-semibold text-foreground">Category</label>
              <select
                value={newCategory}
                onChange={(e) => {
                  const cat = e.target.value as CertificateRecipientCategory;
                  setNewCategory(cat);
                  setNewCertificateType(cat === "participant" ? "participation" : "appreciation");
                }}
                className="h-9 w-full rounded-md border border-border bg-background px-2.5 text-xs font-semibold text-foreground"
              >
                <option value="participant">Participant</option>
                <option value="volunteer">Volunteer</option>
                <option value="winner">Winner</option>
              </select>
            </div>
            <div className="sm:col-span-2 space-y-1">
              <label className="text-[11px] font-semibold text-foreground">Certificate Type</label>
              <select
                value={newCertificateType}
                onChange={(e) => setNewCertificateType(e.target.value as CertificateKind)}
                className="h-9 w-full rounded-md border border-border bg-background px-2.5 text-xs font-semibold text-foreground"
              >
                <option value="participation">Participation</option>
                <option value="appreciation">Appreciation</option>
              </select>
            </div>
            {newCategory === "winner" && (
              <div className="sm:col-span-2 space-y-1">
                <label className="text-[11px] font-semibold text-foreground">Winner Position</label>
                <Input
                  value={newWinnerPosition}
                  onChange={(e) => setNewWinnerPosition(e.target.value)}
                  placeholder="1st Place / Winner"
                  list="winner-position-presets"
                  className="h-9 text-xs bg-background font-semibold"
                />
              </div>
            )}
            <div className={newCategory === "winner" ? "sm:col-span-1" : "sm:col-span-3"}>
              <Button type="submit" size="sm" className="w-full h-9 bg-gradient-emerald text-primary-foreground text-xs font-semibold">
                <Plus className="h-3.5 w-3.5 mr-1" />
                Add
              </Button>
            </div>
          </form>
          <datalist id="winner-position-presets">
            <option value="1st Place" />
            <option value="2nd Place" />
            <option value="3rd Place" />
            <option value="Best Innovation" />
            <option value="Best Performer" />
          </datalist>
        </div>
      )}

      {/* RECIPIENTS TABLE */}
      {loading ? (
        <div className="rounded-2xl border border-border bg-card p-12 text-center shadow-sm space-y-2">
          <Loader2 className="h-7 w-7 text-primary animate-spin mx-auto" />
          <p className="text-xs text-muted-foreground">Loading event participants...</p>
        </div>
      ) : includedAttendees.length === 0 && removedAttendees.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-10 text-center shadow-sm space-y-3">
          <Users className="h-10 w-10 text-muted-foreground/40 mx-auto" />
          <h3 className="text-sm font-bold text-foreground">
            {sourceMode === "present"
              ? "No Marked-Present Participants Found"
              : "No Registered Participants Found"}
          </h3>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            {sourceMode === "present" && totalRegistered > 0
              ? `This event has ${totalRegistered} registered participant(s), but attendance isn't marked Present yet. Load All Registered or add recipients manually.`
              : "Select an event with participants or add recipients manually."}
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            {sourceMode === "present" && totalRegistered > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSourceMode("all");
                  void loadAttendees(selectedEvent, "all", false);
                }}
                className="bg-secondary/60 text-xs font-semibold"
              >
                Load All Registered ({totalRegistered})
              </Button>
            )}
            {selectedEvent && (
              <Button
                type="button"
                size="sm"
                onClick={() => setShowAddForm(true)}
                className="bg-gradient-emerald text-primary-foreground text-xs font-semibold"
              >
                <UserPlus className="h-3.5 w-3.5 mr-1.5" />
                Add Recipient
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
          <div className="px-4 py-3 bg-secondary/50 border-b border-border flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-bold text-foreground">
              Recipients ({visibleIncludedAttendees.length}
              {categoryFilter !== "all" ? ` ${categoryFilter}s` : ""})
            </span>
            <span className="text-xs text-muted-foreground">
              Assign Participant / Volunteer / Winner, choose Participation or Appreciation, and mark Winner Position.
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-border bg-secondary/40 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  <th className="py-2.5 px-3 w-10 text-center">Sl.</th>
                  <th className="py-2.5 px-3 min-w-[175px]">Recipient Name</th>
                  <th className="py-2.5 px-3 min-w-[125px]">Role</th>
                  <th className="py-2.5 px-3 min-w-[135px]">Certificate Type</th>
                  <th className="py-2.5 px-3 min-w-[135px]">Winner Position</th>
                  <th className="py-2.5 px-3 min-w-[155px]">Certificate ID</th>
                  <th className="py-2.5 px-3 text-right">Export / Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {visibleIncludedAttendees.map((a, idx) => {
                  const isBusy = busyId === a.id;
                  const role = a.category ?? "participant";
                  const certKind =
                    a.certificateType ?? (role === "participant" ? "participation" : "appreciation");
                  return (
                    <tr key={a.id} className="hover:bg-secondary/20 transition-smooth">
                      <td className="py-2 px-3 text-center font-semibold text-muted-foreground">
                        {idx + 1}
                      </td>
                      <td className="py-2 px-3">
                        <Input
                          value={a.fullName}
                          onChange={(e) =>
                            setAttendees((prev) =>
                              prev.map((x) => (x.id === a.id ? { ...x, fullName: e.target.value } : x))
                            )
                          }
                          className="h-8 text-xs font-semibold bg-background"
                        />
                        <div className="mt-0.5 text-[10px] text-muted-foreground truncate max-w-[185px]">
                          {a.email || "Manual entry"}
                        </div>
                      </td>
                      <td className="py-2 px-3">
                        <select
                          aria-label={`Role for ${a.fullName}`}
                          value={role}
                          onChange={(e) =>
                            updateAttendeeCategory(a.id, e.target.value as CertificateRecipientCategory)
                          }
                          className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs font-semibold text-foreground"
                        >
                          <option value="participant">Participant</option>
                          <option value="volunteer">Volunteer</option>
                          <option value="winner">Winner</option>
                        </select>
                      </td>
                      <td className="py-2 px-3">
                        <select
                          aria-label={`Certificate type for ${a.fullName}`}
                          value={certKind}
                          onChange={(e) =>
                            setAttendees((prev) =>
                              prev.map((x) =>
                                x.id === a.id
                                  ? { ...x, certificateType: e.target.value as CertificateKind }
                                  : x
                              )
                            )
                          }
                          className={`h-8 w-full rounded-md border px-2 text-xs font-semibold ${
                            certKind === "appreciation"
                              ? "border-amber-400/40 bg-amber-500/15 text-amber-200"
                              : "border-primary/40 bg-primary/15 text-blue-200"
                          }`}
                        >
                          <option value="participation">Participation</option>
                          <option value="appreciation">Appreciation</option>
                        </select>
                      </td>
                      <td className="py-2 px-3">
                        {role === "winner" ? (
                          <Input
                            value={a.winnerPosition || ""}
                            placeholder="1st Place"
                            list="winner-position-presets"
                            onChange={(e) =>
                              setAttendees((prev) =>
                                prev.map((x) =>
                                  x.id === a.id ? { ...x, winnerPosition: e.target.value } : x
                                )
                              )
                            }
                            className="h-8 text-xs font-semibold bg-amber-500/15 border-amber-400/40 text-amber-200"
                          />
                        ) : (
                          <span className="text-[11px] text-muted-foreground italic">—</span>
                        )}
                      </td>
                      <td className="py-2 px-3">
                        <Input
                          value={a.certificateId || ""}
                          onChange={(e) =>
                            setAttendees((prev) =>
                              prev.map((x) => (x.id === a.id ? { ...x, certificateId: e.target.value } : x))
                            )
                          }
                          className="h-8 text-xs font-mono bg-background"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() => void handlePreviewAttendee(a)}
                            className="h-8 px-2.5 bg-secondary/60 text-xs"
                          >
                            {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Eye className="h-3.5 w-3.5 mr-1" />}
                            Preview
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() => void handleDownloadSingle(a, "png")}
                            className="h-8 px-2.5 bg-secondary/60 text-xs"
                          >
                            <FileImage className="h-3.5 w-3.5 mr-1" />
                            PNG
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => void handleDownloadSingle(a, "pdf")}
                            className="h-8 px-2.5 bg-primary/10 text-primary hover:bg-primary/20 text-xs font-semibold border-0 shadow-none"
                          >
                            <FileText className="h-3.5 w-3.5 mr-1" />
                            PDF
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              setAttendees((prev) =>
                                prev.map((x) => (x.id === a.id ? { ...x, included: false } : x))
                              )
                            }
                            className="h-8 px-2 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                            title="Exclude recipient"
                          >
                            <UserMinus className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {visibleIncludedAttendees.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 px-4 text-center text-xs text-muted-foreground">
                      No recipients marked as <span className="font-semibold capitalize">{categoryFilter}</span> yet. Change a recipient&apos;s Role dropdown in the <button type="button" onClick={() => setCategoryFilter("all")} className="underline font-semibold text-primary">All</button> list or click <span className="font-semibold">+ Add Recipient</span>.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* EXCLUDED TRAY */}
      {removedAttendees.length > 0 && (
        <div className="rounded-2xl border border-border bg-secondary/40 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-foreground">
              Excluded Recipients ({removedAttendees.length})
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setAttendees((prev) => prev.map((x) => ({ ...x, included: true })))}
              className="h-7 px-2.5 bg-secondary/60 text-xs"
            >
              <RotateCcw className="h-3 w-3 mr-1" />
              Restore All
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {removedAttendees.map((a) => (
              <div
                key={a.id}
                className="flex items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1 text-xs"
              >
                <span className="font-medium text-foreground">{a.fullName}</span>
                <button
                  type="button"
                  onClick={() =>
                    setAttendees((prev) =>
                      prev.map((x) => (x.id === a.id ? { ...x, included: true } : x))
                    )
                  }
                  className="font-semibold text-primary hover:underline"
                >
                  Restore
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CERTIFICATE PREVIEW MODAL */}
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-5xl w-[95vw] p-0 overflow-hidden bg-background">
          <DialogHeader className="px-5 py-3.5 bg-card border-b border-border flex flex-row items-center justify-between gap-4">
            <div>
              <DialogTitle className="text-sm font-bold text-foreground">
                Certificate Preview — {previewData?.attendeeName}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                ID: {previewData?.certificateId} · A4 Landscape (297 × 210 mm)
              </DialogDescription>
            </div>
            {previewData && (
              <div className="flex items-center gap-2 mr-6">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    triggerDownload(
                      previewData.pngDataUrl,
                      formatCertificateFilename(previewData.attendeeName, previewData.certificateId, "png")
                    )
                  }
                  className="bg-secondary/60 text-xs"
                >
                  <FileImage className="h-3.5 w-3.5 mr-1.5" />
                  Download PNG
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => triggerDownload(previewData.pdfBlob, previewData.filename)}
                  className="bg-gradient-emerald text-primary-foreground text-xs"
                >
                  <Download className="h-3.5 w-3.5 mr-1.5" />
                  Download PDF
                </Button>
              </div>
            )}
          </DialogHeader>
          {previewData && (
            <div className="p-4 sm:p-6 flex items-center justify-center max-h-[78vh] overflow-auto">
              <img
                src={previewData.pngDataUrl}
                alt={`Certificate preview for ${previewData.attendeeName}`}
                className="w-full max-w-4xl rounded-xl shadow-2xl border border-border bg-white"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

