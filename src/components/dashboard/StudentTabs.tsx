import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Calendar, CheckCircle2, XCircle, Send, ArrowRight, MapPin } from "lucide-react";
import { toast } from "@/hooks/use-toast";

type Event = {
  id: string;
  slug: string | null;
  name: string;
  community: string;
  event_date: string | null;
  venue: string | null;
  poster_url: string | null;
  status: string;
  collaborators?: string[] | null;
};

export const StudentTabs = () => {
  const { user } = useAuth();
  const [registered, setRegistered] = useState<Event[]>([]);
  const [presentIds, setPresentIds] = useState<Set<string>>(new Set());
  const [feedback, setFeedback] = useState("");
  const [pastEvents, setPastEvents] = useState<Event[]>([]);

  useEffect(() => {
    if (!user?.email) return;
    (async () => {
      const { data: parts } = await supabase
        .from("event_participants")
        .select("event_id, events(*)")
        .eq("gmail", user.email);
      const evs = (parts ?? []).map((p: any) => p.events).filter(Boolean) as Event[];
      setRegistered(evs);

      if (evs.length > 0) {
        const { data: att } = await supabase
          .from("attendance")
          .select("event_id, present")
          .eq("participant_gmail", user.email)
          .in("event_id", evs.map((e) => e.id));
        setPresentIds(new Set((att ?? []).filter((a) => a.present).map((a) => a.event_id)));
      }

      const { data: pe } = await supabase
        .from("events")
        .select("*")
        .in("status", ["published", "completed"])
        .lt("event_date", new Date().toISOString().slice(0, 10))
        .order("event_date", { ascending: false })
        .limit(50);
      setPastEvents((pe ?? []) as Event[]);
    })();
  }, [user]);

  const today = new Date().toISOString().slice(0, 10);
  const upcoming = useMemo(() => registered.filter((e) => !e.event_date || e.event_date >= today), [registered, today]);
  const participated = useMemo(() => registered.filter((e) => presentIds.has(e.id)), [registered, presentIds]);
  const missed = useMemo(
    () => registered.filter((e) => e.event_date && e.event_date < today && !presentIds.has(e.id)),
    [registered, presentIds, today],
  );

  const submitFeedback = async () => {
    if (!feedback.trim() || !user) return;
    const { error } = await (supabase as any).from("feedback").insert({
      user_id: user.id,
      user_name: user.user_metadata?.full_name ?? null,
      user_email: user.email ?? null,
      message: feedback.trim(),
    });
    if (error) return toast({ title: "Failed", description: error.message, variant: "destructive" });
    toast({ title: "Thanks for the feedback!" });
    setFeedback("");
  };

  return (
    <Tabs defaultValue="registered">
      <TabsList className="h-auto flex-wrap justify-start gap-1 rounded-xl border border-border bg-card p-1.5 shadow-sm">
        <TabsTrigger
          value="registered"
          className="rounded-lg px-3.5 py-2 text-xs font-medium data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
        >
          Registered ({upcoming.length})
        </TabsTrigger>
        <TabsTrigger
          value="participated"
          className="rounded-lg px-3.5 py-2 text-xs font-medium data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
        >
          Participated ({participated.length})
        </TabsTrigger>
        <TabsTrigger
          value="missed"
          className="rounded-lg px-3.5 py-2 text-xs font-medium data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
        >
          Missed ({missed.length})
        </TabsTrigger>
        <TabsTrigger
          value="feedback"
          className="rounded-lg px-3.5 py-2 text-xs font-medium data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
        >
          Feedback
        </TabsTrigger>
      </TabsList>

      <TabsContent value="registered" className="mt-4">
        <EventGrid events={upcoming} empty="You haven't registered for any upcoming events." />
      </TabsContent>
      <TabsContent value="participated" className="mt-4">
        <EventGrid events={participated} empty="No attended events yet." badge="present" />
      </TabsContent>
      <TabsContent value="missed" className="mt-4">
        <EventGrid events={missed} empty="No missed events." badge="missed" />
        {missed.length > 0 && pastEvents.length > 0 && (
          <p className="text-xs text-muted-foreground mt-3">Tip: explore past events you might&apos;ve enjoyed.</p>
        )}
      </TabsContent>
      <TabsContent value="feedback" className="mt-4">
        <div className="glass-card rounded-2xl p-6 max-w-xl">
          <h3 className="font-semibold text-foreground">Share your feedback</h3>
          <p className="text-xs text-muted-foreground mt-1">Tell admins how we can improve events and the portal.</p>
          <Textarea value={feedback} onChange={(e) => setFeedback(e.target.value)} rows={4} className="mt-3 bg-secondary/30" placeholder="Write your suggestions or feedback..." />
          <Button onClick={submitFeedback} disabled={!feedback.trim()} className="mt-3 bg-gradient-emerald text-primary-foreground shadow-sm">
            <Send className="h-4 w-4 mr-1.5" />Send Feedback
          </Button>
        </div>
      </TabsContent>
    </Tabs>
  );
};

const EventGrid = ({ events, empty, badge }: { events: Event[]; empty: string; badge?: "present" | "missed" }) => {
  if (events.length === 0) {
    return <div className="glass rounded-2xl p-8 text-center text-sm text-muted-foreground">{empty}</div>;
  }
  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {events.map((e) => (
        <div key={e.id} className="glass-card flex h-full flex-col rounded-2xl p-5">
          <div className="flex items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 font-semibold uppercase tracking-wide text-gold">
              <Calendar className="h-3 w-3" />
              {e.community}
            </span>
            {badge === "present" && (
              <Badge className="ml-auto bg-emerald-500/15 text-emerald-300 border border-emerald-400/35 hover:bg-emerald-500/20">
                <CheckCircle2 className="h-3 w-3 mr-1" />Present
              </Badge>
            )}
            {badge === "missed" && (
              <Badge variant="destructive" className="ml-auto">
                <XCircle className="h-3 w-3 mr-1" />Missed
              </Badge>
            )}
          </div>
          <h3 className="mt-2 font-semibold text-foreground line-clamp-2">{e.name}</h3>
          {e.collaborators && e.collaborators.length > 0 && (
            <p className="text-[11px] text-muted-foreground mt-1">with {e.collaborators.join(", ")}</p>
          )}
          {e.event_date && (
            <p className="text-xs text-muted-foreground mt-1.5 flex items-center gap-1.5">
              <span>{new Date(e.event_date).toLocaleDateString()}</span>
              {e.venue && (
                <>
                  <span>·</span>
                  <MapPin className="h-3 w-3 shrink-0" />
                  <span className="truncate">{e.venue}</span>
                </>
              )}
            </p>
          )}
          <div className="mt-auto pt-4">
            <Button asChild size="sm" variant="outline" className="w-full bg-secondary/60 h-8 text-xs">
              <Link to={`/events/${e.slug ?? e.id}`}>
                View Event <ArrowRight className="ml-1.5 h-3 w-3" />
              </Link>
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
};
