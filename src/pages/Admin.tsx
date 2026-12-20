import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { AnimatedBackground } from "@/components/AnimatedBackground";
import { SidebarNav, type SidebarNavItem } from "@/components/SidebarNav";
import { BackButton } from "@/components/BackButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import {
  CheckCircle2,
  XCircle,
  Clock,
  Trash2,
  Search,
  Plus,
  ShieldPlus,
  Save,
  Pencil,
  ClipboardList,
  CalendarDays,
  Shield,
  Briefcase,
  Users,
  Crown,
  GraduationCap,
  Network,
  Sparkles,
  Image,
  HardDrive,
  MessageSquare,
  IndianRupee,
  Images,
  Settings,
  Menu,
  RefreshCw,
  UserCircle2,
  type LucideIcon,
} from "lucide-react";
import { EditApplicationDialog } from "@/components/admin/EditApplicationDialog";
import { COMMUNITY_LIST } from "@/lib/communities";
import { applyTheme, THEME_PRESETS, type ThemePresetKey, loadGlassPrefs, saveGlassPrefs, applyThemeMode } from "@/hooks/useAdminSettings";
import { Slider } from "@/components/ui/slider";
import { StorageMonitor } from "@/components/admin/StorageMonitor";
import { ExecomMembers } from "@/components/dashboard/ExecomMembers";
import { FeedbackList } from "@/components/admin/FeedbackList";
import { FinancePanel } from "@/components/admin/FinancePanel";
import { ImageUploadPanel } from "@/components/admin/ImageUploadPanel";
import { FacultyManager } from "@/components/admin/FacultyManager";
import { PrincipalManager } from "@/components/admin/PrincipalManager";
import { ActivityCalendarManager } from "@/components/admin/ActivityCalendarManager";
import { PopupManager } from "@/components/admin/PopupManager";
import { CommunityLogosPanel } from "@/components/admin/CommunityLogosPanel";
import { CommunitiesManager } from "@/components/admin/CommunitiesManager";
import { AiTrainingManager } from "@/components/admin/AiTrainingManager";
import { isEventRegistrationOpen } from "@/lib/eventRegistration";

type AdminTabKey =
  | "regs"
  | "events"
  | "roles"
  | "positions"
  | "members"
  | "principal"
  | "faculty"
  | "communities"
  | "ai"
  | "logos"
  | "storage"
  | "feedback"
  | "finance"
  | "gallery"
  | "calendar"
  | "popups"
  | "settings";

const ADMIN_NAV_GROUPS: {
  label: string;
  items: { value: AdminTabKey; label: string; description: string; icon: LucideIcon }[];
}[] = [
  {
    label: "Members",
    items: [
      { value: "regs", label: "Applications", description: "Review, approve, edit, or remove ExeCom applications.", icon: ClipboardList },
      { value: "roles", label: "Roles & Co-admins", description: "Assign community co-admins and manage user roles.", icon: Shield },
      { value: "positions", label: "Positions", description: "Configure open ExeCom roles and seat limits per community.", icon: Briefcase },
      { value: "members", label: "Members", description: "Browse approved ExeCom members across communities.", icon: Users },
    ],
  },
  {
    label: "Events & Calendar",
    items: [
      { value: "events", label: "Events", description: "Approve, publish, manage, or remove campus events.", icon: CalendarDays },
      { value: "calendar", label: "Activity Calendar", description: "Schedule community activities and assign coordinators.", icon: CalendarDays },
      { value: "popups", label: "Popup Messages", description: "Manage announcement popups for visitors and ExeCom.", icon: MessageSquare },
    ],
  },
  {
    label: "Content",
    items: [
      { value: "principal", label: "Principal", description: "Update the Principal spotlight card on the home page.", icon: Crown },
      { value: "faculty", label: "Faculty", description: "Manage faculty leads and coordinators.", icon: GraduationCap },
      { value: "communities", label: "Communities", description: "Add, customize, or hide campus communities.", icon: Network },
      { value: "logos", label: "Logos", description: "Upload and manage official community logos.", icon: Image },
      { value: "gallery", label: "Gallery Upload", description: "Upload photos to event galleries.", icon: Images },
    ],
  },
  {
    label: "System",
    items: [
      { value: "ai", label: "AI Assistant", description: "Configure custom instructions and request templates.", icon: Sparkles },
      { value: "storage", label: "Storage", description: "Monitor bucket usage and prune old event files.", icon: HardDrive },
      { value: "feedback", label: "Feedback", description: "Read student and member feedback submissions.", icon: MessageSquare },
      { value: "finance", label: "Finance", description: "Track current balance and financial log entries.", icon: IndianRupee },
      { value: "settings", label: "Settings", description: "Customize brand colors, glass surface, and ExeCom applications.", icon: Settings },
    ],
  },
];

const Admin = () => {
  const { user } = useAuth();
  const [regs, setRegs] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [positions, setPositions] = useState<any[]>([]);
  const [profiles, setProfiles] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>(null);
  const [search, setSearch] = useState("");
  const [regFilter, setRegFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const [coAdminEmail, setCoAdminEmail] = useState("");
  const [coAdminCommunity, setCoAdminCommunity] = useState("IIC");
  const [newPos, setNewPos] = useState({ community: "IIC", role_name: "", description: "", max_count: 1 });
  const [glass, setGlass] = useState(() => loadGlassPrefs());
  const [editing, setEditing] = useState<any>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTabKey>("regs");
  const [refreshing, setRefreshing] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);

  const activeTabMeta =
    ADMIN_NAV_GROUPS.flatMap((group) => group.items).find((item) => item.value === activeTab) ??
    ADMIN_NAV_GROUPS[0].items[0];

  const load = async () => {
    setRefreshing(true);
    const [{ data: r }, { data: e }, { data: p }, { data: prof }, { data: rl }, { data: s }] = await Promise.all([
      supabase.from("registrations").select("*").order("created_at", { ascending: false }),
      supabase.from("events").select("*").order("created_at", { ascending: false }),
      supabase.from("positions_needed").select("*").order("created_at", { ascending: false }),
      supabase.from("profiles").select("*"),
      supabase.from("user_roles").select("*"),
      supabase.from("admin_settings").select("*").limit(1).maybeSingle(),
    ]);
    setRegs(r ?? []);
    setEvents(e ?? []);
    setPositions(p ?? []);
    setProfiles(prof ?? []);
    setRoles(rl ?? []);
    setSettings(s);
    setRefreshing(false);
  };

  useEffect(() => {
    load();
  }, []);

  const updateStatus = async (r: any, status: "approved" | "rejected") => {
    const { error } = await supabase.from("registrations").update({ status }).eq("id", r.id);
    if (error) return toast({ title: "Failed", description: error.message, variant: "destructive" });
    if (status === "approved") {
      await supabase.from("user_roles").insert({ user_id: r.user_id, role: "executive_member" });
      await supabase.from("profiles").update({ community: r.community }).eq("user_id", r.user_id);
    }
    toast({ title: `Marked ${status}` });
    load();
  };

  const deleteReg = async (id: string) => {
    if (!confirm("Delete this application?")) return;
    await supabase.from("registrations").delete().eq("id", id);
    load();
  };

  const deleteEvent = async (id: string) => {
    if (!confirm("Delete this event? Participants will be removed.")) return;
    await supabase.from("events").delete().eq("id", id);
    load();
  };

  const approveEvent = async (e: any) => {
    if ((e.coordinator_names?.length ?? 0) < 1) {
      return toast({
        title: "Need 1 coordinator",
        description: "Add at least 1 coordinator before publishing.",
        variant: "destructive",
      });
    }
    const { error } = await supabase.from("events").update({ status: "published", registration_open: true }).eq("id", e.id);
    if (error) return toast({ title: "Approve failed", description: error.message, variant: "destructive" });
    toast({ title: "Event approved & published" });
    load();
  };

  const rejectEvent = async (id: string) => {
    const { error } = await supabase.from("events").update({ status: "cancelled", registration_open: false }).eq("id", id);
    if (error) return toast({ title: "Failed", description: error.message, variant: "destructive" });
    toast({ title: "Event rejected" });
    load();
  };

  const promoteCoAdmin = async () => {
    const email = coAdminEmail.trim().toLowerCase();
    if (!email) return;
    const { data: prof } = await supabase.from("profiles").select("user_id").eq("email", email).maybeSingle();
    if (!prof) return toast({ title: "User not found", variant: "destructive" });
    const { error: e1 } = await supabase.from("user_roles").insert({ user_id: prof.user_id, role: "co_admin" });
    if (e1 && !e1.message.includes("duplicate")) return toast({ title: "Failed", description: e1.message, variant: "destructive" });
    await supabase.from("profiles").update({ community: coAdminCommunity }).eq("user_id", prof.user_id);
    toast({ title: `Co-admin assigned for ${coAdminCommunity}` });
    setCoAdminEmail("");
    load();
  };

  const removeRole = async (rid: string) => {
    if (!confirm("Remove this role?")) return;
    await supabase.from("user_roles").delete().eq("id", rid);
    load();
  };

  const addPosition = async () => {
    if (!newPos.role_name.trim()) return;
    const { error } = await supabase.from("positions_needed").insert(newPos);
    if (error) return toast({ title: "Failed", description: error.message, variant: "destructive" });
    setNewPos({ community: "IIC", role_name: "", description: "", max_count: 1 });
    load();
  };

  const togglePosition = async (p: any) => {
    await supabase.from("positions_needed").update({ is_active: !p.is_active }).eq("id", p.id);
    load();
  };

  const deletePosition = async (id: string) => {
    await supabase.from("positions_needed").delete().eq("id", id);
    load();
  };

  const saveSettings = async () => {
    if (!settings) return;
    const { error } = await supabase
      .from("admin_settings")
      .update({
        primary_color: settings.primary_color,
        accent_color: settings.accent_color,
        secondary_color: settings.secondary_color ?? "#eaf2ee",
        button_color: settings.button_color ?? "#247a4d",
        gradient_from: settings.gradient_from ?? "#247a4d",
        gradient_to: settings.gradient_to ?? "#c47d12",
        registration_open_global: settings.registration_open_global,
        community_registration: settings.community_registration ?? {},
        theme_mode: "light",
        updated_at: new Date().toISOString(),
      })
      .eq("id", settings.id);
    if (error) return toast({ title: "Failed", description: error.message, variant: "destructive" });
    applyTheme(settings.primary_color, settings.accent_color, {
      secondary: settings.secondary_color,
      button: settings.button_color,
      gradientFrom: settings.gradient_from,
      gradientTo: settings.gradient_to,
    });
    applyThemeMode("light");
    toast({ title: "Settings saved" });
  };

  const setCommunityOpen = (short: string, open: boolean) => {
    setSettings({
      ...settings,
      community_registration: {
        ...(settings?.community_registration ?? {}),
        [short]: open,
      },
    });
  };

  const filteredRegs = regs.filter((r) => {
    const matchesStatus = regFilter === "all" || r.status === regFilter;
    const q = search.toLowerCase();
    const matchesQuery =
      !q ||
      r.full_name.toLowerCase().includes(q) ||
      r.gmail.toLowerCase().includes(q) ||
      r.community.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const stat = (s: string) => regs.filter((r) => r.status === s).length;
  const totalParticipants = events.reduce((sum, e) => sum + (e.actual_participants || 0), 0);
  const totalFunds = events.reduce((sum, e) => sum + Number(e.funds_received || 0), 0);
  const profileMap = Object.fromEntries(profiles.map((p) => [p.user_id, p]));

  const pendingCount = stat("pending");
  const pendingEventsCount = events.filter((e) => e.status === "pending").length;
  const adminProfile = user ? profileMap[user.id] : undefined;

  const GROUP_ICONS: Record<string, LucideIcon> = {
    Members: Users,
    "Events & Calendar": CalendarDays,
    Content: Image,
    System: Settings,
  };

  const adminSidebarItems: SidebarNavItem[] = ADMIN_NAV_GROUPS.map((group) => {
    const GroupIcon = GROUP_ICONS[group.label] ?? ClipboardList;
    const groupBadge =
      group.label === "Members" && pendingCount > 0
        ? pendingCount
        : group.label === "Events & Calendar" && pendingEventsCount > 0
        ? pendingEventsCount
        : undefined;
    return {
      id: `group-${group.label}`,
      label: group.label,
      icon: <GroupIcon className="h-4 w-4" />,
      badge: groupBadge,
      onClick: () => {
        if (sidebarCollapsed && group.items[0]) {
          setActiveTab(group.items[0].value);
        }
      },
      children: group.items.map((item) => ({
        id: item.value,
        label:
          item.value === "regs" && pendingCount > 0
            ? `${item.label} (${pendingCount})`
            : item.value === "events" && pendingEventsCount > 0
            ? `${item.label} (${pendingEventsCount})`
            : item.label,
        active: activeTab === item.value,
        onClick: () => setActiveTab(item.value),
      })),
    };
  });

  return (
    <div className="min-h-screen flex flex-col">
      <AnimatedBackground />
      <Navbar />

      <div className="flex w-full min-w-0 flex-1 items-stretch">
        <SidebarNav
          title="Admin Panel"
          logo={
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gradient-emerald text-primary-foreground shadow-sm">
              <Shield className="h-4 w-4" />
            </div>
          }
          items={adminSidebarItems}
          activeId={activeTab}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          onHoverChange={(hovered) => setSidebarCollapsed(!hovered)}
          user={{
            name:
              adminProfile?.full_name ||
              (user?.user_metadata as any)?.full_name ||
              user?.email ||
              "Admin",
            email: user?.email,
            photoUrl: adminProfile?.photo_url ?? null,
          }}
        />
        <Tabs
          value={activeTab}
          onValueChange={(value) => setActiveTab(value as AdminTabKey)}
          className="flex-1 min-w-0 flex flex-col"
        >
        {/* MOBILE MENUBAR */}
        <aside
          aria-label="Admin sections"
          className="md:hidden border-b border-border bg-background/95 backdrop-blur-md p-3 z-30"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? "Close admin menu" : "Open admin menu"}
              onClick={() => setMobileMenuOpen((open) => !open)}
              className="h-9 w-full justify-between bg-card"
            >
              <span className="flex items-center gap-2 truncate font-medium">
                <Menu className="h-4 w-4 text-primary" />
                {activeTabMeta.label}
              </span>
              <span className="text-xs text-muted-foreground">{mobileMenuOpen ? "Hide" : "Browse"}</span>
            </Button>
          </div>

          <div
            className={`${
              mobileMenuOpen ? "flex" : "hidden"
            } max-h-[65vh] overflow-y-auto flex-col gap-4 pt-1`}
          >
            {ADMIN_NAV_GROUPS.map((group) => (
              <div key={group.label} className="flex flex-col gap-1">
                <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {group.label}
                </div>
                <div className="flex flex-col gap-1">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const selected = activeTab === item.value;
                    const badgeCount =
                      item.value === "regs" && pendingCount > 0
                        ? pendingCount
                        : item.value === "events" && events.length > 0
                        ? events.length
                        : null;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          setActiveTab(item.value);
                          setMobileMenuOpen(false);
                        }}
                        className={`flex h-9 w-full items-center justify-between rounded-xl px-2.5 text-xs font-medium transition-smooth ${
                          selected
                            ? "bg-primary/10 text-primary font-semibold border border-primary/20"
                            : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground border border-transparent"
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {badgeCount !== null && (
                          <span
                            className={`ml-2 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                              selected
                                ? "bg-primary text-primary-foreground"
                                : "bg-secondary text-muted-foreground"
                            }`}
                          >
                            {badgeCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* RIGHT SCROLLING CONTENT AREA */}
        <div className="flex-1 flex flex-col min-w-0 overflow-x-clip">
          <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 md:py-8 max-w-6xl w-full mx-auto space-y-6">
            {activeTab === "regs" && (
              <div>
                <BackButton />
                <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
                        <Shield className="h-3.5 w-3.5" />
                        IE-Prn · Administration
                      </div>
                      <h1 className="mt-1 text-2xl font-bold text-foreground md:text-3xl">
                        Admin <span className="text-gradient-emerald">Control Panel</span>
                      </h1>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Manage applications, campus events, community content, and portal settings.
                      </p>
                    </div>
                    <Button variant="outline" size="sm" onClick={load} disabled={refreshing} className="bg-secondary/60">
                      <RefreshCw className={`h-4 w-4 mr-1.5 ${refreshing ? "animate-spin" : ""}`} />
                      Refresh Data
                    </Button>
                  </div>

                  {/* KPI STRIP */}
                  <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                    <Stat label="Applications" value={regs.length} icon={ClipboardList} />
                    <Stat label="Pending Review" value={pendingCount} accent="gold" icon={Clock} />
                    <Stat label="Approved Members" value={stat("approved")} accent="emerald" icon={CheckCircle2} />
                    <Stat label="Total Events" value={events.length} icon={CalendarDays} />
                    <Stat label="₹ Funds" value={totalFunds} accent="gold" icon={IndianRupee} />
                  </div>
                </div>
              </div>
            )}

            <section aria-label="Selected admin section" className="min-w-0 space-y-5">
              {/* SECTION HEADER BAR */}
              <div className="rounded-2xl border border-border bg-card px-5 py-4 shadow-sm flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary">
                    <activeTabMeta.icon className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-foreground">{activeTabMeta.label}</h2>
                    <p className="text-xs text-muted-foreground">{activeTabMeta.description}</p>
                  </div>
                </div>
              </div>

              {/* APPLICATIONS */}
              <TabsContent value="regs" className="mt-0 space-y-4">
                <div className="rounded-2xl border border-border bg-card p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
                  <div className="relative flex-1 min-w-[220px] max-w-md">
                    <Search className="h-4 w-4 absolute left-3 top-3 text-muted-foreground" />
                    <Input
                      placeholder="Search by name, email, or community..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="pl-9 bg-secondary/30"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(["all", "pending", "approved", "rejected"] as const).map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setRegFilter(status)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-smooth ${
                          regFilter === status
                            ? "bg-primary text-primary-foreground shadow-sm"
                            : "bg-secondary/60 text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-3">
                  {filteredRegs.map((r) => (
                    <div
                      key={r.id}
                      className="glass-card rounded-2xl p-4 sm:p-5 flex flex-wrap items-center gap-4"
                    >
                      {r.photo_url ? (
                        <img
                          src={r.photo_url}
                          alt={r.full_name}
                          className="h-14 w-14 rounded-xl object-cover border border-border shrink-0"
                        />
                      ) : (
                        <div className="h-14 w-14 rounded-xl bg-secondary grid place-items-center shrink-0">
                          <UserCircle2 className="h-7 w-7 text-muted-foreground" />
                        </div>
                      )}
                      <div className="flex-1 min-w-[220px]">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-foreground">{r.full_name}</span>
                          <Badge variant="outline" className="text-xs bg-secondary/60">{r.community}</Badge>
                          <StatusPill status={r.status} />
                        </div>
                        <div className="text-xs text-muted-foreground mt-1">
                          {r.gmail} · {r.phone} · Sem {r.semester} · {r.branch}
                        </div>
                        <div className="text-xs mt-1 text-muted-foreground">
                          Position: <span className="font-medium text-foreground">{r.current_position}</span>
                          {r.previous_position && <> · Previous: {r.previous_position}</>}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {r.status !== "approved" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => updateStatus(r, "approved")}
                            className="border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            title="Approve"
                          >
                            <CheckCircle2 className="h-4 w-4 mr-1" />
                            Approve
                          </Button>
                        )}
                        {r.status !== "rejected" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => updateStatus(r, "rejected")}
                            className="bg-secondary/60 hover:bg-destructive/15 hover:text-destructive hover:border-destructive/40"
                            title="Reject"
                          >
                            <XCircle className="h-4 w-4" />
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditing(r);
                            setEditOpen(true);
                          }}
                          className="bg-secondary/60"
                          title="Edit"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => deleteReg(r.id)}
                          className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                          title="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                  {filteredRegs.length === 0 && (
                    <div className="glass rounded-2xl p-10 text-center text-sm text-muted-foreground">
                      No matching applications found.
                    </div>
                  )}
                </div>
              </TabsContent>

              {/* EVENTS */}
              <TabsContent value="events" className="mt-0 space-y-4">
                <div className="rounded-2xl border border-border bg-card px-5 py-3 shadow-sm flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>
                    Showing <strong className="text-foreground">{events.length}</strong> events ·{" "}
                    <strong className="text-foreground">{totalParticipants}</strong> total participants
                  </span>
                </div>
                <div className="grid gap-3">
                  {events.map((e) => (
                    <div
                      key={e.id}
                      className="glass-card rounded-2xl p-4 sm:p-5 flex flex-wrap items-center gap-4"
                    >
                      {e.poster_url ? (
                        <img
                          src={e.poster_url}
                          alt={e.name}
                          className="h-14 w-14 rounded-xl object-cover border border-border shrink-0"
                        />
                      ) : (
                        <div className="h-14 w-14 rounded-xl bg-secondary grid place-items-center shrink-0">
                          <CalendarDays className="h-6 w-6 text-muted-foreground" />
                        </div>
                      )}
                      <div className="flex-1 min-w-[220px]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-foreground">{e.name}</span>
                          <Badge variant="outline" className="text-xs bg-secondary/60">{e.community}</Badge>
                          <Badge variant="secondary" className="text-xs capitalize">{e.status}</Badge>
                          {isEventRegistrationOpen(e) && (
                            <Badge className="text-xs bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-50">
                              Reg Open
                            </Badge>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground mt-1">
                          {e.event_date ? new Date(e.event_date).toLocaleDateString() : "No date"} · {e.venue ?? "—"} ·{" "}
                          {e.coordinator_names?.length ?? 0} coordinators
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {e.status !== "published" && e.status !== "completed" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => approveEvent(e)}
                            className="border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          >
                            <CheckCircle2 className="h-4 w-4 mr-1" />
                            Approve
                          </Button>
                        )}
                        {e.status !== "cancelled" && e.status !== "published" && (
                          <Button size="sm" variant="outline" onClick={() => rejectEvent(e.id)} className="bg-secondary/60">
                            <XCircle className="h-4 w-4 mr-1" />
                            Reject
                          </Button>
                        )}
                        <Button asChild size="sm" variant="outline" className="bg-secondary/60">
                          <Link to={`/events/${e.id}/manage`}>Manage</Link>
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => deleteEvent(e.id)}
                          className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                  {events.length === 0 && (
                    <div className="glass rounded-2xl p-10 text-center text-sm text-muted-foreground">
                      No events found.
                    </div>
                  )}
                </div>
              </TabsContent>

              {/* ROLES */}
              <TabsContent value="roles" className="mt-0 space-y-6">
                <div className="glass-card rounded-2xl p-5">
                  <h3 className="font-semibold text-foreground flex items-center gap-2">
                    <ShieldPlus className="h-4 w-4 text-primary" />
                    Promote a user to Co-admin
                  </h3>
                  <div className="mt-4 grid md:grid-cols-3 gap-3 items-end">
                    <div>
                      <Label className="text-xs text-muted-foreground">User Email</Label>
                      <Input
                        placeholder="user@email.com"
                        value={coAdminEmail}
                        onChange={(e) => setCoAdminEmail(e.target.value)}
                        className="mt-1 bg-secondary/30"
                      />
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground">Community</Label>
                      <Select value={coAdminCommunity} onValueChange={setCoAdminCommunity}>
                        <SelectTrigger className="mt-1 bg-secondary/60">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {COMMUNITY_LIST.map((c) => (
                            <SelectItem key={c.key} value={c.short}>
                              {c.short}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <Button onClick={promoteCoAdmin} className="bg-gradient-emerald text-primary-foreground shadow-sm">
                      <Plus className="h-4 w-4 mr-1" />
                      Make Co-admin
                    </Button>
                  </div>
                </div>

                <div className="glass-card rounded-2xl p-5 space-y-3">
                  <h3 className="font-semibold text-foreground">Co-admins</h3>
                  <div className="grid gap-2.5">
                    {roles
                      .filter((r) => r.role === "co_admin")
                      .map((r) => {
                        const p = profileMap[r.user_id];
                        return (
                          <div
                            key={r.id}
                            className="rounded-xl border border-primary/25 bg-primary/5 p-3.5 flex flex-wrap items-center gap-3"
                          >
                            <Badge className="bg-gradient-emerald text-primary-foreground">Co-admin</Badge>
                            <div className="text-sm flex-1 min-w-[200px]">
                              <span className="font-medium text-foreground">{p?.full_name ?? "—"}</span>{" "}
                              <span className="text-muted-foreground text-xs">{p?.email}</span>{" "}
                              {p?.community && <span className="text-xs font-medium text-gold ml-1">({p.community})</span>}
                            </div>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => removeRole(r.id)}
                              className="text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        );
                      })}
                    {roles.filter((r) => r.role === "co_admin").length === 0 && (
                      <div className="text-sm text-muted-foreground">No co-admins assigned yet.</div>
                    )}
                  </div>
                </div>

                <div className="glass-card rounded-2xl p-5 space-y-3">
                  <h3 className="font-semibold text-foreground">All Role Assignments</h3>
                  <div className="grid gap-2">
                    {roles.map((r) => {
                      const p = profileMap[r.user_id];
                      return (
                        <div key={r.id} className="rounded-xl border border-border bg-secondary/20 p-3 flex flex-wrap items-center gap-3">
                          <Badge variant="outline" className="capitalize bg-secondary/60">
                            {r.role.replace("_", " ")}
                          </Badge>
                          <div className="text-sm flex-1 min-w-[200px]">
                            <span className="font-medium text-foreground">{p?.full_name ?? "—"}</span>{" "}
                            <span className="text-muted-foreground text-xs">{p?.email}</span>{" "}
                            {p?.community && <span className="text-xs font-medium text-gold ml-1">({p.community})</span>}
                          </div>
                          {r.role !== "student" && (
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => removeRole(r.id)}
                              className="text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </TabsContent>

              {/* POSITIONS */}
              <TabsContent value="positions" className="mt-0 space-y-6">
                <div className="glass-card rounded-2xl p-5 space-y-4">
                  <h3 className="font-semibold text-foreground">Add a new open position</h3>
                  <div className="grid md:grid-cols-6 gap-3 items-end">
                    <div>
                      <Label className="text-xs text-muted-foreground">Community</Label>
                      <Select value={newPos.community} onValueChange={(v) => setNewPos({ ...newPos, community: v })}>
                        <SelectTrigger className="mt-1 bg-secondary/60">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {COMMUNITY_LIST.map((c) => (
                            <SelectItem key={c.key} value={c.short}>
                              {c.short}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="md:col-span-3">
                      <Label className="text-xs text-muted-foreground">Role Name</Label>
                      <Input
                        placeholder="e.g. Social Media Head"
                        value={newPos.role_name}
                        onChange={(e) => setNewPos({ ...newPos, role_name: e.target.value })}
                        className="mt-1 bg-secondary/30"
                      />
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground">Seats</Label>
                      <Input
                        type="number"
                        min={1}
                        placeholder="1"
                        value={newPos.max_count}
                        onChange={(e) => setNewPos({ ...newPos, max_count: Math.max(1, parseInt(e.target.value || "1", 10)) })}
                        className="mt-1 bg-secondary/30"
                      />
                    </div>
                    <Button onClick={addPosition} className="bg-gradient-emerald text-primary-foreground shadow-sm">
                      <Plus className="h-4 w-4 mr-1" />
                      Add
                    </Button>
                    <div className="md:col-span-6">
                      <Label className="text-xs text-muted-foreground">Description (optional)</Label>
                      <Textarea
                        placeholder="Describe responsibilities or expectations..."
                        value={newPos.description}
                        onChange={(e) => setNewPos({ ...newPos, description: e.target.value })}
                        className="mt-1 bg-secondary/30"
                        rows={2}
                      />
                    </div>
                  </div>
                </div>

                <div className="grid gap-3">
                  {positions.map((p) => (
                    <div key={p.id} className="glass-card rounded-2xl p-4 flex flex-wrap items-center gap-3">
                      <Badge className="bg-gradient-gold text-gold-foreground">{p.community}</Badge>
                      <div className="flex-1 min-w-[180px]">
                        <div className="font-semibold text-foreground">{p.role_name}</div>
                        {p.description && <div className="text-xs text-muted-foreground mt-0.5">{p.description}</div>}
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs text-muted-foreground">Seats:</span>
                          <Input
                            type="number"
                            min={1}
                            value={p.max_count ?? 1}
                            onChange={(e) => {
                              const next = Math.max(1, parseInt(e.target.value || "1", 10));
                              setPositions((prev) => prev.map((x) => (x.id === p.id ? { ...x, max_count: next } : x)));
                            }}
                            onBlur={async (e) => {
                              const next = Math.max(1, parseInt(e.target.value || "1", 10));
                              await supabase.from("positions_needed").update({ max_count: next }).eq("id", p.id);
                            }}
                            className="w-20 bg-secondary/60"
                          />
                        </div>
                        <Switch checked={p.is_active} onCheckedChange={() => togglePosition(p)} />
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => deletePosition(p.id)}
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                  {positions.length === 0 && (
                    <div className="glass rounded-2xl p-10 text-center text-sm text-muted-foreground">
                      No open positions yet.
                    </div>
                  )}
                </div>
              </TabsContent>

              {/* MEMBERS */}
              <TabsContent value="members" className="mt-0">
                <ExecomMembers />
              </TabsContent>

              {/* PRINCIPAL */}
              <TabsContent value="principal" className="mt-0">
                <PrincipalManager />
              </TabsContent>

              {/* FACULTY */}
              <TabsContent value="faculty" className="mt-0">
                <FacultyManager />
              </TabsContent>

              <TabsContent value="communities" className="mt-0">
                <CommunitiesManager />
              </TabsContent>

              <TabsContent value="ai" className="mt-0">
                <AiTrainingManager />
              </TabsContent>

              {/* LOGOS */}
              <TabsContent value="logos" className="mt-0">
                <CommunityLogosPanel />
              </TabsContent>

              {/* STORAGE */}
              <TabsContent value="storage" className="mt-0 space-y-8">
                <StorageMonitor />
              </TabsContent>

              {/* FEEDBACK */}
              <TabsContent value="feedback" className="mt-0">
                <FeedbackList />
              </TabsContent>

              {/* FINANCE */}
              <TabsContent value="finance" className="mt-0">
                <FinancePanel />
              </TabsContent>

              {/* GALLERY UPLOAD */}
              <TabsContent value="gallery" className="mt-0">
                <ImageUploadPanel />
              </TabsContent>

              {/* ACTIVITY CALENDAR */}
              <TabsContent value="calendar" className="mt-0">
                <ActivityCalendarManager />
              </TabsContent>

              <TabsContent value="popups" className="mt-0">
                <PopupManager />
              </TabsContent>

              {/* SETTINGS */}
              <TabsContent value="settings" className="mt-0">
                {settings && (
                  <div className="space-y-6 max-w-3xl">
                    {/* Brand Theme Presets & Colors */}
                    <div className="glass-card rounded-2xl p-6 space-y-5">
                      <div>
                        <h3 className="font-semibold text-foreground">Brand Theme &amp; Colors</h3>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Light mode is active across the entire portal. Customize accent colors below.
                        </p>
                      </div>

                      <div>
                        <Label className="text-xs text-muted-foreground">Presets</Label>
                        <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
                          {(Object.keys(THEME_PRESETS) as ThemePresetKey[]).map((k) => {
                            const p = THEME_PRESETS[k];
                            return (
                              <button
                                key={k}
                                type="button"
                                onClick={() => {
                                  setSettings({ ...settings, primary_color: p.primary, accent_color: p.accent });
                                  applyTheme(p.primary, p.accent);
                                }}
                                className="rounded-xl border border-border bg-secondary/25 p-3.5 text-left hover:border-primary/50 hover:bg-primary/5 transition-smooth"
                              >
                                <div className="flex gap-1.5 mb-2">
                                  <span className="h-5 w-5 rounded-full border border-border shadow-sm" style={{ background: p.primary }} />
                                  <span className="h-5 w-5 rounded-full border border-border shadow-sm" style={{ background: p.accent }} />
                                </div>
                                <div className="text-xs font-semibold text-foreground">{p.label}</div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-4 pt-2">
                        <div>
                          <Label className="text-xs text-muted-foreground">Primary color</Label>
                          <div className="flex gap-2 mt-1">
                            <input
                              type="color"
                              value={settings.primary_color}
                              onChange={(e) => {
                                setSettings({ ...settings, primary_color: e.target.value });
                                applyTheme(e.target.value, settings.accent_color);
                              }}
                              className="h-10 w-12 rounded-lg border border-border cursor-pointer bg-secondary/60 p-0.5"
                            />
                            <Input
                              value={settings.primary_color}
                              onChange={(e) => setSettings({ ...settings, primary_color: e.target.value })}
                              className="bg-secondary/30"
                            />
                          </div>
                        </div>

                        <div>
                          <Label className="text-xs text-muted-foreground">Accent (gold) color</Label>
                          <div className="flex gap-2 mt-1">
                            <input
                              type="color"
                              value={settings.accent_color}
                              onChange={(e) => {
                                setSettings({ ...settings, accent_color: e.target.value });
                                applyTheme(settings.primary_color, e.target.value);
                              }}
                              className="h-10 w-12 rounded-lg border border-border cursor-pointer bg-secondary/60 p-0.5"
                            />
                            <Input
                              value={settings.accent_color}
                              onChange={(e) => setSettings({ ...settings, accent_color: e.target.value })}
                              className="bg-secondary/30"
                            />
                          </div>
                        </div>

                        {(
                          [
                            ["button_color", "Button color", "#247a4d"],
                            ["gradient_from", "Gradient start", "#247a4d"],
                            ["gradient_to", "Gradient end", "#c47d12"],
                          ] as const
                        ).map(([key, label, fallback]) => (
                          <div key={key}>
                            <Label className="text-xs text-muted-foreground">{label}</Label>
                            <div className="flex gap-2 mt-1">
                              <input
                                type="color"
                                value={settings[key] ?? fallback}
                                onChange={(e) => {
                                  const next = { ...settings, [key]: e.target.value };
                                  setSettings(next);
                                  applyTheme(next.primary_color, next.accent_color, {
                                    secondary: next.secondary_color,
                                    button: next.button_color,
                                    gradientFrom: next.gradient_from,
                                    gradientTo: next.gradient_to,
                                  });
                                }}
                                className="h-10 w-12 rounded-lg border border-border cursor-pointer bg-secondary/60 p-0.5"
                              />
                              <Input
                                value={settings[key] ?? fallback}
                                onChange={(e) => setSettings({ ...settings, [key]: e.target.value })}
                                className="bg-secondary/30"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Surface Glass Effect */}
                    <div className="glass-card rounded-2xl p-6 space-y-4">
                      <div>
                        <h3 className="font-semibold text-foreground">Surface Glass Effect</h3>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Saved locally to this browser with live preview.
                        </p>
                      </div>
                      <div>
                        <div className="flex justify-between text-xs text-muted-foreground mb-2">
                          <span>Opacity</span>
                          <span className="font-medium text-foreground">{glass.alpha.toFixed(2)}</span>
                        </div>
                        <Slider
                          min={0.5}
                          max={0.98}
                          step={0.02}
                          value={[glass.alpha]}
                          onValueChange={([v]) => {
                            const next = { ...glass, alpha: v };
                            setGlass(next);
                            saveGlassPrefs(next.alpha, next.blur);
                          }}
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-xs text-muted-foreground mb-2">
                          <span>Blur</span>
                          <span className="font-medium text-foreground">{glass.blur}px</span>
                        </div>
                        <Slider
                          min={0}
                          max={32}
                          step={2}
                          value={[glass.blur]}
                          onValueChange={([v]) => {
                            const next = { ...glass, blur: v };
                            setGlass(next);
                            saveGlassPrefs(next.alpha, next.blur);
                          }}
                        />
                      </div>
                    </div>

                    {/* ExeCom Application Controls */}
                    <div className="glass-card rounded-2xl p-6 space-y-4">
                      <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-secondary/25 p-4">
                        <div>
                          <div className="font-semibold text-sm text-foreground">Global ExeCom Applications</div>
                          <div className="text-xs text-muted-foreground mt-0.5">
                            Event registrations are controlled separately inside each event.
                          </div>
                        </div>
                        <Switch
                          checked={settings.registration_open_global}
                          onCheckedChange={(v) => setSettings({ ...settings, registration_open_global: v })}
                        />
                      </div>

                      <div className="space-y-1">
                        <h3 className="font-semibold text-sm text-foreground">ExeCom Registration by Community</h3>
                        <p className="text-xs text-muted-foreground">Open or close ExeCom applications per community.</p>
                        <div className="mt-3 divide-y divide-border rounded-xl border border-border bg-card px-4">
                          {COMMUNITY_LIST.map((c) => {
                            const cmap = (settings.community_registration ?? {}) as Record<string, boolean>;
                            const open = cmap[c.short] ?? true;
                            return (
                              <div key={c.key} className="flex items-center justify-between py-3">
                                <div>
                                  <div className="text-sm font-semibold text-foreground">{c.short}</div>
                                  <div className="text-xs text-muted-foreground">{c.name}</div>
                                </div>
                                <Switch checked={open} onCheckedChange={(v) => setCommunityOpen(c.short, v)} />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div>
                      <Button onClick={saveSettings} className="bg-gradient-emerald text-primary-foreground shadow-sm">
                        <Save className="h-4 w-4 mr-1.5" />
                        Save Settings
                      </Button>
                    </div>
                  </div>
                )}
              </TabsContent>
            </section>
          </main>
          <Footer />
        </div>
      </Tabs>
      </div>

      <EditApplicationDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        reg={editing}
        onSaved={load}
      />
    </div>
  );
};

const Stat = ({
  label,
  value,
  accent,
  icon: Icon,
}: {
  label: string;
  value: number;
  accent?: "gold" | "emerald";
  icon: LucideIcon;
}) => (
  <div className="rounded-xl border border-border bg-secondary/25 p-4 flex items-start justify-between gap-2">
    <div className="min-w-0">
      <div className="text-xs font-medium text-muted-foreground truncate">{label}</div>
      <div
        className={`mt-1 text-2xl font-bold tabular-nums ${
          accent === "gold"
            ? "text-gradient-gold"
            : accent === "emerald"
            ? "text-gradient-emerald"
            : "text-foreground"
        }`}
      >
        {value.toLocaleString("en-IN")}
      </div>
    </div>
    <div
      className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${
        accent === "gold"
          ? "bg-amber-100 text-amber-700"
          : accent === "emerald"
          ? "bg-emerald-100 text-emerald-700"
          : "bg-primary/10 text-primary"
      }`}
    >
      <Icon className="h-4 w-4" />
    </div>
  </div>
);

const StatusPill = ({ status }: { status: string }) => {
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

export default Admin;
