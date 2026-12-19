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
  ArrowUpRight,
  Instagram,
  Facebook,
  Linkedin,
  MapPin,
  ExternalLink,
  CalendarCheck,
  Clock,
  Compass,
  Layers,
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

const COMMUNITY_TOP_ACCENTS = [
  "border-t-indigo-600",
  "border-t-amber-500",
  "border-t-sky-600",
  "border-t-violet-600",
  "border-t-rose-500",
];

const formatDatePill = (raw: string | null) => {
  if (!raw) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return {
    day: d.toLocaleDateString("en-IN", { day: "2-digit" }),
    mon: d.toLocaleDateString("en-IN", { month: "short" }).toUpperCase(),
    full: d.toLocaleDateString(),
  };
};

const EventCard = ({
  e,
  faded = false,
  i = 0,
}: {
  e: EventRow;
  faded?: boolean;
  i?: number;
}) => {
  const pill = formatDatePill(e.event_date);

  return (
    <motion.div
      key={e.id}
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay: Math.min(i, 6) * 0.04 }}
      className={`group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md ${
        faded ? "opacity-95" : ""
      }`}
    >
      <Link
        to={`/events/${e.slug ?? e.id}`}
        className="relative block aspect-[16/10] overflow-hidden bg-slate-100"
      >
        {e.poster_url ? (
          <img
            src={e.poster_url}
            alt={e.name}
            loading="lazy"
            className={`h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 ${
              faded ? "grayscale-[15%] group-hover:grayscale-0" : ""
            }`}
          />
        ) : (
          <div className="grid h-full w-full place-items-center bg-gradient-to-br from-indigo-600 via-indigo-500 to-violet-600 text-white">
            <Calendar className="h-10 w-10 opacity-85" />
          </div>
        )}

        <div className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-white/80 bg-white/95 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-slate-900 shadow-sm backdrop-blur-sm">
          <CommunityLogo community={e.community} size={15} />
          <span>{e.community}</span>
        </div>

        {pill && (
          <div className="absolute right-3 top-3 flex flex-col items-center rounded-xl border border-slate-200/80 bg-white/95 px-2 py-1 text-center shadow-sm backdrop-blur-sm">
            <span className="text-[10px] font-bold leading-none text-indigo-600">{pill.mon}</span>
            <span className="mt-0.5 text-sm font-extrabold leading-none text-slate-900 tabular-nums">
              {pill.day}
            </span>
          </div>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        {e.collaborators && e.collaborators.length > 0 && (
          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-indigo-600">
            In collaboration with {e.collaborators.join(", ")}
          </div>
        )}

        <h3 className="text-base font-bold leading-snug text-slate-900 line-clamp-2 group-hover:text-indigo-700 transition-colors">
          {e.name}
        </h3>

        {(pill || e.venue) && (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
            {pill && (
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                {pill.full}
              </span>
            )}
            {e.venue && (
              <span className="inline-flex items-center gap-1 truncate">
                <MapPin className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                <span className="truncate">{e.venue}</span>
              </span>
            )}
          </div>
        )}

        <div className="mt-auto pt-4">
          <Button
            asChild
            size="sm"
            variant={faded ? "outline" : "default"}
            className={`w-full justify-between rounded-xl text-xs font-semibold ${
              faded
                ? "border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/40 hover:text-indigo-700"
                : "bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm"
            }`}
          >
            <Link to={`/events/${e.slug ?? e.id}`}>
              <span>{faded ? "View Event Summary" : "Register / Explore"}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      </div>
    </motion.div>
  );
};

const Index = () => {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [eventFilter, setEventFilter] = useState<string>("all");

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

      if (isPast) past.push(e);
      else upcoming.push(e);
    }

    upcoming.sort((a, b) =>
      (a.event_date ?? "").localeCompare(b.event_date ?? "")
    );

    return {
      upcoming,
      past: past.slice(0, 6),
    };
  }, [events]);

  const upcomingCommunities = useMemo(
    () => Array.from(new Set(upcoming.map((e) => e.community).filter(Boolean))),
    [upcoming]
  );

  const visibleUpcoming = useMemo(() => {
    const list =
      eventFilter === "all"
        ? upcoming
        : upcoming.filter((e) => e.community === eventFilter);
    return list.slice(0, 6);
  }, [upcoming, eventFilter]);

  const featuredEvent = upcoming[0] ?? null;

  return (
    <Layout>
      <SEO
        title="College of Engineering Perumon Innovation & Entrepreneurship"
        description="Official IEprn innovation and entrepreneurship community portal of College of Engineering Perumon (CEP), Kollam, Kerala. Find campus events, IIC, IEDC, E-Cell, ED Club and R&D activities."
        path="/"
      />

      <AnnouncementBanner />

      {/* HERO — Editorial Split + Interactive Bento Showcase (Light Slate & Royal Indigo) */}
      <section className="relative overflow-hidden border-b border-slate-200/80 bg-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_65%_50%_at_10%_0%,rgba(79,70,229,0.09),transparent_60%),radial-gradient(ellipse_55%_45%_at_95%_10%,rgba(245,158,11,0.09),transparent_55%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:26px_26px] opacity-40 [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
        />

        <div className="container relative pt-7 pb-10 sm:pt-12 sm:pb-14 lg:pt-16 lg:pb-16">
          <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1.18fr)_minmax(0,0.92fr)] lg:gap-12">
            {/* Left Column: Typography, CTAs & Community Quick Strip */}
            <div className="text-center lg:text-left">
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35 }}
                className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50/90 px-3 py-1 text-[11px] sm:text-xs font-semibold text-indigo-700"
              >
                <span className="h-2 w-2 rounded-full bg-indigo-600" />
                <span>College of Engineering Perumon · I&amp;E Ecosystem</span>
              </motion.div>

              <motion.h1
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.05 }}
                className="mt-4 text-[1.95rem] leading-[1.1] font-extrabold tracking-tight text-slate-900 sm:text-5xl xl:text-[3.45rem]"
              >
                Build Bold Ideas.{" "}
                <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-amber-600 bg-clip-text text-transparent">
                  Launch Together.
                </span>
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.1 }}
                className="mt-4 max-w-2xl mx-auto lg:mx-0 text-sm sm:text-base md:text-[17px] text-slate-600 leading-relaxed"
              >
                The central portal for student startups, hands-on workshops, hackathons, and campus leadership across IIC, IEDC, E-Cell, ED Club, and R&amp;D Cell at CEP.
              </motion.p>

              {/* CTA Row */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.15 }}
                className="mt-6 grid grid-cols-1 min-[380px]:grid-cols-2 sm:flex sm:flex-wrap items-center justify-center lg:justify-start gap-2.5 sm:gap-3"
              >
                <Button
                  asChild
                  size="lg"
                  className="w-full sm:w-auto h-11 rounded-xl px-5 text-sm font-semibold bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm"
                >
                  <Link to="/auth?mode=signup">
                    Join the Portal
                    <ArrowRight className="ml-2 h-4 w-4 shrink-0" />
                  </Link>
                </Button>

                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="w-full sm:w-auto h-11 rounded-xl px-5 text-sm font-semibold border-slate-300 bg-white text-slate-800 hover:border-indigo-300 hover:bg-indigo-50/40 hover:text-indigo-700"
                >
                  <a href="#communities">
                    <Compass className="mr-2 h-4 w-4 text-amber-600 shrink-0" />
                    Explore Clubs
                  </a>
                </Button>
              </motion.div>

              {/* Quick Club Directory Strip */}
              <div className="mt-7 pt-6 border-t border-slate-200/80">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                  Campus Communities
                </div>
                <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2">
                  {COMMUNITY_LIST.map((c) => {
                    const pillClass =
                      "inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/80 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/60 hover:text-indigo-700 transition-colors";
                    return c.site_url ? (
                      <a
                        key={c.key}
                        href={c.site_url}
                        target="_blank"
                        rel="noreferrer"
                        className={pillClass}
                      >
                        <CommunityLogo community={c.short} size={18} />
                        <span>{c.short}</span>
                        <ArrowUpRight className="h-3 w-3 text-slate-400" />
                      </a>
                    ) : (
                      <Link key={c.key} to={`/register/${c.key}`} className={pillClass}>
                        <CommunityLogo community={c.short} size={18} />
                        <span>{c.short}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Column: Showcase Bento + Live Stats */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.12 }}
              className="w-full max-w-lg mx-auto lg:max-w-none space-y-3"
            >
              {featuredEvent ? (
                <div className="rounded-2xl sm:rounded-3xl border border-slate-200/90 bg-white p-3.5 sm:p-4 shadow-[0_16px_40px_-16px_rgba(15,23,42,0.12)]">
                  <div className="flex items-center justify-between gap-2 pb-3">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-800">
                      <Sparkles className="h-3 w-3 text-amber-600" />
                      Next Up
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                      <CommunityLogo community={featuredEvent.community} size={14} />
                      {featuredEvent.community}
                    </span>
                  </div>

                  <Link
                    to={`/events/${featuredEvent.slug ?? featuredEvent.id}`}
                    className="block aspect-[16/10] overflow-hidden rounded-xl sm:rounded-2xl bg-slate-100 border border-slate-200/60"
                  >
                    {featuredEvent.poster_url ? (
                      <img
                        src={featuredEvent.poster_url}
                        alt={featuredEvent.name}
                        className="h-full w-full object-cover hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="grid h-full w-full place-items-center bg-gradient-to-br from-indigo-600 to-violet-600 text-white">
                        <Calendar className="h-12 w-12 opacity-85" />
                      </div>
                    )}
                  </Link>

                  <div className="pt-3.5 px-1">
                    <h2 className="text-base sm:text-lg font-bold text-slate-900 line-clamp-1">
                      {featuredEvent.name}
                    </h2>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      {featuredEvent.event_date && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-indigo-600" />
                          {new Date(featuredEvent.event_date).toLocaleDateString()}
                        </span>
                      )}
                      {featuredEvent.venue && (
                        <span className="inline-flex items-center gap-1 truncate">
                          <MapPin className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                          <span className="truncate">{featuredEvent.venue}</span>
                        </span>
                      )}
                    </div>
                    <Button
                      asChild
                      className="mt-3.5 w-full rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 font-semibold shadow-sm"
                    >
                      <Link to={`/events/${featuredEvent.slug ?? featuredEvent.id}`}>
                        Register Now
                        <ArrowRight className="ml-1.5 h-4 w-4" />
                      </Link>
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl sm:rounded-3xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-[0_16px_40px_-16px_rgba(15,23,42,0.12)] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-700">
                      <Layers className="h-3.5 w-3.5" />
                      Active Campus Hubs
                    </span>
                    <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                      {COMMUNITY_LIST.length} Chapters
                    </span>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2">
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
                        className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 hover:border-indigo-300 hover:bg-indigo-50/50 transition-all"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CommunityLogo community={c.short} size={32} />
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-slate-900 truncate">{c.short}</div>
                            <div className="text-[11px] text-slate-500 truncate">{c.name}</div>
                          </div>
                        </div>
                        <ArrowRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* 3-Tile Bento Stats Row */}
              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                <div className="rounded-xl sm:rounded-2xl border border-slate-200/90 bg-slate-50/80 p-2.5 sm:p-3.5 flex flex-col sm:flex-row items-center sm:items-start justify-between gap-1.5 text-center sm:text-left">
                  <div>
                    <div className="text-lg sm:text-xl font-extrabold tabular-nums text-slate-900 leading-none">
                      {COMMUNITY_LIST.length}
                    </div>
                    <div className="mt-1 text-[10px] sm:text-xs font-medium text-slate-500">
                      Communities
                    </div>
                  </div>
                  <div className="grid h-7 w-7 sm:h-8 sm:w-8 shrink-0 place-items-center rounded-lg bg-indigo-100 text-indigo-700">
                    <Users className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  </div>
                </div>

                <div className="rounded-xl sm:rounded-2xl border border-slate-200/90 bg-slate-50/80 p-2.5 sm:p-3.5 flex flex-col sm:flex-row items-center sm:items-start justify-between gap-1.5 text-center sm:text-left">
                  <div>
                    <div className="text-lg sm:text-xl font-extrabold tabular-nums text-slate-900 leading-none">
                      {events.length}
                    </div>
                    <div className="mt-1 text-[10px] sm:text-xs font-medium text-slate-500">
                      Events Hosted
                    </div>
                  </div>
                  <div className="grid h-7 w-7 sm:h-8 sm:w-8 shrink-0 place-items-center rounded-lg bg-amber-100 text-amber-700">
                    <CalendarCheck className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  </div>
                </div>

                <div className="rounded-xl sm:rounded-2xl border border-slate-200/90 bg-slate-50/80 p-2.5 sm:p-3.5 flex flex-col sm:flex-row items-center sm:items-start justify-between gap-1.5 text-center sm:text-left">
                  <div>
                    <div className="text-lg sm:text-xl font-extrabold tabular-nums text-slate-900 leading-none">
                      100%
                    </div>
                    <div className="mt-1 text-[10px] sm:text-xs font-medium text-slate-500">
                      Student Led
                    </div>
                  </div>
                  <div className="grid h-7 w-7 sm:h-8 sm:w-8 shrink-0 place-items-center rounded-lg bg-sky-100 text-sky-700">
                    <Rocket className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* UPCOMING EVENTS + COMMUNITY FILTER */}
      <section className="py-10 sm:py-14 md:py-16">
        <div className="container">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6 sm:mb-8">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                What&apos;s Next
              </p>
              <h2 className="mt-1 text-2xl md:text-3xl font-extrabold text-slate-900">
                Upcoming <span className="text-indigo-600">Events</span>
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-600">
                Reserve your seat for upcoming sessions and workshops.
              </p>
            </div>

            {upcomingCommunities.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setEventFilter("all")}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold border transition-colors ${
                    eventFilter === "all"
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white text-slate-600 border-slate-200 hover:border-indigo-300 hover:text-indigo-700"
                  }`}
                >
                  All ({upcoming.length})
                </button>
                {upcomingCommunities.map((comm) => (
                  <button
                    key={comm}
                    type="button"
                    onClick={() => setEventFilter(comm)}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold border transition-colors ${
                      eventFilter === comm
                        ? "bg-indigo-600 text-white border-indigo-600"
                        : "bg-white text-slate-600 border-slate-200 hover:border-indigo-300 hover:text-indigo-700"
                    }`}
                  >
                    {comm}
                  </button>
                ))}
              </div>
            )}
          </div>

          {visibleUpcoming.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 sm:p-10 text-center shadow-sm">
              <Calendar className="mx-auto h-9 w-9 text-slate-300 mb-2" />
              <p className="text-sm font-semibold text-slate-800">No upcoming events right now</p>
              <p className="mt-1 text-xs text-slate-500">
                Check back soon or browse recent sessions below.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 sm:gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {visibleUpcoming.map((e, i) => (
                <EventCard key={e.id} e={e} i={i} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* PAST EVENTS */}
      {past.length > 0 && (
        <section className="py-10 sm:py-14 border-t border-slate-200/80 bg-slate-50/60">
          <div className="container">
            <div className="flex flex-wrap items-end justify-between gap-3 sm:gap-4 mb-6 sm:mb-8">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-amber-600">
                  Archive
                </p>
                <h2 className="mt-1 text-2xl md:text-3xl font-extrabold text-slate-900">
                  Past <span className="text-amber-600">Events</span>
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-slate-600">
                  Completed workshops, competitions, and community milestones.
                </p>
              </div>

              <Button
                asChild
                variant="outline"
                size="sm"
                className="rounded-xl bg-white border-slate-200 text-slate-700 hover:border-indigo-300 hover:text-indigo-700"
              >
                <Link to="/past-events">
                  Browse Archive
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

      {/* COMMUNITIES DIRECTORY */}
      <section id="communities" className="py-10 sm:py-16 border-t border-slate-200/80 bg-white">
        <div className="container">
          <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-12">
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              Campus Ecosystem
            </p>
            <h2 className="mt-1 text-2xl sm:text-3xl md:text-4xl font-extrabold text-slate-900">
              Our Communities.{" "}
              <span className="bg-gradient-to-r from-indigo-600 to-amber-600 bg-clip-text text-transparent">
                One Mission.
              </span>
            </h2>
            <p className="mt-2 sm:mt-3 text-xs sm:text-sm md:text-base text-slate-600">
              Pick the student body that aligns with your interests and apply to join its executive team.
            </p>
          </div>

          <div className="grid gap-4 sm:gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {COMMUNITY_LIST.map((c, i) => {
              const topAccent = COMMUNITY_TOP_ACCENTS[i % COMMUNITY_TOP_ACCENTS.length];
              return (
                <motion.div
                  key={c.key}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.35, delay: Math.min(i, 6) * 0.05 }}
                  className={`flex h-full flex-col rounded-2xl border border-slate-200 border-t-[3px] ${topAccent} bg-white p-4 sm:p-6 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <CommunityLogo community={c.short} size={42} />
                      <div className="min-w-0">
                        <h3 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
                          {c.short}
                        </h3>
                        <p className="text-xs font-medium text-slate-500 truncate">{c.name}</p>
                      </div>
                    </div>

                    <div className="flex gap-1.5 shrink-0">
                      {c.social.instagram && (
                        <a
                          href={c.social.instagram}
                          target="_blank"
                          rel="noreferrer"
                          className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 hover:border-indigo-300 hover:text-indigo-600 transition-colors"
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
                          className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 hover:border-indigo-300 hover:text-indigo-600 transition-colors"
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
                          className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 hover:border-indigo-300 hover:text-indigo-600 transition-colors"
                          aria-label={`${c.short} LinkedIn`}
                        >
                          <Linkedin className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </div>

                  <p className="mt-3 sm:mt-4 flex-1 text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {c.tagline}
                  </p>

                  <div className="mt-4 pt-3.5 border-t border-slate-100">
                    <Button
                      asChild
                      variant="ghost"
                      size="sm"
                      className="w-full justify-between px-2.5 rounded-xl text-indigo-600 hover:bg-indigo-50 hover:text-indigo-700 font-semibold"
                    >
                      {c.site_url ? (
                        <a href={c.site_url} target="_blank" rel="noreferrer">
                          <span>Apply for ExeCom</span>
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      ) : (
                        <Link to={`/register/${c.key}`}>
                          <span>Apply for ExeCom</span>
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      )}
                    </Button>
                  </div>
                </motion.div>
              );
            })}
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
          <div className="rounded-2xl sm:rounded-3xl border border-indigo-200/70 bg-gradient-to-br from-indigo-50/80 via-white to-amber-50/70 p-5 sm:p-8 md:p-12 text-center shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              Stay Connected
            </p>
            <h2 className="mt-1 text-xl sm:text-2xl md:text-3xl font-extrabold text-slate-900">
              Follow our <span className="text-indigo-600">communities</span>
            </h2>
            <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm text-slate-600 max-w-lg mx-auto">
              Stay updated on campus workshops, speaker sessions, and startup calls.
            </p>

            <div className="mt-6 sm:mt-8 grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
              {COMMUNITY_LIST.map((c) => (
                <div
                  key={c.key}
                  className="flex flex-col items-center gap-2.5 sm:gap-3 rounded-xl sm:rounded-2xl border border-slate-200/90 bg-white/90 p-3 sm:p-4 shadow-sm"
                >
                  <div className="text-xs sm:text-sm font-bold text-slate-900 text-center">
                    {c.short}
                  </div>

                  <div className="flex flex-wrap justify-center gap-1.5 sm:gap-2">
                    {c.social.instagram && (
                      <a
                        href={c.social.instagram}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`${c.short} Instagram`}
                        className="grid h-8 w-8 sm:h-9 sm:w-9 place-items-center rounded-full border border-slate-200 bg-white text-slate-500 hover:border-indigo-400 hover:text-indigo-600 hover:shadow-sm transition-all"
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
                        className="grid h-8 w-8 sm:h-9 sm:w-9 place-items-center rounded-full border border-slate-200 bg-white text-slate-500 hover:border-indigo-400 hover:text-indigo-600 hover:shadow-sm transition-all"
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
                        className="grid h-8 w-8 sm:h-9 sm:w-9 place-items-center rounded-full border border-slate-200 bg-white text-slate-500 hover:border-indigo-400 hover:text-indigo-600 hover:shadow-sm transition-all"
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
