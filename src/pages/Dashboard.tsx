import { useEffect, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { Layout } from "@/components/Layout";
import { type ShellNavGroup } from "@/components/AppShell";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { COMMUNITY_LIST } from "@/lib/communities";
import { promoteSemesterValue, runAutomaticSemesterPromotion } from "@/lib/semesterPromotion";
import { CommunityLogo } from "@/components/CommunityLogo";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  XCircle,
  Calendar,
  Plus,
  Users,
  FileUp,
  IndianRupee,
  ExternalLink,
  Trophy,
  CalendarCheck,
  ClipboardList,
  FileText,
  Sparkles,
  MapPin,
  AlertTriangle,
  UserCheck,
  LayoutGrid,
  Award,
  Home,
  ShieldCheck,
  Image as ImageIcon,
} from "lucide-react";
import { StudentTabs } from "@/components/dashboard/StudentTabs";
import { ActivityCalendarView } from "@/components/dashboard/ActivityCalendarView";
import { FinancePanel } from "@/components/admin/FinancePanel";
import { DutyLeavePanel } from "@/components/dashboard/DutyLeavePanel";
import { CertificatePanel } from "@/components/dashboard/CertificatePanel";
import { ParticipantsPanel } from "@/components/dashboard/ParticipantsPanel";

const DOC_HEAD_FORM_URL =
  "https://forms.zohopublic.in/adhilhassanakgm1/form/EventRegistrationForm/formperma/ekOxe5Agecbf8k9eF4-9xbYUWvUlbjxnOPMQAkZry8g";

type CepButton = {
  show: boolean;
  to: string;
  label: string;
  subtitle: string;
  external?: boolean;
  tag?: string;
  icon?: any;
  badgeClass: string;
  accentBorder: string;
};

const Dashboard = () => {
  const {
    user,
    roles,
    isExecutive,
    isAdmin,
    isCoAdmin,
    approved,
    loading: authLoading,
    isDocumentationHead: roleDocHead,
    isFinanceHead: roleFinHead,
  } = useAuth();

  const [searchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const [profile, setProfile] = useState<any>(null);
  const [registrations, setRegistrations] = useState<any[]>([]);
  const [myEvents, setMyEvents] = useState<any[]>([]);
  const [coordinatedEvents, setCoordinatedEvents] = useState<any[]>([]);
  const [allAdminEvents, setAllAdminEvents] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<string>(() => requestedTab || "workspace");
  const [selectedToolEventId, setSelectedToolEventId] = useState<string>("");
  const [docDriveUrl, setDocDriveUrl] = useState<string>("");
  const [savingDocUrl, setSavingDocUrl] = useState(false);

  useEffect(() => {
    if (requestedTab) {
      setActiveTab(requestedTab);
    }
  }, [requestedTab]);

  useEffect(() => {
    if (!user) return;

    runAutomaticSemesterPromotion(user.id, isAdmin || isCoAdmin);

    (async () => {
      const [{ data: p }, { data: r }, { data: e }, { data: ec }, adminEvs] = await Promise.all([
        supabase.from("profiles").select("*").eq("user_id", user.id).maybeSingle(),
        supabase
          .from("registrations")
          .select("*")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("events")
          .select("*")
          .eq("created_by", user.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("event_coordinators")
          .select("event_id, events(*)")
          .eq("user_id", user.id),
        isAdmin || isCoAdmin
          ? supabase
              .from("events")
              .select("id, slug, name, community, event_date, event_time, venue, status, registration_open, description, coordinator_names")
              .order("created_at", { ascending: false })
          : Promise.resolve({ data: [] as any[] }),
      ]);

      setProfile(p);
      setRegistrations(r ?? []);
      setMyEvents(e ?? []);
      setCoordinatedEvents((ec ?? []).map((x: any) => x.events).filter(Boolean));
      setAllAdminEvents((adminEvs as any)?.data ?? []);
    })();
  }, [user, isAdmin, isCoAdmin]);

  const approvedPositions = registrations
    .filter((r) => r.status === "approved")
    .map((r) => String(r.current_position ?? "").trim().toLowerCase());
  const isDocumentationHead = roleDocHead || approvedPositions.includes("documentation head");
  const isFinanceHead = roleFinHead || approvedPositions.includes("finance head");

  const execRevoked =
    roles.includes("executive_member") && !approved && !isCoAdmin && !isAdmin;
  const showExecutiveWorkspace = isExecutive && !execRevoked;

  useEffect(() => {
    if (authLoading) return;
    if (!showExecutiveWorkspace && activeTab === "workspace") {
      setActiveTab("participation");
    } else if (showExecutiveWorkspace && (!requestedTab || requestedTab === "workspace") && activeTab === "participation") {
      setActiveTab("workspace");
    }
  }, [authLoading, showExecutiveWorkspace, requestedTab]);

  const approvedCommunities = registrations
    .filter((r) => r.status === "approved")
    .map((r) => String(r.community ?? "").toLowerCase().replace(/[^a-z0-9]/g, ""));

  const execomCommunities = COMMUNITY_LIST.filter((c) => {
    if (isAdmin) return true;
    const keys = [c.key, c.short].map((v) => v.toLowerCase().replace(/[^a-z0-9]/g, ""));
    return keys.some((k) => approvedCommunities.includes(k));
  });

  const norm = (s: unknown) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const memberOf = (keys: string[]) => {
    if (isAdmin) return true;
    const values = registrations
      .filter((r) => r.status === "approved")
      .map((r) => norm(r.community));
    return keys.some((k) => values.includes(k));
  };

  const isEcellMember = memberOf(["ecell"]);
  const isIicMember = memberOf(["iic"]);
  const isEdMember = memberOf(["edclub", "ed", "edcep"]);
  const isRndMember = memberOf(["rnd", "rndclub", "randd", "rd"]);

  const cepButtons: CepButton[] = [
    {
      show: isEcellMember,
      to: "https://www.ecell.in/nec/basic",
      external: true,
      label: "NEC Portal Login",
      subtitle: "National Entrepreneurship Challenge",
      tag: "Exclusive",
      icon: Trophy,
      badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
      accentBorder: "hover:border-amber-400",
    },
    {
      show: isEcellMember,
      to: "/cep/ecell",
      label: "E-Cell CEP Task",
      subtitle: "View assigned E-Cell activities",
      tag: "CEP Task",
      badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
      accentBorder: "hover:border-amber-400",
    },
    {
      show: isIicMember,
      to: "/cep/iic",
      label: "IIC CEP Task",
      subtitle: "View assigned IIC activities",
      tag: "CEP Task",
      badgeClass: "bg-sky-100 text-sky-800 border-sky-200",
      accentBorder: "hover:border-sky-400",
    },
    {
      show: isEdMember,
      to: "/cep/edclub",
      label: "ED CEP Task",
      subtitle: "View assigned ED Club activities",
      tag: "CEP Task",
      badgeClass: "bg-violet-100 text-violet-800 border-violet-200",
      accentBorder: "hover:border-violet-400",
    },
    {
      show: isRndMember,
      to: "/cep/rndclub",
      label: "R&D CEP Task",
      subtitle: "View assigned R&D activities",
      tag: "CEP Task",
      badgeClass: "bg-purple-100 text-purple-800 border-purple-200",
      accentBorder: "hover:border-purple-400",
    },
  ];

  const accentBadge: Record<string, { badge: string; border: string }> = {
    emerald: { badge: "bg-blue-100 text-blue-800 border-blue-200", border: "hover:border-blue-400" },
    gold: { badge: "bg-amber-100 text-amber-800 border-amber-200", border: "hover:border-amber-400" },
    violet: { badge: "bg-indigo-100 text-indigo-800 border-indigo-200", border: "hover:border-indigo-400" },
    purple: { badge: "bg-pink-100 text-pink-800 border-pink-200", border: "hover:border-pink-400" },
  };

  const handled = ["ecell", "iic", "edclub", "rndclub"];
  for (const c of COMMUNITY_LIST) {
    if (handled.includes(c.key)) continue;
    const style = accentBadge[c.accent] ?? accentBadge.emerald;
    cepButtons.push({
      show: memberOf([norm(c.key), norm(c.short)]),
      to: c.site_url ?? `/cep/${c.key}`,
      label: `${c.short} CEP Task`,
      subtitle: c.site_url ? `Open ${c.short} portal` : `View ${c.short} activities`,
      external: Boolean(c.site_url),
      tag: "CEP Task",
      icon: Calendar,
      badgeClass: style.badge,
      accentBorder: style.border,
    });
  }
  const visibleCep = cepButtons.filter((b) => b.show);

  const statusBadge = (status: string) => {
    if (status === "approved") {
      return (
        <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-50">
          <CheckCircle2 className="h-3 w-3 mr-1" />
          Approved
        </Badge>
      );
    }

    if (status === "rejected") {
      return (
        <Badge variant="destructive">
          <XCircle className="h-3 w-3 mr-1" />
          Rejected
        </Badge>
      );
    }

    return (
      <Badge className="bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-50">
        <Clock className="h-3 w-3 mr-1" />
        Pending
      </Badge>
    );
  };

  const registeredCommunities = registrations.map((r) =>
    String(r.community).toLowerCase().replace(/[^a-z]/g, "")
  );

  const availableCommunities = COMMUNITY_LIST.filter(
    (c) =>
      !registeredCommunities.includes(
        c.short.toLowerCase().replace(/[^a-z]/g, "")
      )
  );

  const totalParticipants = myEvents.reduce(
    (s, e) => s + (e.actual_participants || 0),
    0
  );
  const docsCount = myEvents.filter((e) => e.pdf_url).length;
  const coordinatorsCount = coordinatedEvents.length;

  const displayName = profile?.full_name || user?.email || "Member";
  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((s: string) => s.charAt(0).toUpperCase())
    .join("");

  const mergedEvents = [...myEvents, ...coordinatedEvents];
  const seenEventIds = new Set<string>();
  const uniqueEvents = mergedEvents.filter((e) => {
    if (!e || seenEventIds.has(e.id)) return false;
    seenEventIds.add(e.id);
    return true;
  });

  const dashboardSidebarGroups: ShellNavGroup[] = [
    {
      label: "Dashboard",
      items: [
        {
          id: "group-workspace",
          label: "Workspace",
          icon: <LayoutGrid className="h-4 w-4" />,
          badge: !execRevoked && registrations.length > 0 ? registrations.length : undefined,
          active: activeTab === "workspace" || activeTab === "participation" || activeTab === "applications",
          children: [
            ...(showExecutiveWorkspace
              ? [
                  {
                    id: "workspace",
                    label: "ExeCom Workspace",
                    active: activeTab === "workspace",
                    onClick: () => setActiveTab("workspace"),
                  },
                ]
              : []),
            {
              id: "participation",
              label: "My Participation",
              active: activeTab === "participation",
              onClick: () => setActiveTab("participation"),
            },
            ...(!execRevoked
              ? [
                  {
                    id: "applications",
                    label: `Applications (${registrations.length})`,
                    active: activeTab === "applications",
                    onClick: () => setActiveTab("applications"),
                  },
                ]
              : []),
          ],
        },
        ...(showExecutiveWorkspace
          ? [
              {
                id: "group-event-tools",
                label: "Event Tools",
                icon: <FileText className="h-4 w-4" />,
                active:
                  activeTab === "duty-leave" ||
                  activeTab === "participants" ||
                  activeTab === "certificates" ||
                  activeTab === "documentation" ||
                  activeTab === "team",
                children: [
                  {
                    id: "duty-leave",
                    label: "Duty Leave",
                    active: activeTab === "duty-leave",
                    onClick: () => setActiveTab("duty-leave"),
                  },
                  {
                    id: "participants",
                    label: "Participants",
                    active: activeTab === "participants",
                    onClick: () => setActiveTab("participants"),
                  },
                  {
                    id: "certificates",
                    label: "Certificates",
                    active: activeTab === "certificates",
                    onClick: () => setActiveTab("certificates"),
                  },
                  {
                    id: "documentation",
                    label: "Documentation",
                    active: activeTab === "documentation",
                    onClick: () => setActiveTab("documentation"),
                  },
                  {
                    id: "team",
                    label: "ExeCom Directory",
                    active: activeTab === "team",
                    onClick: () => setActiveTab("team"),
                  },
                ],
              },
            ]
          : []),
        {
          id: "group-portal",
          label: "Portal",
          icon: <Home className="h-4 w-4" />,
          children: [
            { id: "home", label: "Home", to: "/" },
            { id: "events", label: "Events", to: "/past-events" },
            { id: "gallery", label: "Gallery", to: "/gallery" },
            ...(isAdmin || isCoAdmin
              ? [{ id: "admin", label: isAdmin ? "Admin Panel" : "Co-admin", to: "/admin" }]
              : []),
          ],
        },
      ],
    },
  ];

  return (
    <Layout
      sidebarGroups={dashboardSidebarGroups}
      sidebarActiveId={activeTab}
      sectionLabel="Dashboard"
    >
      <div className="w-full min-w-0 px-4 sm:px-6 lg:px-8 py-5 md:py-6 space-y-5">
        {/* WORKSPACE HEADER */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-border bg-card p-6 md:p-7 shadow-sm"
        >
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start sm:items-center gap-4 min-w-0">
              <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-emerald text-lg font-bold text-primary-foreground shadow-sm">
                {initials || "U"}
              </div>
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
                  <Sparkles className="h-3.5 w-3.5" />
                  IE-Prn Workspace
                </div>
                <h1 className="mt-0.5 truncate text-2xl font-bold text-foreground md:text-3xl">
                  Welcome, <span className="text-gradient-emerald">{displayName}</span>
                </h1>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  {user?.email && <span className="truncate">{user.email}</span>}
                  {profile?.semester && (
                    <>
                      <span>·</span>
                      <span>Sem {promoteSemesterValue(profile.semester)}</span>
                    </>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    {roles.map((role) => (
                      <span
                        key={role}
                        className="rounded-full border border-primary/20 bg-primary/8 px-2.5 py-0.5 text-[11px] font-medium capitalize text-primary"
                      >
                        {role.replace("_", " ")}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Button asChild variant="outline" size="sm" className="bg-secondary/60 border-border text-foreground">
                <Link to="/profile">Edit Profile</Link>
              </Button>
              {showExecutiveWorkspace && (
                <Button asChild size="sm" className="bg-gradient-emerald text-primary-foreground shadow-sm">
                  <Link to="/events/new">
                    <Plus className="h-4 w-4 mr-1" />
                    Create Event
                  </Link>
                </Button>
              )}
            </div>
          </div>

          {/* EXECUTIVE KPI METRICS INSIDE HEADER */}
          {showExecutiveWorkspace && (
            <div className="mt-6 pt-6 border-t border-border/70 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard
                title="Events Conducted"
                value={myEvents.length}
                subtitle="Created by you"
                icon={<CalendarCheck className="h-4 w-4" />}
              />
              <StatCard
                title="Participants Handled"
                value={totalParticipants}
                subtitle="Across your events"
                icon={<Users className="h-4 w-4" />}
              />
              <StatCard
                title="Documents Uploaded"
                value={docsCount}
                subtitle="Event reports & PDFs"
                icon={<FileText className="h-4 w-4" />}
              />
              <StatCard
                title="Events Coordinated"
                value={coordinatorsCount}
                subtitle="Assigned coordinator"
                icon={<ClipboardList className="h-4 w-4" />}
              />
            </div>
          )}
        </motion.div>

        {/* REVOKED NOTICE */}
        {execRevoked && (
          <div className="rounded-2xl border border-destructive/30 bg-red-50/80 p-5 flex items-start gap-3">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-destructive/10 text-destructive">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-foreground">ExeCom access removed</h2>
              <p className="text-sm text-muted-foreground mt-0.5">
                Your approved ExeCom membership is no longer active, so executive dashboard tools are hidden. You can still manage events you coordinate and view events you participated in.
              </p>
            </div>
          </div>
        )}

        {coordinatedEvents.length > 0 && (
          <div className="rounded-2xl border border-blue-200/80 bg-blue-50/70 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 dark:border-blue-500/30 dark:bg-blue-500/10">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-blue-600 text-white text-xs font-bold">
                {coordinatedEvents.length}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Coordinator Inbox: You are assigned to {coordinatedEvents.length} event{coordinatedEvents.length > 1 ? "s" : ""}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                  {coordinatedEvents.map((ev) => ev.name).join(" · ")}
                </div>
              </div>
            </div>
            <Button asChild size="sm" variant="outline" className="h-7 px-3 text-xs bg-white dark:bg-slate-800 shrink-0">
              <Link to={`/events/${coordinatedEvents[0].id}/coordinator`}>Open Latest</Link>
            </Button>
          </div>
        )}

        {/* TABBED WORKSPACE NAVIGATION (Mobile) */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-5">
          <TabsList className="md:hidden h-auto w-full flex-nowrap overflow-x-auto justify-start gap-1 rounded-2xl border border-border bg-card p-1.5 shadow-sm">
            {showExecutiveWorkspace && (
              <TabsTrigger
                value="workspace"
                className="shrink-0 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
              >
                <LayoutGrid className="h-3.5 w-3.5 mr-1.5" />
                ExeCom Workspace
              </TabsTrigger>
            )}
            <TabsTrigger
              value="participation"
              className="shrink-0 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
            >
              <CalendarCheck className="h-3.5 w-3.5 mr-1.5" />
              My Participation
            </TabsTrigger>
            {!execRevoked && (
              <TabsTrigger
                value="applications"
                className="shrink-0 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
              >
                <Award className="h-3.5 w-3.5 mr-1.5" />
                ExeCom Applications ({registrations.length})
              </TabsTrigger>
            )}
            {showExecutiveWorkspace && (
              <TabsTrigger
                value="duty-leave"
                className="shrink-0 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
              >
                <FileText className="h-3.5 w-3.5 mr-1.5" />
                Duty Leave
              </TabsTrigger>
            )}
            {showExecutiveWorkspace && (
              <TabsTrigger
                value="participants"
                className="shrink-0 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
              >
                <Users className="h-3.5 w-3.5 mr-1.5" />
                Participants
              </TabsTrigger>
            )}
            {showExecutiveWorkspace && (
              <TabsTrigger
                value="certificates"
                className="shrink-0 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
              >
                <Award className="h-3.5 w-3.5 mr-1.5" />
                Certificates
              </TabsTrigger>
            )}
            {showExecutiveWorkspace && (
              <TabsTrigger
                value="documentation"
                className="shrink-0 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
              >
                <FileUp className="h-3.5 w-3.5 mr-1.5" />
                Documentation
              </TabsTrigger>
            )}
            {showExecutiveWorkspace && (
              <TabsTrigger
                value="team"
                className="shrink-0 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
              >
                <UserCheck className="h-3.5 w-3.5 mr-1.5" />
                ExeCom Directory
              </TabsTrigger>
            )}
          </TabsList>

          {/* TAB 1: EXECOM WORKSPACE */}
          {showExecutiveWorkspace && (
            <TabsContent value="workspace" className="mt-0 space-y-8">
              {/* Quick Launch & CEP Tasks */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-foreground">Quick Launch &amp; CEP Tasks</h2>
                    <p className="text-xs text-muted-foreground">Jump straight into event creation or your community tasks.</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  <Link
                    to="/events/new"
                    className="group flex items-center gap-3 rounded-xl border border-amber-200/80 bg-card px-3.5 py-2.5 shadow-sm hover:border-amber-400 hover:bg-amber-50/40 hover:-translate-y-0.5 transition-all"
                  >
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-amber-100 text-amber-700">
                      <Plus className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs sm:text-[13px] font-bold text-foreground truncate">Create New Event</span>
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-amber-800 shrink-0">
                          New
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground truncate">Workshop, talk or competition</p>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70 transition-transform group-hover:translate-x-0.5 group-hover:text-amber-700" />
                  </Link>

                  {visibleCep.map((b) => {
                    const Icon = b.icon ?? Calendar;
                    const inner = (
                      <>
                        <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg border ${b.badgeClass}`}>
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs sm:text-[13px] font-bold text-foreground truncate">{b.label}</span>
                            {b.tag && (
                              <span className="rounded bg-secondary px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-muted-foreground shrink-0">
                                {b.tag}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground truncate">{b.subtitle}</p>
                        </div>
                        {b.external ? (
                          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                        ) : (
                          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                        )}
                      </>
                    );

                    return b.external ? (
                      <a
                        key={b.to}
                        href={b.to}
                        target="_blank"
                        rel="noreferrer"
                        className={`group flex items-center gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5 shadow-sm hover:-translate-y-0.5 transition-all ${b.accentBorder}`}
                      >
                        {inner}
                      </a>
                    ) : (
                      <Link
                        key={b.to}
                        to={b.to}
                        className={`group flex items-center gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5 shadow-sm hover:-translate-y-0.5 transition-all ${b.accentBorder}`}
                      >
                        {inner}
                      </Link>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setActiveTab("duty-leave")}
                    className="group flex items-center gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5 text-left shadow-sm hover:border-sky-300 hover:bg-sky-50/40 hover:-translate-y-0.5 transition-all"
                  >
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-sky-100 text-sky-700">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="block text-xs sm:text-[13px] font-bold text-foreground truncate">Duty Leave Forms</span>
                      <p className="text-[11px] text-muted-foreground truncate">Generate class-wise A4 sheets</p>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70 transition-transform group-hover:translate-x-0.5 group-hover:text-sky-700" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab("participants")}
                    className="group flex items-center gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5 text-left shadow-sm hover:border-primary/40 hover:bg-primary/5 hover:-translate-y-0.5 transition-all"
                  >
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                      <Users className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="block text-xs sm:text-[13px] font-bold text-foreground truncate">Participants</span>
                      <p className="text-[11px] text-muted-foreground truncate">Event list &amp; attendance mark</p>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab("certificates")}
                    className="group flex items-center gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5 text-left shadow-sm hover:border-amber-300 hover:bg-amber-50/40 hover:-translate-y-0.5 transition-all"
                  >
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-amber-100 text-amber-700">
                      <Award className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="block text-xs sm:text-[13px] font-bold text-foreground truncate">Certificates</span>
                      <p className="text-[11px] text-muted-foreground truncate">Design &amp; export PDF/PNG</p>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70 transition-transform group-hover:translate-x-0.5 group-hover:text-amber-700" />
                  </button>

                  <a
                    href="#my-events"
                    className="group flex items-center gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5 shadow-sm hover:border-primary/50 hover:bg-primary/10 hover:-translate-y-0.5 transition-all"
                  >
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-secondary text-foreground">
                      <Calendar className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="block text-xs sm:text-[13px] font-bold text-foreground truncate">
                        My Events ({uniqueEvents.length})
                      </span>
                      <p className="text-[11px] text-muted-foreground truncate">Lead or coordinate events</p>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                  </a>
                </div>
              </section>

              {/* Role-Specific Tools */}
              {(isDocumentationHead || isFinanceHead) && (
                <section className="grid gap-4 md:grid-cols-2">
                  {isDocumentationHead && (
                    <div className="glass-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-4 min-w-0">
                        <div className="h-12 w-12 shrink-0 rounded-xl bg-primary/10 text-primary grid place-items-center">
                          <FileUp className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-foreground">Documentation Head</div>
                          <div className="text-xs text-muted-foreground mt-0.5">
                            Submit event documentation via the official Zoho form.
                          </div>
                        </div>
                      </div>
                      <Button asChild size="sm" className="bg-gradient-emerald text-primary-foreground shadow-sm">
                        <a href={DOC_HEAD_FORM_URL} target="_blank" rel="noreferrer">
                          Upload Documentation
                          <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                        </a>
                      </Button>
                    </div>
                  )}

                  {isFinanceHead && (
                    <div className="glass-card rounded-2xl p-5 flex items-center gap-4">
                      <div className="h-12 w-12 shrink-0 rounded-xl bg-amber-100 text-amber-700 grid place-items-center">
                        <IndianRupee className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-foreground">Finance Head</div>
                        <div className="text-xs text-muted-foreground mt-0.5">
                          Update and monitor the community finance balance below.
                        </div>
                      </div>
                    </div>
                  )}
                </section>
              )}

              {isFinanceHead && !isAdmin && (
                <section>
                  <FinancePanel />
                </section>
              )}

              {/* Events You Coordinate */}
              <section id="my-events" className="space-y-4 border-t border-border/70 pt-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold text-foreground">Events You Coordinate</h2>
                    <p className="text-xs text-muted-foreground">
                      Events created by you or assigned to you as coordinator.
                    </p>
                  </div>
                  <Button asChild size="sm" className="bg-gradient-emerald text-primary-foreground shadow-sm">
                    <Link to="/events/new">
                      <Plus className="h-4 w-4 mr-1" />
                      New Event
                    </Link>
                  </Button>
                </div>

                {uniqueEvents.length === 0 ? (
                  <div className="glass rounded-2xl p-10 text-center text-sm text-muted-foreground">
                    No events created or assigned yet.
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {uniqueEvents.map((e) => (
                      <EventCard key={e.id} e={e} manage coord />
                    ))}
                  </div>
                )}
              </section>

              {/* Activity Calendar */}
              <ActivityCalendarView />
            </TabsContent>
          )}

          {/* TAB 2: STUDENT PARTICIPATION & FEEDBACK */}
          <TabsContent value="participation" className="mt-0 space-y-6">
            {!showExecutiveWorkspace && uniqueEvents.length > 0 && (
              <section id="my-events" className="space-y-4">
                <div>
                  <h2 className="text-xl font-bold text-foreground">Events You Coordinate</h2>
                  <p className="text-xs text-muted-foreground">Events where you are assigned as coordinator.</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {uniqueEvents.map((e) => (
                    <EventCard key={e.id} e={e} coord />
                  ))}
                </div>
              </section>
            )}

            <div>
              <div className="mb-4">
                <h2 className="text-xl font-bold text-foreground">My Participation &amp; Feedback</h2>
                <p className="text-xs text-muted-foreground">Track events you registered for, attended, or missed.</p>
              </div>
              <StudentTabs />
            </div>
          </TabsContent>

          {/* TAB 3: APPLICATIONS & OPEN COMMUNITIES */}
          {!execRevoked && (
            <TabsContent value="applications" className="mt-0">
              <div className="grid gap-6 lg:grid-cols-2">
                <div className="space-y-4">
                  <div>
                    <h2 className="text-xl font-bold text-foreground">Your ExeCom Applications</h2>
                    <p className="text-xs text-muted-foreground">Track your submitted community executive applications.</p>
                  </div>

                  {registrations.length === 0 ? (
                    <div className="glass rounded-2xl p-8 text-center text-sm text-muted-foreground">
                      No applications submitted yet.
                    </div>
                  ) : (
                    <div className="grid gap-3">
                      {registrations.map((r) => (
                        <div key={r.id} className="glass-card rounded-2xl p-4 sm:p-5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <CommunityLogo community={r.community} size={36} className="mt-0.5 shrink-0" />
                              <div className="min-w-0">
                                <div className="text-[11px] font-semibold uppercase tracking-wider text-gold">
                                  {r.community}
                                </div>
                                <h3 className="font-semibold text-foreground truncate">
                                  {r.current_position}
                                </h3>
                                <p className="text-xs text-muted-foreground mt-0.5">
                                  {r.full_name} · Sem {r.semester}
                                </p>
                                {r.previous_position && (
                                  <p className="text-[11px] text-muted-foreground mt-1">
                                    Previous: {r.previous_position}
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="shrink-0">{statusBadge(r.status)}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {availableCommunities.length > 0 && (
                  <div className="space-y-4">
                    <div>
                      <h2 className="text-xl font-bold text-foreground">Open ExeCom Registrations</h2>
                      <p className="text-xs text-muted-foreground">
                        Apply for communities you haven&apos;t registered for yet.
                      </p>
                    </div>

                    <div className="glass rounded-2xl p-5 grid gap-3 sm:grid-cols-2">
                      {availableCommunities.map((c) => (
                        <Button
                          key={c.key}
                          asChild
                          variant="outline"
                          className="h-auto justify-between rounded-xl bg-card py-3 px-4 border-border hover:border-primary/50 hover:bg-primary/10 hover:text-primary"
                        >
                          {c.site_url ? (
                            <a href={c.site_url} target="_blank" rel="noreferrer">
                              <span className="flex items-center gap-2.5 font-semibold">
                                <CommunityLogo community={c.short} size={22} />
                                Apply for {c.short}
                              </span>
                              <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
                            </a>
                          ) : (
                            <Link to={`/register/${c.key}`}>
                              <span className="flex items-center gap-2.5 font-semibold">
                                <CommunityLogo community={c.short} size={22} />
                                Apply for {c.short}
                              </span>
                              <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                            </Link>
                          )}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </TabsContent>
          )}

          {/* TAB 4: DUTY LEAVE GENERATOR */}
          {showExecutiveWorkspace && (
            <TabsContent value="duty-leave" className="mt-0">
              <DutyLeavePanel
                events={(isAdmin || isCoAdmin) && allAdminEvents.length > 0 ? allAdminEvents : uniqueEvents}
                coordinatorDefaultName={displayName}
                selectedEventId={selectedToolEventId}
                onSelectEventId={setSelectedToolEventId}
                onOpenParticipants={(eventId) => {
                  setSelectedToolEventId(eventId);
                  setActiveTab("participants");
                }}
              />
            </TabsContent>
          )}

          {/* TAB 5: PARTICIPANTS & ATTENDANCE */}
          {showExecutiveWorkspace && (
            <TabsContent value="participants" className="mt-0">
              <ParticipantsPanel
                events={(isAdmin || isCoAdmin) && allAdminEvents.length > 0 ? allAdminEvents : uniqueEvents}
                selectedEventId={selectedToolEventId}
                onSelectEventId={setSelectedToolEventId}
                onOpenDutyLeave={(eventId) => {
                  setSelectedToolEventId(eventId);
                  setActiveTab("duty-leave");
                }}
              />
            </TabsContent>
          )}

          {/* TAB 6: CERTIFICATE GENERATOR */}
          {showExecutiveWorkspace && (
            <TabsContent value="certificates" className="mt-0">
              <CertificatePanel
                events={(isAdmin || isCoAdmin) && allAdminEvents.length > 0 ? allAdminEvents : uniqueEvents}
                coordinatorDefaultName={displayName}
                selectedEventId={selectedToolEventId}
                onSelectEventId={setSelectedToolEventId}
              />
            </TabsContent>
          )}

          {/* TAB 7: DOCUMENTATION DRIVE URL */}
          {showExecutiveWorkspace && (
            <TabsContent value="documentation" className="mt-0">
              {(() => {
                const docEvents = (isAdmin || isCoAdmin) && allAdminEvents.length > 0 ? allAdminEvents : uniqueEvents;
                const currentEvt = docEvents.find((ev) => ev.id === selectedToolEventId) || docEvents[0] || null;
                const saveDriveUrl = async () => {
                  if (!currentEvt) return;
                  const cleanUrl = docDriveUrl.trim();
                  if (!cleanUrl) return;
                  setSavingDocUrl(true);
                  const { error } = await supabase
                    .from("events")
                    .update({ pdf_url: cleanUrl })
                    .eq("id", currentEvt.id);
                  setSavingDocUrl(false);
                  if (error) {
                    alert(error.message);
                    return;
                  }
                  currentEvt.pdf_url = cleanUrl;
                  setDocDriveUrl("");
                };
                return (
                  <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4 max-w-2xl">
                    <div>
                      <h2 className="text-lg font-bold text-foreground">Event Documentation (Google Drive)</h2>
                      <p className="text-xs text-muted-foreground">
                        For Documentation Head, Sub-Head, and ExeCom members: select an event and paste the Google Drive URL of the documentation file.
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">Select Event</label>
                      <select
                        value={currentEvt?.id || ""}
                        onChange={(e) => {
                          setSelectedToolEventId(e.target.value);
                          const found = docEvents.find((ev) => ev.id === e.target.value);
                          setDocDriveUrl(found?.pdf_url || "");
                        }}
                        className="w-full h-9 rounded-xl border border-border bg-background px-3 text-xs font-medium"
                      >
                        {docEvents.length === 0 && <option value="">No events available</option>}
                        {docEvents.map((ev) => (
                          <option key={ev.id} value={ev.id}>
                            {ev.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">Google Drive Documentation URL</label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="url"
                          placeholder={currentEvt?.pdf_url || "https://drive.google.com/file/d/..."}
                          value={docDriveUrl}
                          onChange={(e) => setDocDriveUrl(e.target.value)}
                          className="flex-1 h-9 rounded-xl border border-border bg-background px-3 text-xs"
                        />
                        <Button
                          type="button"
                          size="sm"
                          disabled={savingDocUrl || !currentEvt || !docDriveUrl.trim()}
                          onClick={saveDriveUrl}
                          className="h-9 px-4 text-xs font-semibold"
                        >
                          {savingDocUrl ? "Saving..." : "Save Drive URL"}
                        </Button>
                      </div>
                    </div>
                    {currentEvt?.pdf_url && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs flex items-center justify-between gap-2">
                        <span className="truncate text-emerald-800 font-medium">
                          Saved: {currentEvt.pdf_url}
                        </span>
                        <a
                          href={currentEvt.pdf_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0 font-semibold text-emerald-700 underline"
                        >
                          Open
                        </a>
                      </div>
                    )}
                  </div>
                );
              })()}
            </TabsContent>
          )}

          {/* TAB 5: EXECOM DIRECTORY */}
          {showExecutiveWorkspace && (
            <TabsContent value="team" className="mt-0 space-y-4">
              <div>
                <h2 className="text-xl font-bold text-foreground">ExeCom Members Directory</h2>
                <p className="text-xs text-muted-foreground">View approved executive members across your communities.</p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {execomCommunities.map((c) => (
                  <Button
                    key={c.key}
                    asChild
                    variant="outline"
                    className="h-auto justify-between rounded-2xl bg-card py-4 px-5 border-border hover:border-primary/50 hover:bg-primary/10 hover:text-primary shadow-sm"
                  >
                    <Link to={`/execom/${c.key}`}>
                      <span className="flex items-center gap-3 font-semibold">
                        <CommunityLogo community={c.short} size={28} />
                        {c.short} Members
                      </span>
                      <ArrowRight className="h-4 w-4 text-muted-foreground" />
                    </Link>
                  </Button>
                ))}
              </div>
            </TabsContent>
          )}
        </Tabs>
      </div>
    </Layout>
  );
};

const EventCard = ({
  e,
  manage,
  coord,
}: {
  e: any;
  manage?: boolean;
  coord?: boolean;
}) => {
  return (
    <div className="glass-card flex h-full flex-col rounded-xl p-3.5">
      <div className="flex gap-2.5">
        {e.poster_url ? (
          <img
            src={e.poster_url}
            alt={e.name}
            className="h-12 w-12 rounded-lg object-cover border border-border shrink-0"
          />
        ) : (
          <div className="h-12 w-12 rounded-lg bg-secondary flex items-center justify-center shrink-0">
            <Calendar className="h-5 w-5 text-muted-foreground" />
          </div>
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold uppercase tracking-wide text-gold">{e.community}</span>
            <span className="ml-auto rounded-full border border-border bg-secondary/70 px-2 py-0.5 text-[10px] font-medium capitalize text-foreground">
              {e.status}
            </span>
          </div>

          <h3 className="mt-1 font-semibold text-foreground line-clamp-1">{e.name}</h3>
          {Array.isArray(e.collaborators) && e.collaborators.length > 0 && (
            <p className="text-[11px] text-muted-foreground truncate">
              with {e.collaborators.join(", ")}
            </p>
          )}

          {e.event_date && (
            <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1.5 truncate">
              <Calendar className="h-3 w-3 shrink-0" />
              {new Date(e.event_date).toLocaleDateString()}
              {e.venue && (
                <>
                  <span>·</span>
                  <MapPin className="h-3 w-3 shrink-0" />
                  <span className="truncate">{e.venue}</span>
                </>
              )}
            </p>
          )}
        </div>
      </div>

      <div className="mt-auto pt-2.5 border-t border-border/60 flex flex-wrap gap-1.5">
        <Button asChild size="sm" variant="outline" className="bg-secondary/60 h-7 px-2.5 text-[11px]">
          <Link to={`/events/${e.slug ?? e.id}`}>View</Link>
        </Button>

        {manage && (
          <Button asChild size="sm" className="bg-primary/15 text-primary hover:bg-primary/25 h-7 px-2.5 text-[11px] border-0 shadow-none">
            <Link to={`/events/${e.id}/manage`}>Manage</Link>
          </Button>
        )}

        {coord && (
          <Button
            asChild
            size="sm"
            variant="outline"
            className="h-7 px-2.5 text-[11px] border-blue-200 bg-blue-50/80 text-blue-800 hover:bg-blue-100"
          >
            <Link to={`/events/${e.id}/coordinator`}>
              <Users className="h-3 w-3 mr-1" />
              Participants
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
};

const StatCard = ({
  title,
  value,
  subtitle,
  icon,
}: {
  title: string;
  value: number;
  subtitle: string;
  icon: ReactNode;
}) => (
  <div className="rounded-xl border border-border bg-secondary/25 p-4">
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <div className="text-xs font-medium text-muted-foreground truncate">{title}</div>
        <div className="mt-1 text-2xl font-bold tabular-nums text-foreground">{value}</div>
        <div className="mt-0.5 text-[11px] text-muted-foreground truncate">{subtitle}</div>
      </div>
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        {icon}
      </div>
    </div>
  </div>
);

export default Dashboard;
