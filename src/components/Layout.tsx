import { ReactNode } from "react";
import { AppShell, type ShellNavGroup } from "./AppShell";

export const Layout = ({
  children,
  sidebarGroups,
  sidebarActiveId,
  sectionLabel,
  hideFooter,
}: {
  children: ReactNode;
  sidebarGroups?: ShellNavGroup[];
  sidebarActiveId?: string;
  sectionLabel?: string;
  hideFooter?: boolean;
}) => (
  <AppShell
    customGroups={sidebarGroups}
    activeId={sidebarActiveId}
    sectionLabel={sectionLabel}
    hideFooter={hideFooter}
  >
    {children}
  </AppShell>
);
