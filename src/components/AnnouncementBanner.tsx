import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Megaphone, AlertTriangle, Sparkles, X } from "lucide-react";

type Announcement = { id: string; title: string; message: string; type: string };

export const AnnouncementBanner = () => {
  const [items, setItems] = useState<Announcement[]>([]);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());

  useEffect(() => {
    supabase
      .from("announcements")
      .select("id, title, message, type")
      .eq("active", true)
      .order("created_at", { ascending: false })
      .limit(3)
      .then(({ data }) => setItems(data ?? []));
  }, []);

  const visible = items.filter((i) => !dismissed.has(i.id));
  if (visible.length === 0) return null;

  const styles: Record<string, { wrap: string; iconWrap: string; icon: any; iconColor: string }> = {
    urgent: {
      wrap: "border-destructive/30 bg-red-50/90",
      iconWrap: "bg-destructive/10 text-destructive",
      icon: AlertTriangle,
      iconColor: "text-destructive",
    },
    recruitment: {
      wrap: "border-gold/35 bg-amber-50/90",
      iconWrap: "bg-gold/15 text-gold",
      icon: Sparkles,
      iconColor: "text-gold",
    },
    notice: {
      wrap: "border-primary/25 bg-emerald-50/80",
      iconWrap: "bg-primary/10 text-primary",
      icon: Megaphone,
      iconColor: "text-primary",
    },
  };

  return (
    <div className="container pt-4 space-y-2.5">
      {visible.map((a) => {
        const s = styles[a.type] ?? styles.notice;
        const Icon = s.icon;
        return (
          <div key={a.id} className={`rounded-xl px-4 py-3 border shadow-sm ${s.wrap} flex items-start gap-3`}>
            <div className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${s.iconWrap}`}>
              <Icon className={`h-4 w-4 ${s.iconColor}`} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-foreground">{a.title}</div>
              <div className="text-xs sm:text-sm text-muted-foreground mt-0.5 whitespace-pre-wrap">{a.message}</div>
            </div>
            <button
              onClick={() => setDismissed(new Set([...dismissed, a.id]))}
              className="rounded-md p-1 text-muted-foreground hover:bg-black/5 hover:text-foreground transition-smooth"
              aria-label="Dismiss"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
