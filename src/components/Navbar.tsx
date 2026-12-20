import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Layers,
  LogOut,
  LayoutDashboard,
  ShieldCheck,
  Image as ImageIcon,
  UserCircle2,
  Home,
  Menu as MenuIcon,
  Users,
  Lock,
  Download,
  Calendar,
  ChevronDown,
} from "lucide-react";

export const Navbar = () => {
  const { user, isAdmin, isCoAdmin, signOut } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [profile, setProfile] = useState<{ full_name?: string | null; photo_url?: string | null } | null>(null);

  useEffect(() => {
    if (!user) {
      setProfile(null);
      return;
    }
    supabase
      .from("profiles")
      .select("full_name, photo_url")
      .eq("user_id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) setProfile(data);
      });
  }, [user]);

  const showCoAdminItem = isCoAdmin && !isAdmin;
  const displayName =
    profile?.full_name ||
    (user?.user_metadata as any)?.full_name ||
    user?.email?.split("@")[0] ||
    "Account";
  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((s: string) => s.charAt(0).toUpperCase())
    .join("");

  const isActive = (target: string) => {
    if (target === "/") return pathname === "/";
    if (target === "/past-events") return pathname === "/past-events" || pathname.startsWith("/events/");
    return pathname === target || pathname.startsWith(`${target}/`);
  };

  const navLinkClass = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] transition-colors whitespace-nowrap ${
      active
        ? "bg-primary/10 text-primary font-semibold"
        : "text-muted-foreground font-medium hover:bg-secondary/80 hover:text-foreground"
    }`;

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Brand Lockup */}
        <Link to="/" className="flex items-center gap-3 shrink-0 group">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-primary-foreground shadow-sm">
            <Layers className="h-[18px] w-[18px]" />
          </div>
          <div className="flex flex-col leading-none">
            <div className="flex items-center gap-2">
              <span className="text-[17px] font-bold tracking-tight text-foreground">
                IE<span className="text-primary">prn</span>
              </span>
              <span className="hidden sm:inline-flex items-center rounded-md border border-border bg-secondary px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                CEP
              </span>
            </div>
            <span className="hidden lg:block mt-1 text-[11px] font-medium text-muted-foreground">
              College of Engineering Perumon
            </span>
          </div>
        </Link>

        {/* Center Horizontal Navigation (Desktop) */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1">
          <Link to="/" className={navLinkClass(isActive("/"))}>
            <Home className="h-3.5 w-3.5" />
            Home
          </Link>
          <Link to="/past-events" className={navLinkClass(isActive("/past-events"))}>
            <Calendar className="h-3.5 w-3.5" />
            Events
          </Link>
          <Link to="/gallery" className={navLinkClass(isActive("/gallery"))}>
            <ImageIcon className="h-3.5 w-3.5" />
            Gallery
          </Link>
          {user && (
            <Link to="/dashboard" className={navLinkClass(isActive("/dashboard"))}>
              <LayoutDashboard className="h-3.5 w-3.5" />
              Dashboard
            </Link>
          )}
          {user && showCoAdminItem && (
            <Link to="/admin" className={navLinkClass(isActive("/admin"))}>
              <Users className="h-3.5 w-3.5" />
              Co-admin
            </Link>
          )}
          {user && isAdmin && (
            <Link to="/admin" className={navLinkClass(isActive("/admin"))}>
              <ShieldCheck className="h-3.5 w-3.5" />
              Admin
            </Link>
          )}
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.open("https://median.co/share/dywonxr#apk", "_blank")}
            className="hidden sm:inline-flex h-9 rounded-lg border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-secondary"
          >
            <Download className="h-3.5 w-3.5 mr-1.5 text-muted-foreground" />
            App
          </Button>

          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="User menu"
                  className="hidden md:inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-card pl-1.5 pr-2.5 text-left transition-colors hover:bg-secondary"
                >
                  {profile?.photo_url ? (
                    <img
                      src={profile.photo_url}
                      alt={displayName}
                      className="h-6 w-6 rounded-full object-cover border border-border"
                    />
                  ) : (
                    <div className="grid h-6 w-6 place-items-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                      {initials || "U"}
                    </div>
                  )}
                  <span className="max-w-[120px] truncate text-xs font-semibold text-foreground">
                    {displayName}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 bg-popover border-border shadow-elevated">
                <DropdownMenuLabel className="font-normal">
                  <div className="truncate text-xs font-semibold text-foreground">{displayName}</div>
                  {user.email && (
                    <div className="mt-0.5 truncate text-[11px] text-muted-foreground">{user.email}</div>
                  )}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate("/dashboard")}>
                  <LayoutDashboard className="mr-2 h-4 w-4 text-muted-foreground" />
                  Dashboard
                </DropdownMenuItem>
                {showCoAdminItem && (
                  <DropdownMenuItem onClick={() => navigate("/admin")}>
                    <Users className="mr-2 h-4 w-4 text-muted-foreground" />
                    Co-admin panel
                  </DropdownMenuItem>
                )}
                {isAdmin && (
                  <DropdownMenuItem onClick={() => navigate("/admin")}>
                    <ShieldCheck className="mr-2 h-4 w-4 text-muted-foreground" />
                    Admin panel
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
              <Button
                variant="ghost"
                size="sm"
                className="h-9 rounded-lg px-3 text-xs font-medium text-foreground"
                onClick={() => navigate("/auth")}
              >
                Login
              </Button>
              <Button
                size="sm"
                className="h-9 rounded-lg px-3.5 text-xs font-semibold"
                onClick={() => navigate("/auth?mode=signup")}
              >
                Get started
              </Button>
            </div>
          )}

          {/* Mobile & Tablet Menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                aria-label="Open menu"
                className="md:hidden h-9 w-9 p-0 rounded-lg border-border bg-card text-foreground"
              >
                <MenuIcon className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>

            <DropdownMenuContent align="end" className="w-60 bg-popover border-border shadow-elevated">
              <DropdownMenuLabel className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Navigate
              </DropdownMenuLabel>

              <DropdownMenuItem onClick={() => navigate("/")}>
                <Home className="h-4 w-4 mr-2 text-muted-foreground" />
                Home
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate("/past-events")}>
                <Calendar className="h-4 w-4 mr-2 text-muted-foreground" />
                Events
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate("/gallery")}>
                <ImageIcon className="h-4 w-4 mr-2 text-muted-foreground" />
                Gallery
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => window.open("https://median.co/share/dywonxr#apk", "_blank")}>
                <Download className="h-4 w-4 mr-2 text-muted-foreground" />
                Download App
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate("/trust")}>
                <Lock className="h-4 w-4 mr-2 text-muted-foreground" />
                Trust &amp; Security
              </DropdownMenuItem>

              {user && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="font-normal">
                    <div className="truncate text-xs font-semibold text-foreground">{displayName}</div>
                    {user.email && (
                      <div className="truncate text-[11px] text-muted-foreground">{user.email}</div>
                    )}
                  </DropdownMenuLabel>
                  <DropdownMenuItem onClick={() => navigate("/dashboard")}>
                    <LayoutDashboard className="h-4 w-4 mr-2 text-muted-foreground" />
                    Dashboard
                  </DropdownMenuItem>
                  {showCoAdminItem && (
                    <DropdownMenuItem onClick={() => navigate("/admin")}>
                      <Users className="h-4 w-4 mr-2 text-muted-foreground" />
                      Co-admin panel
                    </DropdownMenuItem>
                  )}
                  {isAdmin && (
                    <DropdownMenuItem onClick={() => navigate("/admin")}>
                      <ShieldCheck className="h-4 w-4 mr-2 text-muted-foreground" />
                      Admin panel
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={() => navigate("/profile")}>
                    <UserCircle2 className="h-4 w-4 mr-2 text-muted-foreground" />
                    Profile
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-destructive focus:text-destructive"
                    onClick={async () => {
                      await signOut();
                      navigate("/");
                    }}
                  >
                    <LogOut className="h-4 w-4 mr-2" />
                    Logout
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
};
