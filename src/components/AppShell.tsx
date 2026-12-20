import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { COMMUNITY_LIST } from "@/lib/communities";
import { supabase } from "@/integrations/supabase/client";
import { AnimatedBackground } from "@/components/AnimatedBackground";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/ui/button";
import {
  applyThemeMode,
  getSavedThemeMode,
} from "@/hooks/useAdminSettings";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Home,
  Calendar,
  Image as ImageIcon,
  ShieldCheck,
  LayoutDashboard,
  UserCircle2,
  LogOut,
  Menu,
  X,
  Search,
  Sun,
  Moon,
  Download,
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Users,
  Lock,
  Compass,
  ExternalLink,
  Layers,
} from "lucide-react";

export interface ShellNavChild {
  id: string;
  label: string;
  to?: string;
  active?: boolean;
  onClick?: () => void;
}

export interface ShellNavItem {
  id: string;
  label: string;
  icon: ReactNode;
  to?: string;
  href?: string;
  badge?: string | number;
  active?: boolean;
  onClick?: () => void;
  children?: ShellNavChild[];
}

export interface ShellNavGroup {
  label: string;
  items: ShellNavItem[];
}

export interface AppShellProps {
  children: ReactNode;
  /** Optional custom sidebar groups (used by Dashboard & Admin). Defaults to global portal navigation. */
  customGroups?: ShellNavGroup[];
  /** Optional active item id when using customGroups. */
  activeId?: string;
  /** Optional label shown in sidebar header under brand. */
  sectionLabel?: string;
  /** Optional callback/label to keep footer clean or hidden. */
  hideFooter?: boolean;
  /** Optional search override (otherwise uses global portal search). */
  hideSearch?: boolean;
  /** Hide the left sidebar and render the horizontal top Navbar instead (e.g. Home page). */
  hideSidebar?: boolean;
}

const SIDEBAR_STORAGE_KEY = "ieprn-sidebar-collapsed";

type SearchResult = {
  id: string;
  title: string;
  subtitle: string;
  to: string;
  kind: "page" | "community" | "event";
};

export const AppShell = ({
  children,
  customGroups,
  activeId,
  sectionLabel,
  hideFooter = false,
  hideSearch = false,
  hideSidebar = false,
}: AppShellProps) => {
  const { user, isAdmin, isCoAdmin, signOut } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const [pinnedOpen, setPinnedOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_STORAGE_KEY) === "pinned";
    } catch {
      return false;
    }
  });
  const [hovered, setHovered] = useState(false);
  const collapsed = !pinnedOpen && !hovered;
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expandedGroupId, setExpandedGroupId] = useState<string | null | undefined>(undefined);
  const [theme, setTheme] = useState<"light" | "dark">(() => getSavedThemeMode());
  const [profileInfo, setProfileInfo] = useState<{ full_name?: string | null; photo_url?: string | null } | null>(null);

  // Global search state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchEvents, setSearchEvents] = useState<{ id: string; slug: string | null; name: string; community: string }[]>([]);
  const searchWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, pinnedOpen ? "pinned" : "auto");
    } catch {
      // ignore
    }
  }, [pinnedOpen]);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileOpen(false);
    setSearchOpen(false);
  }, [pathname]);

  // Fetch lightweight user profile for bottom avatar card
  useEffect(() => {
    if (!user) {
      setProfileInfo(null);
      return;
    }
    supabase
      .from("profiles")
      .select("full_name, photo_url")
      .eq("user_id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) setProfileInfo(data);
      });
  }, [user]);

  // Lazy-load events for quick topbar search once focused
  useEffect(() => {
    if (!searchOpen || searchEvents.length > 0) return;
    supabase
      .from("events")
      .select("id, slug, name, community")
      .in("status", ["published", "completed"])
      .order("event_date", { ascending: false })
      .limit(40)
      .then(({ data }) => {
        if (data) setSearchEvents(data as any);
      });
  }, [searchOpen, searchEvents.length]);

  // Close search dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    applyThemeMode(next);
  };

  const defaultGroups: ShellNavGroup[] = useMemo(() => {
    const discover: ShellNavItem[] = [
      { id: "home", label: "Home", icon: <Home className="h-4 w-4" />, to: "/", active: pathname === "/" },
      { id: "events", label: "Events", icon: <Calendar className="h-4 w-4" />, to: "/past-events", active: pathname === "/past-events" || pathname.startsWith("/events/") },
      { id: "gallery", label: "Gallery", icon: <ImageIcon className="h-4 w-4" />, to: "/gallery", active: pathname === "/gallery" },
      { id: "trust", label: "Trust & Security", icon: <Lock className="h-4 w-4" />, to: "/trust", active: pathname === "/trust" },
    ];

    const communities: ShellNavItem[] = COMMUNITY_LIST.map((c) => {
      const target = c.site_url ? undefined : `/execom/${c.key}`;
      return {
        id: `comm-${c.key}`,
        label: c.short,
        icon: <Compass className="h-4 w-4" />,
        to: target,
        href: c.site_url,
        active: pathname === `/execom/${c.key}` || pathname === `/cep/${c.key}`,
        children: c.site_url
          ? undefined
          : [
              { id: `${c.key}-execom`, label: `${c.short} ExeCom`, to: `/execom/${c.key}`, active: pathname === `/execom/${c.key}` },
              { id: `${c.key}-cep`, label: `${c.short} Calendar`, to: `/cep/${c.key}`, active: pathname === `/cep/${c.key}` },
            ],
      };
    });

    const workspace: ShellNavItem[] = user
      ? [
          { id: "dashboard", label: "Dashboard", icon: <LayoutDashboard className="h-4 w-4" />, to: "/dashboard", active: pathname === "/dashboard" },
          ...(isAdmin || isCoAdmin
            ? [{ id: "admin", label: isAdmin ? "Admin Panel" : "Co-admin Panel", icon: <ShieldCheck className="h-4 w-4" />, to: "/admin", active: pathname === "/admin" }]
            : []),
          { id: "new-event", label: "Create Event", icon: <Plus className="h-4 w-4" />, to: "/events/new", active: pathname === "/events/new" },
          { id: "profile", label: "Profile", icon: <UserCircle2 className="h-4 w-4" />, to: "/profile", active: pathname === "/profile" },
        ]
      : [
          { id: "login", label: "Sign In", icon: <Users className="h-4 w-4" />, to: "/auth", active: pathname === "/auth" },
        ];

    return [
      { label: "Discover", items: discover },
      { label: "Communities", items: communities },
      { label: "Workspace", items: workspace },
    ];
  }, [pathname, user, isAdmin, isCoAdmin]);

  const groups = customGroups ?? defaultGroups;

  const searchResults: SearchResult[] = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const pages: SearchResult[] = [
      { id: "p-home", title: "Home", subtitle: "IEprn Portal", to: "/", kind: "page" },
      { id: "p-events", title: "Past & Campus Events", subtitle: "Browse all events", to: "/past-events", kind: "page" },
      { id: "p-gallery", title: "Gallery", subtitle: "Event photographs", to: "/gallery", kind: "page" },
      { id: "p-trust", title: "Trust & Security", subtitle: "Privacy and controls", to: "/trust", kind: "page" },
      ...(user
        ? [
            { id: "p-dash", title: "Dashboard", subtitle: "Workspace, duty leave & certificates", to: "/dashboard", kind: "page" as const },
            { id: "p-profile", title: "Profile", subtitle: "Update personal details", to: "/profile", kind: "page" as const },
          ]
        : []),
      ...(isAdmin || isCoAdmin
        ? [{ id: "p-admin", title: "Admin Panel", subtitle: "Manage events, members & settings", to: "/admin", kind: "page" as const }]
        : []),
    ];
    const comms: SearchResult[] = COMMUNITY_LIST.map((c) => ({
      id: `c-${c.key}`,
      title: `${c.short} — ${c.name}`,
      subtitle: "ExeCom & Calendar",
      to: `/execom/${c.key}`,
      kind: "community",
    }));
    const evs: SearchResult[] = searchEvents.map((e) => ({
      id: `e-${e.id}`,
      title: e.name,
      subtitle: e.community,
      to: `/events/${e.slug || e.id}`,
      kind: "event",
    }));

    const all = [...pages, ...comms, ...evs];
    if (!q) return all.slice(0, 7);
    return all
      .filter((item) => item.title.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q))
      .slice(0, 8);
  }, [searchQuery, searchEvents, user, isAdmin, isCoAdmin]);

  const displayName =
    profileInfo?.full_name ||
    (user?.user_metadata as any)?.full_name ||
    user?.email?.split("@")[0] ||
    "Account";
  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((s: string) => s.charAt(0).toUpperCase())
    .join("");

  const renderNavBody = (isMobileDrawer = false) => {
    const isNarrow = !isMobileDrawer && collapsed;
    return (
      <div className="flex h-full flex-col">
        {/* Brand Row */}
        <div
          className={`flex h-14 sm:h-16 shrink-0 items-center border-b border-[hsl(var(--sidebar-border))] ${
            isNarrow ? "justify-center px-2" : "justify-between px-4"
          }`}
        >
          <Link
            to="/"
            className={`flex items-center gap-2.5 min-w-0 ${isNarrow ? "justify-center" : ""}`}
            title="IEprn Home"
          >
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground shadow-sm">
              <Layers className="h-4 w-4" />
            </div>
            {!isNarrow && (
              <div className="min-w-0 leading-tight">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold tracking-tight text-foreground">
                    IE<span className="text-primary">prn</span>
                  </span>
                  <span className="rounded border border-border bg-secondary px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
                    CEP
                  </span>
                </div>
                {sectionLabel && (
                  <div className="truncate text-[10px] font-medium text-muted-foreground">
                    {sectionLabel}
                  </div>
                )}
              </div>
            )}
          </Link>
          {isMobileDrawer && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-3 space-y-3">
          {groups.map((group) => (
            <div key={group.label} className="space-y-1">
              {!isNarrow && group.label && (
                <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                  {group.label}
                </div>
              )}
              {group.items.map((item) => {
                const hasChildren = Boolean(item.children && item.children.length > 0);
                const hasActiveChild = hasChildren && item.children!.some((c) => c.active);
                const isActive = item.active ?? (activeId ? activeId === item.id || hasActiveChild : hasActiveChild);
                const isGroupOpen =
                  expandedGroupId !== undefined ? expandedGroupId === item.id : hasActiveChild;

                const baseClasses = `group flex w-full items-center gap-2.5 rounded-lg text-[13px] font-medium transition-colors ${
                  isNarrow ? "justify-center px-0 py-2.5" : "px-2.5 py-2"
                } ${
                  isActive
                    ? "bg-[hsl(var(--sidebar-accent))] text-[hsl(var(--sidebar-accent-foreground))] font-semibold"
                    : "text-[hsl(var(--sidebar-foreground))] hover:bg-secondary/80 hover:text-foreground"
                }`;

                const inner = (
                  <>
                    <span className="shrink-0 flex items-center justify-center">{item.icon}</span>
                    {!isNarrow && (
                      <>
                        <span className="flex-1 truncate text-left">{item.label}</span>
                        {item.href && <ExternalLink className="h-3 w-3 opacity-50 shrink-0" />}
                        {item.badge !== undefined && (
                          <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary tabular-nums">
                            {item.badge}
                          </span>
                        )}
                        {hasChildren &&
                          (isGroupOpen ? (
                            <ChevronDown className="h-3.5 w-3.5 opacity-60 shrink-0" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5 opacity-60 shrink-0" />
                          ))}
                      </>
                    )}
                  </>
                );

                return (
                  <div key={item.id}>
                    {item.href ? (
                      <a
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={isNarrow ? item.label : undefined}
                        className={baseClasses}
                      >
                        {inner}
                      </a>
                    ) : (
                      <button
                        type="button"
                        title={isNarrow ? item.label : undefined}
                        onClick={() => {
                          if (hasChildren && !isNarrow) {
                            setExpandedGroupId(isGroupOpen ? null : item.id);
                            if (item.onClick && !item.to) item.onClick();
                            return;
                          }
                          if (item.onClick) {
                            item.onClick();
                          } else if (item.to) {
                            navigate(item.to);
                          }
                          if (isMobileDrawer) setMobileOpen(false);
                        }}
                        className={baseClasses}
                      >
                        {inner}
                      </button>
                    )}

                    {!isNarrow && hasChildren && isGroupOpen && (
                      <div className="mt-0.5 ml-5 space-y-0.5 border-l border-[hsl(var(--sidebar-border))] pl-2.5">
                        {item.children!.map((sub) => (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => {
                              if (sub.onClick) sub.onClick();
                              else if (sub.to) navigate(sub.to);
                              if (isMobileDrawer) setMobileOpen(false);
                            }}
                            className={`flex w-full items-center justify-between gap-2 truncate rounded-md px-2 py-1.5 text-left text-xs transition-colors ${
                              sub.active
                                ? "bg-[hsl(var(--sidebar-accent))] text-[hsl(var(--sidebar-accent-foreground))] font-semibold"
                                : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
                            }`}
                          >
                            {sub.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Bottom Account / Auth Footer */}
        <div className="shrink-0 border-t border-[hsl(var(--sidebar-border))] p-3">
          {user ? (
            <Link
              to="/profile"
              title={isNarrow ? `${displayName} (${user.email ?? ""})` : undefined}
              className={`flex items-center gap-2.5 rounded-lg p-1.5 hover:bg-secondary/80 transition-colors ${
                isNarrow ? "justify-center" : ""
              }`}
            >
              <div className="relative shrink-0">
                {profileInfo?.photo_url ? (
                  <img
                    src={profileInfo.photo_url}
                    alt={displayName}
                    className="h-8 w-8 rounded-full object-cover border border-border"
                  />
                ) : (
                  <div className="grid h-8 w-8 place-items-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
                    {initials || "U"}
                  </div>
                )}
                <span
                  title="Online"
                  className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-[hsl(var(--sidebar-background))] bg-emerald-500"
                />
              </div>
              {!isNarrow && (
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-foreground">{displayName}</div>
                  {user.email && (
                    <div className="truncate text-[11px] text-muted-foreground">{user.email}</div>
                  )}
                </div>
              )}
            </Link>
          ) : (
            <Button
              asChild
              size="sm"
              className={`w-full ${isNarrow ? "px-0" : ""}`}
            >
              <Link to="/auth" title="Sign in">
                {isNarrow ? <Users className="h-4 w-4" /> : "Sign in to IEprn"}
              </Link>
            </Button>
          )}
        </div>
      </div>
    );
  };

  if (hideSidebar) {
    return (
      <div className="flex min-h-screen flex-col">
        <AnimatedBackground />
        <Navbar />
        <main className="flex-1 min-w-0 overflow-x-clip">{children}</main>
        {!hideFooter && <Footer />}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full min-w-0">
      <AnimatedBackground />

      {/* Desktop/Tablet Persistent Left Sidebar (auto-expand on hover, auto-collapse on leave) */}
      <aside
        aria-label="Primary sidebar"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className={`hidden lg:flex sticky top-0 h-screen shrink-0 flex-col border-r border-[hsl(var(--sidebar-border))] bg-[hsl(var(--sidebar-background))] transition-[width] duration-200 ease-out z-30 ${
          collapsed ? "w-[72px]" : "w-[252px]"
        }`}
      >
        {renderNavBody(false)}
      </aside>

      {/* Mobile/Tablet Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-[268px] max-w-[85vw] flex-col border-r border-[hsl(var(--sidebar-border))] bg-[hsl(var(--sidebar-background))] shadow-xl">
            {renderNavBody(true)}
          </aside>
        </div>
      )}

      {/* Right Column: Topbar + Main Content + Footer */}
      <div className="flex flex-1 min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border bg-background/95 px-4 sm:px-6 lg:px-7 backdrop-blur-md">
          {/* Left: Drawer trigger / Collapse toggle + Brand (mobile) + Search */}
          <div className="flex flex-1 items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="grid lg:hidden h-9 w-9 shrink-0 place-items-center rounded-lg border border-border bg-card text-foreground hover:bg-secondary transition-colors"
            >
              <Menu className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setPinnedOpen((p) => !p)}
              aria-label={pinnedOpen ? "Enable auto-collapse sidebar" : "Pin sidebar open"}
              title={pinnedOpen ? "Unpin (auto-collapse on mouse leave)" : "Pin sidebar open"}
              className="hidden lg:grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-transparent text-muted-foreground hover:border-border hover:bg-card hover:text-foreground transition-colors"
            >
              {pinnedOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
            </button>

            {/* Mobile/Tablet prominent brand lockup */}
            <Link to="/" className="flex lg:hidden items-center gap-2 shrink-0">
              <div className="grid h-8 w-8 place-items-center rounded-lg bg-primary text-primary-foreground shadow-sm">
                <Layers className="h-4 w-4" />
              </div>
              <div className="flex items-center gap-1.5 leading-none">
                <span className="text-[16px] font-bold tracking-tight text-foreground">
                  IE<span className="text-primary">prn</span>
                </span>
                <span className="hidden sm:inline-flex rounded border border-border bg-secondary px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
                  CEP
                </span>
              </div>
            </Link>

            {!hideSearch && (
              <div ref={searchWrapRef} className="relative hidden sm:block flex-1 max-w-sm xl:max-w-xs min-w-0">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  value={searchQuery}
                  onFocus={() => setSearchOpen(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchOpen(true);
                  }}
                  placeholder="Search events, clubs, pages..."
                  className="h-9 w-full rounded-lg border border-border bg-card pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground transition-colors focus:border-primary/50 focus:outline-none focus:ring-2 focus:ring-primary/15"
                />
                {searchOpen && (
                  <div className="absolute left-0 right-0 top-11 z-40 rounded-xl border border-border bg-popover p-1.5 shadow-elevated">
                    {searchResults.length === 0 ? (
                      <div className="px-3 py-4 text-center text-xs text-muted-foreground">
                        No matching pages or events.
                      </div>
                    ) : (
                      searchResults.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => {
                            navigate(r.to);
                            setSearchOpen(false);
                            setSearchQuery("");
                          }}
                          className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left hover:bg-secondary transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-xs font-medium text-foreground">{r.title}</div>
                            <div className="truncate text-[11px] text-muted-foreground">{r.subtitle}</div>
                          </div>
                          <span className="shrink-0 rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium capitalize text-muted-foreground">
                            {r.kind}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Subtle horizontal quick links on wide desktops */}
            <nav aria-label="Quick links" className="hidden xl:flex items-center gap-1 pl-2 ml-1 border-l border-border/80">
              {[
                { label: "Home", to: "/", active: pathname === "/" },
                { label: "Events", to: "/past-events", active: pathname === "/past-events" || pathname.startsWith("/events/") },
                { label: "Gallery", to: "/gallery", active: pathname === "/gallery" },
                ...(user ? [{ label: "Dashboard", to: "/dashboard", active: pathname === "/dashboard" }] : []),
                ...(user && (isAdmin || isCoAdmin)
                  ? [{ label: isAdmin ? "Admin" : "Co-admin", to: "/admin", active: pathname === "/admin" }]
                  : []),
              ].map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  className={`rounded-lg px-2.5 py-1.5 text-[13px] whitespace-nowrap transition-colors ${
                    link.active
                      ? "bg-primary/10 text-primary font-semibold"
                      : "text-muted-foreground font-medium hover:bg-secondary/80 hover:text-foreground"
                  }`}
                >
                  {link.label}
                </Link>
              ))}
            </nav>
          </div>

          {/* Right: Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              title={theme === "dark" ? "Light mode" : "Dark mode"}
              className="h-9 w-9 p-0 rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.open("https://median.co/share/dywonxr#apk", "_blank")}
              className="hidden sm:inline-flex h-9 rounded-lg px-3 text-xs font-medium border-border bg-card hover:bg-secondary"
            >
              <Download className="h-3.5 w-3.5 mr-1.5 text-muted-foreground" />
              App
            </Button>

            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label="Account menu"
                    className="flex h-9 items-center gap-2 rounded-lg border border-border bg-card pl-1.5 pr-2.5 hover:bg-secondary transition-colors"
                  >
                    {profileInfo?.photo_url ? (
                      <img
                        src={profileInfo.photo_url}
                        alt={displayName}
                        className="h-6 w-6 rounded-full object-cover border border-border"
                      />
                    ) : (
                      <div className="grid h-6 w-6 place-items-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                        {initials || "U"}
                      </div>
                    )}
                    <span className="hidden md:inline max-w-[120px] truncate text-xs font-semibold text-foreground">
                      {displayName}
                    </span>
                    <ChevronDown className="hidden md:inline h-3.5 w-3.5 text-muted-foreground" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56 bg-popover border-border shadow-elevated">
                  <DropdownMenuLabel className="font-normal">
                    <div className="truncate text-xs font-semibold text-foreground">{displayName}</div>
                    {user.email && <div className="mt-0.5 truncate text-[11px] text-muted-foreground">{user.email}</div>}
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => navigate("/dashboard")}>
                    <LayoutDashboard className="mr-2 h-4 w-4 text-muted-foreground" />
                    Dashboard
                  </DropdownMenuItem>
                  {(isAdmin || isCoAdmin) && (
                    <DropdownMenuItem onClick={() => navigate("/admin")}>
                      <ShieldCheck className="mr-2 h-4 w-4 text-muted-foreground" />
                      {isAdmin ? "Admin Panel" : "Co-admin Panel"}
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={() => navigate("/profile")}>
                    <UserCircle2 className="mr-2 h-4 w-4 text-muted-foreground" />
                    Profile
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => navigate("/trust")}>
                    <Lock className="mr-2 h-4 w-4 text-muted-foreground" />
                    Trust &amp; Security
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-destructive focus:text-destructive"
                    onClick={async () => {
                      await signOut();
                      navigate("/");
                    }}
                  >
                    <LogOut className="mr-2 h-4 w-4" />
                    Logout
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <div className="flex items-center gap-1.5">
                <Button variant="ghost" size="sm" className="h-9 rounded-lg px-3 text-xs font-medium" onClick={() => navigate("/auth")}>
                  Login
                </Button>
                <Button size="sm" className="h-9 rounded-lg px-3.5 text-xs font-semibold" onClick={() => navigate("/auth?mode=signup")}>
                  Get started
                </Button>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 min-w-0 overflow-x-clip">{children}</main>

        {!hideFooter && <Footer />}
      </div>
    </div>
  );
};
