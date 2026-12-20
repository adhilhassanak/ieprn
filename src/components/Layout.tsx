import { ReactNode } from "react";
import { AppShell, type ShellNavGroup } from "./AppShell";

export const Layout = ({
  children,
  sidebarGroups,
  sidebarActiveId,
  sectionLabel,
  hideFooter,
  hideSidebar,
}: {
  children: ReactNode;
  sidebarGroups?: ShellNavGroup[];
  sidebarActiveId?: string;
  sectionLabel?: string;
  hideFooter?: boolean;
  hideSidebar?: boolean;
}) => (
  <AppShell
    customGroups={sidebarGroups}
    activeId={sidebarActiveId}
    sectionLabel={sectionLabel}
    hideFooter={hideFooter}
    hideSidebar={hideSidebar}
  >
    {children}
  </AppShell>
);
