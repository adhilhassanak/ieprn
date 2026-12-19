import SEO from "@/components/SEO";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { COMMUNITY_LIST } from "@/lib/communities";
import {
  Sparkles,
  Rocket,
  Users,
  Calendar,
  ArrowRight,
  Instagram,
  Facebook,
  Linkedin,
  MapPin,
  ExternalLink,
  CalendarCheck,
  Clock,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AnnouncementBanner } from "@/components/AnnouncementBanner";
import { HighlightsGrid } from "@/components/HighlightsGrid";
import { PublicExecom } from "@/components/PublicExecom";
import { Leadership } from "@/components/Leadership";
import { CommunityLogo } from "@/components/CommunityLogo";

type EventRow = {
  id: string;
  slug: string | null;
  name: string;
  community: string;
  event_date: string | null;
  venue: string | null;
  poster_url: string | null;
  status: string;
  collaborators: string[] | null;
};

type Stat = {
  label: string;
  value: number | null;
  icon: any;
  suffix?: string;
  dynamic?: "events";
};

const stats: Stat[] = [
  { label: "Active Communities", value: COMMUNITY_LIST.length, icon: Users },
  { label: "Events Hosted", value: null, icon: CalendarCheck, dynamic: "events" },
  { label: "Student Innovation", value: 100, suffix: "%", icon: Rocket },
];

const EventCard = ({
  e,
  faded = false,
  i = 0,
}: {
  e: EventRow;
  faded?: boolean;
  i?: number;
}) => (
  <motion.div
    key={e.id}
    initial={{ opacity: 0, y: 16 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true }}
    transition={{ delay: Math.min(i, 6) * 0.05 }}
    className={`group glass-card flex h-full flex-col overflow-hidden rounded-2xl ${
      faded ? "opacity-90 hover:opacity-100" : ""
    }`}
  >
    <Link
      to={`/events/${e.slug ?? e.id}`}
      className="relative block aspect-[16/10] overflow-hidden bg-secondary"
    >
      {e.poster_url ? (
        <img
          src={e.poster_url}
          alt={e.name}
          loading="lazy"
          className={`h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 ${
            faded ? "grayscale-[20%] group-hover:grayscale-0" : ""
          }`}
        />
      ) : (
        <div className="grid h-full w-full place-items-center bg-gradient-emerald text-primary-foreground">
          <Calendar className="h-10 w-10 opacity-80" />
        </div>
      )}
      <div className="absolute left-2.5 top-2.5 sm:left-3 sm:top-3 inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-white/95 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-foreground shadow-sm backdrop-blur-sm">
        <CommunityLogo community={e.community} size={15} />
        {e.community}
      </div>
    </Link>

    <div className="flex flex-1 flex-col p-4 sm:p-5">
      {e.collaborators && e.collaborators.length > 0 && (
        <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-primary">
          × with {e.collaborators.join(", ")}
        </div>
      )}

      <h3 className="text-base font-semibold leading-snug text-foreground line-clamp-2">
        {e.name}
      </h3>

      {(e.event_date || e.venue) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {e.event_date && (
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-primary/70" />
              {new Date(e.event_date).toLocaleDateString()}
            </span>
          )}
          {e.venue && (
            <span className="inline-flex items-center gap-1 truncate">
              <MapPin className="h-3.5 w-3.5 text-primary/70 shrink-0" />
              <span className="truncate">{e.venue}</span>
            </span>
          )}
        </div>
      )}

      <div className="mt-auto pt-4">
        <Button
          asChild
          size="sm"
          className={`w-full justify-center ${
            faded
              ? "bg-white hover:bg-secondary/70"
              : "bg-gradient-emerald text-primary-foreground shadow-sm hover:opacity-95"
          }`}
          variant={faded ? "outline" : "default"}
        >
          <Link to={`/events/${e.slug ?? e.id}`}>
            {faded ? "View Event" : "Register / View"}
            <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>
    </div>
  </motion.div>
);

const Index = () => {
  const [events, setEvents] = useState<EventRow[]>([]);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("events")
        .select(
          "id, slug, name, community, event_date, venue, poster_url, status, collaborators"
        )
        .in("status", ["published", "completed"])
        .order("event_date", { ascending: false })
        .limit(24);

      setEvents((data ?? []) as EventRow[]);
    })();
  }, []);

  const { upcoming, past } = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const upcoming: EventRow[] = [];
    const past: EventRow[] = [];

    for (const e of events) {
      const isPast =
        e.status === "completed" ||
        (e.event_date && new Date(e.event_date) < today);

      if (isPast) {
        past.push(e);
      } else {
        upcoming.push(e);
      }
    }

    upcoming.sort((a, b) =>
      (a.event_date ?? "").localeCompare(b.event_date ?? "")
    );

    return {
      upcoming: upcoming.slice(0, 6),
      past: past.slice(0, 6),
    };
  }, [events]);

  const featuredEvent = upcoming[0] ?? null;

  return (
    <Layout>
      <SEO
        title="College of Engineering Perumon Innovation & Entrepreneurship"
        description="Official IEprn innovation and entrepreneurship community portal of College of Engineering Perumon (CEP), Kollam, Kerala. Find campus events, IIC, IEDC, E-Cell, ED Club and R&D activities."
        path="/"
      />

      <AnnouncementBanner />

      {/* HERO */}
      <section className="relative overflow-hidden border-b border-border/70 bg-white/70">
        <div className="container pt-7 pb-10 sm:pt-12 sm:pb-14 md:pt-16 md:pb-18">
          <div className="grid items-center gap-7 lg:gap-10 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.9fr)]">
            {/* Left: Editorial Copy & CTAs */}
            <div className="text-center lg:text-left">
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4 }}
                className="inline-flex items-center gap-1.5 sm:gap-2 rounded-full border border-primary/25 bg-primary/8 px-3 py-1 sm:px-3.5 sm:py-1.5 text-[11px] sm:text-xs font-semibold text-primary mb-4 sm:mb-5"
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span>College of Engineering Perumon · I&amp;E Portal</span>
              </motion.div>

              <motion.h1
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.06 }}
                className="text-[1.85rem] leading-[1.12] font-extrabold tracking-tight text-foreground sm:text-5xl xl:text-6xl sm:leading-[1.08]"
              >
                Innovation &amp;{" "}
                <span className="text-gradient-gold">Entrepreneurship</span>
                <span className="mt-1.5 sm:mt-2.5 block text-lg sm:text-3xl xl:text-4xl font-bold text-gradient-emerald leading-snug">
                  at College of Engineering Perumon
                </span>
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.12 }}
                className="mt-3.5 sm:mt-5 max-w-2xl mx-auto lg:mx-0 text-sm sm:text-base md:text-lg text-muted-foreground leading-relaxed"
              >
                Discover student innovations, startup initiatives, workshops, and campus entrepreneurship programmes across IIC, IEDC, E-Cell, ED Club, and R&amp;D Cell.
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.18 }}
                className="mt-6 sm:mt-7 grid grid-cols-1 min-[380px]:grid-cols-2 sm:flex sm:flex-wrap items-center justify-center lg:justify-start gap-2.5 sm:gap-3"
              >
                <Button
                  asChild
                  size="lg"
                  className="w-full sm:w-auto h-11 px-5 text-sm bg-gradient-emerald text-primary-foreground shadow-glow-emerald hover:opacity-95 transition-smooth"
                >
                  <Link to="/auth?mode=signup">
                    Join the community
                    <ArrowRight className="ml-2 h-4 w-4 shrink-0" />
                  </Link>
                </Button>

                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="w-full sm:w-auto h-11 px-5 text-sm bg-white border-border hover:border-primary/40 hover:bg-secondary/60"
                >
                  <a href="#communities">Explore communities</a>
                </Button>
              </motion.div>

              {/* Inline Stats Strip */}
              <div className="mt-7 sm:mt-10 grid grid-cols-3 gap-2 sm:gap-4 max-w-xl mx-auto lg:mx-0">
                {stats.map((s) => {
                  const Icon = s.icon;
                  const value = s.dynamic === "events" ? events.length : s.value;
                  return (
                    <div
                      key={s.label}
                      className="rounded-xl sm:rounded-2xl border border-border bg-white/95 p-2.5 sm:p-4 shadow-sm text-center sm:text-left"
                    >
                      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-2">
                        <span className="text-lg sm:text-2xl font-extrabold tabular-nums text-foreground leading-none">
                          {value ?? 0}
                          {s.suffix ?? ""}
                        </span>
                        <span className="mx-auto sm:mx-0 grid h-6 w-6 sm:h-8 sm:w-8 place-items-center rounded-lg bg-primary/10 text-primary shrink-0">
                          <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                        </span>
                      </div>
                      <div className="mt-1 sm:mt-1.5 text-[10px] sm:text-xs font-medium text-muted-foreground leading-tight">
                        {s.label}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right: Featured Next Event or Ecosystem Spotlight Card */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.14 }}
              className="w-full max-w-md mx-auto lg:max-w-none"
            >
              {featuredEvent ? (
                <div className="rounded-2xl sm:rounded-3xl border border-border bg-white p-3 sm:p-4 shadow-elevated">
                  <div className="flex items-center justify-between gap-2 px-1 pb-2.5 sm:pb-3">
                    <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-primary">
                      <span className="h-2 w-2 rounded-full bg-primary animate-pulse shrink-0" />
                      Featured Upcoming Event
                    </span>
                    <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-foreground shrink-0">
                      {featuredEvent.community}
                    </span>
                  </div>
                  <Link
                    to={`/events/${featuredEvent.slug ?? featuredEvent.id}`}
                    className="block aspect-[16/10] overflow-hidden rounded-xl sm:rounded-2xl bg-secondary border border-border/60"
                  >
                    {featuredEvent.poster_url ? (
                      <img
                        src={featuredEvent.poster_url}
                        alt={featuredEvent.name}
                        className="h-full w-full object-cover hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="grid h-full w-full place-items-center bg-gradient-emerald text-primary-foreground">
                        <Calendar className="h-12 w-12 opacity-80" />
                      </div>
                    )}
                  </Link>
                  <div className="p-1.5 sm:p-2 pt-3 sm:pt-4">
                    <h2 className="text-base sm:text-lg font-bold text-foreground line-clamp-1">
                      {featuredEvent.name}
                    </h2>
                    <div className="mt-1.5 sm:mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      {featuredEvent.event_date && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-primary" />
                          {new Date(featuredEvent.event_date).toLocaleDateString()}
                        </span>
                      )}
                      {featuredEvent.venue && (
                        <span className="inline-flex items-center gap-1 truncate">
                          <MapPin className="h-3.5 w-3.5 text-primary shrink-0" />
                          <span className="truncate">{featuredEvent.venue}</span>
                        </span>
                      )}
                    </div>
                    <Button
                      asChild
                      className="mt-3.5 sm:mt-4 w-full bg-gradient-emerald text-primary-foreground shadow-sm"
                    >
                      <Link to={`/events/${featuredEvent.slug ?? featuredEvent.id}`}>
                        Register Now
                        <ArrowRight className="ml-1.5 h-4 w-4" />
                      </Link>
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl sm:rounded-3xl border border-border bg-white p-4 sm:p-6 shadow-elevated space-y-3.5 sm:space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                      Campus Communities
                    </span>
                    <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                      {COMMUNITY_LIST.length} active
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {COMMUNITY_LIST.slice(0, 4).map((c) => (
                      <Link
                        key={c.key}
                        to={c.site_url ? "#" : `/register/${c.key}`}
                        onClick={(ev) => {
                          if (c.site_url) {
                            ev.preventDefault();
                            window.open(c.site_url, "_blank", "noreferrer");
                          }
                        }}
                        className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-secondary/30 p-3 hover:border-primary/40 hover:bg-primary/5 transition-smooth"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <CommunityLogo community={c.short} size={34} />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-foreground">{c.short}</div>
                            <div className="text-xs text-muted-foreground truncate">{c.name}</div>
                          </div>
                        </div>
                        <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0" />
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        </div>
      </section>

      {/* UPCOMING EVENTS */}
      <section className="py-10 sm:py-14 md:py-16">
        <div className="container">
          <div className="flex flex-wrap items-end justify-between gap-3 sm:gap-4 mb-5 sm:mb-8">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                What&apos;s Next
              </p>
              <h2 className="mt-1 text-2xl md:text-3xl font-bold text-foreground">
                Upcoming <span className="text-gradient-emerald">Events</span>
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
                Register now and join the next campus session.
              </p>
            </div>
          </div>

          {upcoming.length === 0 ? (
            <div className="glass rounded-2xl p-7 sm:p-10 text-center">
              <Calendar className="mx-auto h-9 w-9 text-muted-foreground/50 mb-2" />
              <p className="text-sm font-medium text-foreground">No upcoming events right now</p>
              <p className="mt-1 text-xs text-muted-foreground">Check back soon or browse our past events below.</p>
            </div>
          ) : (
            <div className="grid gap-4 sm:gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {upcoming.map((e, i) => (
                <EventCard key={e.id} e={e} i={i} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* PAST EVENTS */}
      {past.length > 0 && (
        <section className="py-10 sm:py-12 md:py-16 border-t border-border/60 bg-white/40">
          <div className="container">
            <div className="flex flex-wrap items-end justify-between gap-3 sm:gap-4 mb-5 sm:mb-8">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-gold">
                  Archive
                </p>
                <h2 className="mt-1 text-2xl md:text-3xl font-bold text-foreground">
                  Past <span className="text-gradient-gold">Events</span>
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
                  Browse completed sessions, outcomes, and galleries.
                </p>
              </div>

              <Button
                asChild
                variant="outline"
                size="sm"
                className="bg-white border-border hover:border-primary/40 hover:text-primary"
              >
                <Link to="/past-events">
                  View all events
                  <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>

            <div className="grid gap-4 sm:gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {past.map((e, i) => (
                <EventCard key={e.id} e={e} faded i={i} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* COMMUNITIES */}
      <section id="communities" className="py-10 sm:py-16 border-t border-border/60">
        <div className="container">
          <div className="text-center max-w-2xl mx-auto mb-7 sm:mb-12">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              Campus Ecosystem
            </p>
            <h2 className="mt-1 text-2xl sm:text-3xl md:text-4xl font-bold text-foreground">
              Our communities.{" "}
              <span className="text-gradient-emerald">One mission.</span>
            </h2>
            <p className="mt-2 sm:mt-3 text-xs sm:text-sm md:text-base text-muted-foreground">
              Pick the community that matches your spark and apply to join its executive team.
            </p>
          </div>

          <div className="grid gap-3.5 sm:gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {COMMUNITY_LIST.map((c, i) => (
              <motion.div
                key={c.key}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: Math.min(i, 6) * 0.06 }}
                className="glass-card flex h-full flex-col rounded-2xl p-4 sm:p-6"
              >
                <div className="flex items-start justify-between gap-3">
                  <CommunityLogo community={c.short} size={42} />

                  <div className="flex gap-1.5">
                    {c.social.instagram && (
                      <a
                        href={c.social.instagram}
                        target="_blank"
                        rel="noreferrer"
                        className="grid h-8 w-8 place-items-center rounded-lg border border-border bg-secondary/40 text-muted-foreground hover:border-primary/40 hover:text-primary transition-smooth"
                        aria-label={`${c.short} Instagram`}
                      >
                        <Instagram className="h-3.5 w-3.5" />
                      </a>
                    )}

                    {c.social.facebook && (
                      <a
                        href={c.social.facebook}
                        target="_blank"
                        rel="noreferrer"
                        className="grid h-8 w-8 place-items-center rounded-lg border border-border bg-secondary/40 text-muted-foreground hover:border-primary/40 hover:text-primary transition-smooth"
                        aria-label={`${c.short} Facebook`}
                      >
                        <Facebook className="h-3.5 w-3.5" />
                      </a>
                    )}

                    {c.social.linkedin && (
                      <a
                        href={c.social.linkedin}
                        target="_blank"
                        rel="noreferrer"
                        className="grid h-8 w-8 place-items-center rounded-lg border border-border bg-secondary/40 text-muted-foreground hover:border-primary/40 hover:text-primary transition-smooth"
                        aria-label={`${c.short} LinkedIn`}
                      >
                        <Linkedin className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </div>

                <h3 className="mt-3.5 sm:mt-5 text-base sm:text-lg font-bold text-foreground">
                  {c.short}
                </h3>

                <p className="text-xs font-medium text-muted-foreground">
                  {c.name}
                </p>

                <p className="mt-2 sm:mt-3 flex-1 text-xs sm:text-sm text-foreground/80 leading-relaxed">
                  {c.tagline}
                </p>

                <div className="mt-4 sm:mt-5 pt-3 sm:pt-4 border-t border-border/70">
                  <Button
                    asChild
                    variant="ghost"
                    size="sm"
                    className="w-full justify-between px-2 text-primary hover:bg-primary/8 hover:text-primary"
                  >
                    {c.site_url ? (
                      <a href={c.site_url} target="_blank" rel="noreferrer">
                        Apply for ExeCom
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    ) : (
                      <Link to={`/register/${c.key}`}>
                        Apply for ExeCom
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    )}
                  </Button>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* LEADERSHIP & PUBLIC EXECOM */}
      <Leadership />
      <PublicExecom preview />

      {/* HIGHLIGHTS */}
      <HighlightsGrid />

      {/* FOLLOW US */}
      <section className="py-10 sm:py-14">
        <div className="container">
          <div className="glass-strong rounded-2xl sm:rounded-3xl p-5 sm:p-8 md:p-12 text-center">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              Stay Connected
            </p>
            <h2 className="mt-1 text-xl sm:text-2xl md:text-3xl font-bold text-foreground">
              Follow our <span className="text-gradient-emerald">communities</span>
            </h2>
            <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm text-muted-foreground max-w-lg mx-auto">
              Stay in the loop with campus events, startup calls, and announcements.
            </p>

            <div className="mt-6 sm:mt-8 grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
              {COMMUNITY_LIST.map((c) => (
                <div
                  key={c.key}
                  className="flex flex-col items-center gap-2.5 sm:gap-3 rounded-xl sm:rounded-2xl border border-border bg-secondary/25 p-3 sm:p-4"
                >
                  <div className="text-xs sm:text-sm font-semibold text-foreground text-center">
                    {c.short}
                  </div>

                  <div className="flex flex-wrap justify-center gap-1.5 sm:gap-2">
                    {c.social.instagram && (
                      <a
                        href={c.social.instagram}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`${c.short} Instagram`}
                        className="grid h-8 w-8 sm:h-9 sm:w-9 place-items-center rounded-full border border-border bg-white text-muted-foreground hover:border-primary hover:text-primary hover:shadow-sm transition-smooth"
                      >
                        <Instagram className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      </a>
                    )}

                    {c.social.facebook && (
                      <a
                        href={c.social.facebook}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`${c.short} Facebook`}
                        className="grid h-8 w-8 sm:h-9 sm:w-9 place-items-center rounded-full border border-border bg-white text-muted-foreground hover:border-primary hover:text-primary hover:shadow-sm transition-smooth"
                      >
                        <Facebook className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      </a>
                    )}

                    {c.social.linkedin && (
                      <a
                        href={c.social.linkedin}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`${c.short} LinkedIn`}
                        className="grid h-8 w-8 sm:h-9 sm:w-9 place-items-center rounded-full border border-border bg-white text-muted-foreground hover:border-primary hover:text-primary hover:shadow-sm transition-smooth"
                      >
                        <Linkedin className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </Layout>
  );
};

export default Index;
