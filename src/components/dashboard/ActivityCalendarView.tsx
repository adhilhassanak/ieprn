import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { CalendarDays, MessageCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";

type Entry = {
  id: string;
  community: string;
  event_name: string;
  event_date: string;
  coordinators?: string[];
  volunteers?: string[];
  know_more_link?: string;
  button_text?: string;
  whatsapp_group_link?: string;
};

const norm = (s: string) => s.trim().toLowerCase();

export const ActivityCalendarView = () => {
  const [items, setItems] = useState<(Entry & { myRole: string })[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setLoading(false);
        return;
      }

      const [{ data: profile }, { data: regs }, { data: rows }] = await Promise.all([
        supabase.from("profiles").select("full_name").eq("user_id", user.id).maybeSingle(),
        supabase.from("registrations").select("full_name").eq("user_id", user.id),
        (supabase as any)
          .from("activity_calendar")
          .select(`
            id,
            community,
            event_name,
            event_date,
            coordinators,
            volunteers,
            know_more_link,
            button_text,
            whatsapp_group_link
          `)
          .order("event_date", { ascending: true }),
      ]);

      const myNames = new Set(
        [profile?.full_name, ...((regs ?? []) as any[]).map((r) => r.full_name)]
          .filter(Boolean)
          .map((n: string) => norm(n))
      );

      const mine = ((rows ?? []) as Entry[])
        .map((e) => {
          const isCoord = (e.coordinators ?? []).some((c) => myNames.has(norm(c)));
          const isVol = (e.volunteers ?? []).some((c) => myNames.has(norm(c)));
          const myRole = isCoord && isVol ? "Coordinator & Volunteer" : isCoord ? "Coordinator" : isVol ? "Volunteer" : "";
          return { ...e, myRole };
        })
        .filter((e) => e.myRole);

      setItems(mine);
      setLoading(false);
    })();
  }, []);

  const today = useMemo(() => {
    const t = new Date();
    t.setHours(0, 0, 0, 0);
    return t;
  }, []);

  if (loading) return null;

  const upcoming = items.filter((e) => new Date(e.event_date) >= today);
  const expired = items
    .filter((e) => new Date(e.event_date) < today)
    .sort((a, b) => +new Date(b.event_date) - +new Date(a.event_date));

  const renderTable = (rows: typeof items, expiredRows = false) => (
    <div className={`rounded-2xl border border-border bg-card shadow-sm overflow-x-auto ${expiredRows ? "opacity-75" : ""}`}>
      <table className="w-full text-sm min-w-[760px]">
        <thead className="bg-secondary/60 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground border-b border-border">
          <tr>
            <th className="px-4 py-3">Community</th>
            <th className="px-4 py-3">Event Name</th>
            <th className="px-4 py-3">Event Date</th>
            <th className="px-4 py-3">Your Role</th>
            <th className="px-4 py-3">Coordinators</th>
            <th className="px-4 py-3">Volunteers</th>
            <th className="px-4 py-3">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {rows.map((e) => (
            <tr key={e.id} className="align-top hover:bg-secondary/25 transition-smooth">
              <td className="px-4 py-3">
                <Badge variant="outline" className="bg-secondary/60">{e.community}</Badge>
              </td>
              <td className="px-4 py-3 font-medium text-foreground">
                {e.event_name}
                {expiredRows && (
                  <Badge variant="secondary" className="ml-2 text-[10px]">Expired</Badge>
                )}
              </td>
              <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                {new Date(e.event_date).toLocaleDateString()}
              </td>
              <td className="px-4 py-3">
                <Badge className="bg-primary/10 text-primary border border-primary/20 text-[10px] hover:bg-primary/15">
                  {e.myRole}
                </Badge>
              </td>
              <td className="px-4 py-3">
                {e.coordinators?.length ? (
                  <div className="flex flex-wrap gap-1 max-w-[200px]">
                    {e.coordinators.map((n) => (
                      <Badge key={`${e.id}-c-${n}`} variant="secondary" className="text-[10px]">{n}</Badge>
                    ))}
                  </div>
                ) : <span className="text-muted-foreground">—</span>}
              </td>
              <td className="px-4 py-3">
                {e.volunteers?.length ? (
                  <div className="flex flex-wrap gap-1 max-w-[240px]">
                    {e.volunteers.map((n) => (
                      <Badge key={`${e.id}-v-${n}`} variant="outline" className="text-[10px] bg-secondary/60">{n}</Badge>
                    ))}
                  </div>
                ) : <span className="text-muted-foreground">—</span>}
              </td>
              <td className="px-4 py-3">
                <div className="flex flex-wrap gap-2">
                  {e.know_more_link && (
                    <a
                      href={e.know_more_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90 transition"
                    >
                      {e.button_text || "Know More"}
                    </a>
                  )}
                  {e.whatsapp_group_link && (
                    <a
                      href={e.whatsapp_group_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-border bg-secondary/60 px-3 py-1.5 text-xs font-medium text-foreground hover:border-primary/40 hover:text-primary transition"
                    >
                      <MessageCircle className="h-3 w-3" />
                      Join WhatsApp
                    </a>
                  )}
                  {!e.know_more_link && !e.whatsapp_group_link && (
                    <span className="text-muted-foreground">—</span>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <section className="border-t border-border/70 pt-8 space-y-4">
      <div className="flex items-center gap-2.5">
        <CalendarDays className="h-5 w-5 text-primary" />
        <div>
          <h2 className="text-xl font-bold text-foreground">My Coordinating Activities</h2>
          <p className="text-xs text-muted-foreground">Activity calendar assignments where you are listed as coordinator or volunteer.</p>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="glass rounded-2xl p-8 text-center text-sm text-muted-foreground">
          You are not assigned as a coordinator or volunteer for any activity yet.
        </div>
      ) : (
        <div className="space-y-4">
          {upcoming.length > 0 && renderTable(upcoming)}
          {expired.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Completed / Past</h3>
              {renderTable(expired, true)}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
