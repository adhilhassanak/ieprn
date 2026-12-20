import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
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
  Sparkles,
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
} from "lucide-react";

export const Navbar = () => {
  const { user, isAdmin, isCoAdmin, signOut } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const showCoAdminItem = isCoAdmin && !isAdmin;

  const navBtnClass = (active: boolean) =>
    active
      ? "bg-primary/10 text-primary font-semibold hover:bg-primary/15 hover:text-primary"
      : "text-muted-foreground hover:text-foreground hover:bg-secondary/70";

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/80 bg-background/90 backdrop-blur-md">
      <div className="container flex h-14 sm:h-16 items-center justify-between gap-2 sm:gap-4">
        {/* Brand */}
        <Link to="/" className="flex items-center gap-2 sm:gap-2.5 group shrink-0">
          <div className="grid h-8 w-8 sm:h-9 sm:w-9 place-items-center rounded-lg bg-gradient-emerald text-primary-foreground shadow-sm transition-smooth group-hover:scale-105">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-base font-bold tracking-tight text-foreground">
              IE<span className="text-primary">prn</span>
            </span>
            <span className="hidden sm:inline-block rounded-full border border-border bg-secondary/70 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
              CEP
            </span>
          </div>
        </Link>

        {/* Primary Desktop Nav */}
        <nav className="flex items-center gap-1.5">
          <div className="hidden md:flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              className={navBtnClass(pathname === "/")}
              onClick={() => navigate("/")}
            >
              <Home className="h-4 w-4" />
              Home
            </Button>

            <Button
              variant="ghost"
              size="sm"
              className={navBtnClass(pathname === "/past-events")}
              onClick={() => navigate("/past-events")}
            >
              <Calendar className="h-4 w-4" />
              Events
            </Button>

            <Button
              variant="ghost"
              size="sm"
              className={navBtnClass(pathname === "/gallery")}
              onClick={() => navigate("/gallery")}
            >
              <ImageIcon className="h-4 w-4" />
              Gallery
            </Button>

            {user && (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  className={navBtnClass(pathname === "/dashboard")}
                  onClick={() => navigate("/dashboard")}
                >
                  <LayoutDashboard className="h-4 w-4" />
                  Dashboard
                </Button>

                {showCoAdminItem && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className={navBtnClass(pathname === "/admin")}
                    onClick={() => navigate("/admin")}
                  >
                    <Users className="h-4 w-4" />
                    Co-admin
                  </Button>
                )}

                {isAdmin && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className={navBtnClass(pathname === "/admin")}
                    onClick={() => navigate("/admin")}
                  >
                    <ShieldCheck className="h-4 w-4" />
                    Admin
                  </Button>
                )}

                <Button
                  variant="ghost"
                  size="sm"
                  className={navBtnClass(pathname === "/profile")}
                  onClick={() => navigate("/profile")}
                >
                  <UserCircle2 className="h-4 w-4" />
                  Profile
                </Button>
              </>
            )}
          </div>

          <div className="hidden md:flex items-center gap-2 pl-2 ml-1 border-l border-border">
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.open("https://median.co/share/dywonxr#apk", "_blank")}
              className="border-border bg-white hover:bg-secondary/60 text-foreground"
            >
              <Download className="h-3.5 w-3.5" />
              App
            </Button>

            {user ? (
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                onClick={async () => {
                  await signOut();
                  navigate("/");
                }}
              >
                <LogOut className="h-4 w-4" />
                Logout
              </Button>
            ) : (
              <>
                <Button variant="ghost" size="sm" onClick={() => navigate("/auth")}>
                  Login
                </Button>
                <Button
                  size="sm"
                  onClick={() => navigate("/auth?mode=signup")}
                  className="bg-gradient-emerald text-primary-foreground shadow-sm hover:opacity-95"
                >
                  Get started
                </Button>
              </>
            )}
          </div>

          {/* Guest quick auth on mobile */}
          {!user && (
            <div className="flex md:hidden items-center gap-1">
              <Button variant="ghost" size="sm" className="h-8 px-2.5 text-xs" onClick={() => navigate("/auth")}>
                Login
              </Button>
              <Button
                size="sm"
                onClick={() => navigate("/auth?mode=signup")}
                className="h-8 px-3 text-xs bg-gradient-emerald text-primary-foreground"
              >
                Join
              </Button>
            </div>
          )}

          {/* Mobile Menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                aria-label="Open menu"
                className="md:hidden h-8 w-8 p-0 bg-card border-border text-foreground"
              >
                <MenuIcon className="h-4 w-4" />
                <span className="sr-only sm:not-sr-only">Menu</span>
              </Button>
            </DropdownMenuTrigger>

            <DropdownMenuContent align="end" className="w-56 bg-card border-border shadow-elevated">
              <DropdownMenuLabel className="text-xs uppercase tracking-wider text-muted-foreground">
                Navigate
              </DropdownMenuLabel>

              <DropdownMenuItem onClick={() => navigate("/")}>
                <Home className="h-4 w-4 mr-2 text-primary" />
                Home
              </DropdownMenuItem>

              <DropdownMenuItem onClick={() => navigate("/past-events")}>
                <Calendar className="h-4 w-4 mr-2 text-primary" />
                Past Events
              </DropdownMenuItem>

              <DropdownMenuItem onClick={() => navigate("/gallery")}>
                <ImageIcon className="h-4 w-4 mr-2 text-primary" />
                Gallery
              </DropdownMenuItem>

              <DropdownMenuItem onClick={() => window.open("https://median.co/share/dywonxr#apk", "_blank")}>
                <Download className="h-4 w-4 mr-2 text-primary" />
                Download App
              </DropdownMenuItem>

              <DropdownMenuItem onClick={() => navigate("/trust")}>
                <Lock className="h-4 w-4 mr-2 text-primary" />
                Trust &amp; Security
              </DropdownMenuItem>

              {user && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="text-xs uppercase tracking-wider text-muted-foreground">
                    Workspace
                  </DropdownMenuLabel>

                  <DropdownMenuItem onClick={() => navigate("/dashboard")}>
                    <LayoutDashboard className="h-4 w-4 mr-2 text-primary" />
                    Dashboard
                  </DropdownMenuItem>

                  {showCoAdminItem && (
                    <DropdownMenuItem onClick={() => navigate("/admin")}>
                      <Users className="h-4 w-4 mr-2 text-primary" />
                      Co-admin panel
                    </DropdownMenuItem>
                  )}

                  {isAdmin && (
                    <DropdownMenuItem onClick={() => navigate("/admin")}>
                      <ShieldCheck className="h-4 w-4 mr-2 text-primary" />
                      Admin panel
                    </DropdownMenuItem>
                  )}

                  <DropdownMenuItem onClick={() => navigate("/profile")}>
                    <UserCircle2 className="h-4 w-4 mr-2 text-primary" />
                    Profile update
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
        </nav>
      </div>
    </header>
  );
};
