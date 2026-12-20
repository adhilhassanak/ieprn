import { useState, type ReactNode } from "react";
import { Menu, ChevronDown, ChevronRight } from "lucide-react";

export interface SidebarNavItem {
  id: string;
  label: string;
  icon: ReactNode;
  badge?: string | number;
  children?: Array<{ id: string; label: string; onClick: () => void; active?: boolean }>;
  onClick: () => void;
}

interface SidebarNavProps {
  title?: string;
  logo?: ReactNode;
  items: SidebarNavItem[];
  activeId: string;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onHoverChange?: (hovered: boolean) => void;
  user: {
    name: string;
    email?: string | null;
    photoUrl?: string | null;
  };
}

export const SidebarNav = ({
  title = "IEprn",
  logo,
  items,
  activeId,
  collapsed,
  onToggleCollapse,
  onHoverChange,
  user,
}: SidebarNavProps) => {
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  const initials = (user.name || "U")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s.charAt(0).toUpperCase())
    .join("");

  return (
    <aside
      onMouseEnter={() => onHoverChange?.(true)}
      onMouseLeave={() => onHoverChange?.(false)}
      className={`hidden md:flex sticky top-14 sm:top-16 h-[calc(100vh-3.5rem)] sm:h-[calc(100vh-4rem)] shrink-0 z-30 flex-col border-r border-slate-200 bg-white text-slate-700 transition-[width] duration-300 ease-in-out dark:border-slate-700/60 dark:bg-[#292C3D] dark:text-slate-200 ${
        collapsed ? "w-[80px]" : "w-[260px]"
      }`}
    >
      {/* Top Header + Hamburger Toggle */}
      <div className="flex h-14 items-center justify-between border-b border-slate-100 px-4 dark:border-slate-700/50">
        {!collapsed && (
          <div className="flex items-center gap-2.5 min-w-0">
            {logo}
            <span className="truncate text-sm font-bold tracking-tight text-slate-900 dark:text-white">
              {title}
            </span>
          </div>
        )}
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white transition-colors ${
            collapsed ? "mx-auto" : ""
          }`}
        >
          <Menu className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation Items */}
      <nav className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-3 space-y-1">
        {items.map((item) => {
          const hasChildren = Boolean(item.children && item.children.length > 0);
          const hasActiveChild = hasChildren && item.children!.some((sub) => sub.active);
          const isActive = activeId === item.id || hasActiveChild;
          const isGroupOpen = openGroups[item.id] ?? hasActiveChild;

          return (
            <div key={item.id}>
              <button
                type="button"
                title={collapsed ? item.label : undefined}
                onClick={() => {
                  if (hasChildren && !collapsed) {
                    setOpenGroups((p) => ({ ...p, [item.id]: !isGroupOpen }));
                  }
                  item.onClick();
                }}
                className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors ${
                  collapsed ? "justify-center px-0" : ""
                } ${
                  isActive
                    ? "bg-blue-50 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                }`}
              >
                <span className="shrink-0">{item.icon}</span>
                {!collapsed && (
                  <>
                    <span className="flex-1 truncate text-left">{item.label}</span>
                    {item.badge !== undefined && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                        {item.badge}
                      </span>
                    )}
                    {hasChildren &&
                      (isGroupOpen ? (
                        <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 opacity-60" />
                      ))}
                  </>
                )}
              </button>

              {!collapsed && hasChildren && isGroupOpen && (
                <div className="mt-1 ml-7 space-y-0.5 border-l border-slate-200 pl-3 dark:border-slate-700">
                  {item.children!.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={sub.onClick}
                      className={`block w-full truncate rounded-lg px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors ${
                        sub.active
                          ? "text-blue-600 bg-blue-50/70 dark:text-blue-400 dark:bg-blue-500/15"
                          : "text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-white/5"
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
      </nav>

      {/* Fixed Bottom Profile Section */}
      <div className="border-t border-slate-100 p-3 dark:border-slate-700/50">
        <div
          title={collapsed ? `${user.name}${user.email ? ` (${user.email})` : ""}` : undefined}
          className={`flex items-center gap-3 rounded-xl p-2 ${
            collapsed ? "justify-center" : ""
          }`}
        >
          <div className="relative shrink-0">
            {user.photoUrl ? (
              <img
                src={user.photoUrl}
                alt={user.name}
                className="h-9 w-9 rounded-full object-cover border border-slate-200 dark:border-slate-600"
              />
            ) : (
              <div className="grid h-9 w-9 place-items-center rounded-full bg-blue-600 text-xs font-bold text-white">
                {initials || "U"}
              </div>
            )}
            <span
              title="Online"
              className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500 dark:border-[#292C3D]"
            />
          </div>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                {user.name}
              </div>
              {user.email && (
                <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {user.email}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
