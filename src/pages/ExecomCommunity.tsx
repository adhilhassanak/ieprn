import { useEffect, useMemo, useState } from "react";
import { Link, useParams, Navigate } from "react-router-dom";
import { Layout } from "@/components/Layout";
import { BackButton } from "@/components/BackButton";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { getCommunity } from "@/lib/communities";
import { Mail, Phone, UserCircle2, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

type Member = {
  id: string;
  full_name: string;
  community: string;
  photo_url: string | null;
  current_position: string | null;
  parent_head?: string | null;
  semester?: string | null;
  department?: string | null;
  branch?: string | null;
};
type Contact = { gmail: string; phone: string; semester?: string | null; department?: string | null };

const norm = (p: string | null | undefined) => (p ?? "").toLowerCase().trim();
const isConvenor = (p: string) => p.includes("convenor") || p.includes("convener");
const isSubLead = (p: string) => p.includes("sub lead") || p.includes("sub-lead");
const isLead = (p: string) => /^lead$/.test(p) || p.endsWith(" lead") || p.includes("lead");
const isHead = (p: string) => p.includes("head");

const ExecomCommunity = () => {
  const { community: communityKey } = useParams();
  const community = getCommunity(communityKey);
  const { user } = useAuth();
  const [members, setMembers] = useState<Member[]>([]);
  const [contacts, setContacts] = useState<Record<string, Contact>>({});

  useEffect(() => {
    if (!community) return;
    supabase.rpc("get_public_execom").then(({ data }) => {
      setMembers(((data ?? []) as Member[]).filter((m) => m.community === community.short));
    });
  }, [community]);

  useEffect(() => {
    if (!user || !community) return;
    supabase
      .from("registrations")
      .select("id, gmail, phone, semester, department")
      .eq("status", "approved")
      .eq("community", community.short)
      .then(({ data }) => {
        const map: Record<string, Contact> = {};
        (data ?? []).forEach((r: any) => {
          map[r.id] = {
            gmail: r.gmail,
            phone: r.phone,
            semester: r.semester ?? null,
            department: r.department ?? null,
          };
        });
        setContacts(map);
      });
  }, [user, community]);

  const wingGroups = useMemo(() => {
    const leadership: Member[] = [];
    const heads: Record<string, { head: Member | null; members: Member[] }> = {};
    const unassigned: Member[] = [];

    const rankLeader = (m: Member) => {
      const pos = norm(m.current_position);
      if (isConvenor(pos)) return 0;
      if (isLead(pos) && !isSubLead(pos)) return 1;
      return 2;
    };

    for (const m of members) {
      const pos = norm(m.current_position);
      if (isConvenor(pos) || isLead(pos) || isSubLead(pos)) {
        leadership.push(m);
      } else if (isHead(pos)) {
        const key = (m.current_position ?? "Head").trim();
        heads[key] ??= { head: null, members: [] };
        heads[key].head = m;
      } else {
        unassigned.push(m);
      }
    }

    leadership.sort((a, b) => rankLeader(a) - rankLeader(b));

    const headKeys = Object.keys(heads);
    const others: Member[] = [];

    for (const m of unassigned) {
      if (m.parent_head && heads[m.parent_head]) {
        heads[m.parent_head].members.push(m);
        continue;
      }
      const pos = norm(m.current_position);
      const matchedKey = headKeys.find((hk) => {
        const stem = hk.toLowerCase().replace(/\bhead\b/g, "").trim();
        return stem.length >= 2 && pos.includes(stem);
      });
      if (matchedKey) {
        heads[matchedKey].members.push(m);
      } else if (m.parent_head) {
        heads[m.parent_head] ??= { head: null, members: [] };
        heads[m.parent_head].members.push(m);
      } else {
        others.push(m);
      }
    }

    return { leadership, heads, others };
  }, [members]);

  if (!community) return <Navigate to="/" replace />;

  const card = (m: Member, highlight = false) => {
    const c = contacts[m.id];
    const sem = c?.semester || m.semester;
    const dept = c?.department || m.department || m.branch;
    return (
      <div
        key={m.id}
        className={`glass-card flex h-full flex-col rounded-xl p-3.5 ${highlight ? "border-primary/40 ring-1 ring-primary/15" : ""}`}
      >
        <div className="flex items-center gap-3">
          {m.photo_url ? (
            <img src={m.photo_url} alt={m.full_name} className="h-12 w-12 rounded-lg object-cover shrink-0" loading="lazy" />
          ) : (
            <div className="h-12 w-12 rounded-lg bg-secondary grid place-items-center shrink-0"><UserCircle2 className="h-6 w-6 text-muted-foreground" /></div>
          )}
          <div className="min-w-0">
            <div className="font-medium text-sm truncate">{m.full_name}</div>
            {m.current_position && <div className="text-xs text-gold truncate">{m.current_position}</div>}
            {(sem || dept) && (
              <div className="mt-1 flex flex-wrap gap-1">
                {sem && <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">{sem}</span>}
                {dept && <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-foreground">{dept}</span>}
              </div>
            )}
          </div>
        </div>
        {c ? (
          <div className="mt-2.5 space-y-1 text-xs text-muted-foreground">
            <div className="flex items-center gap-2 truncate"><Mail className="h-3 w-3 text-primary shrink-0" />{c.gmail}</div>
            <div className="flex items-center gap-2"><Phone className="h-3 w-3 text-primary shrink-0" />{c.phone}</div>
          </div>
        ) : (
          <div className="mt-2.5 text-[11px] text-muted-foreground italic">{user ? "Contact visible to admins & ExeCom" : "Sign in to see contact"}</div>
        )}
      </div>
    );
  };

  return (
    <Layout>
      <div className="container py-10">
        <BackButton />
        <div className="flex items-center gap-3 mt-2 mb-8">
          <div className="h-12 w-12 rounded-xl bg-gradient-emerald grid place-items-center text-lg font-bold text-primary-foreground">
            {community.short.charAt(0)}
          </div>
          <div>
            <h1 className="text-2xl md:text-4xl font-bold">{community.short} <span className="text-gradient-emerald">ExeCom</span></h1>
            <p className="text-sm text-muted-foreground">{community.name}</p>
          </div>
        </div>

        {members.length === 0 ? (
          <div className="glass rounded-2xl p-10 text-center text-muted-foreground">
            No approved ExeCom members yet for {community.short}.
          </div>
        ) : (
          <div className="space-y-6">
            {wingGroups.leadership.length > 0 && (
              <section className="space-y-2.5">
                <div className="text-xs font-semibold uppercase tracking-widest text-gold">Leadership</div>
                <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                  {wingGroups.leadership.map((m) => card(m, true))}
                </div>
              </section>
            )}

            {Object.entries(wingGroups.heads).map(([headName, group]) => (
              <section key={headName} className="rounded-2xl border border-border/70 bg-card/60 p-4 space-y-3">
                <div className="text-xs font-semibold uppercase tracking-widest text-gold">{headName}</div>
                <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                  {group.head && card(group.head, true)}
                  {group.members.map((m) => card(m))}
                </div>
              </section>
            ))}

            {wingGroups.others.length > 0 && (
              <section className="space-y-2.5">
                <div className="text-xs font-semibold uppercase tracking-widest text-gold">Members</div>
                <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                  {wingGroups.others.map((m) => card(m))}
                </div>
              </section>
            )}
          </div>
        )}

        <div className="mt-10">
          <Button asChild variant="outline">
            <Link to="/#execom"><ArrowLeft className="h-4 w-4 mr-1" />All communities</Link>
          </Button>
        </div>
      </div>
    </Layout>
  );
};

export default ExecomCommunity;
