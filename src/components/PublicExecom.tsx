import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { COMMUNITY_LIST } from "@/lib/communities";
import { Mail, Phone, UserCircle2, Users, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

type Member = {
  id: string;
  full_name: string;
  community: string;
  photo_url: string | null;
  current_position: string | null;
};
type Contact = { gmail: string; phone: string };

const PREVIEW_PER_COMMUNITY = 4;

export const PublicExecom = ({ preview = false }: { preview?: boolean }) => {
  const { user } = useAuth();
  const [members, setMembers] = useState<Member[]>([]);
  const [contacts, setContacts] = useState<Record<string, Contact>>({});
  const [expanded] = useState(!preview);

  useEffect(() => {
    supabase.rpc("get_public_execom").then(({ data }) => setMembers((data ?? []) as Member[]));
  }, []);

  useEffect(() => {
    if (!user) {
      setContacts({});
      return;
    }
    supabase
      .from("registrations")
      .select("id, gmail, phone")
      .eq("status", "approved")
      .then(({ data }) => {
        const map: Record<string, Contact> = {};
        (data ?? []).forEach((r: any) => {
          map[r.id] = { gmail: r.gmail, phone: r.phone };
        });
        setContacts(map);
      });
  }, [user]);

  if (members.length === 0) return null;

  const grouped = COMMUNITY_LIST.map((c) => ({
    community: c,
    list: members.filter((m) => m.community === c.short),
  })).filter((g) => g.list.length > 0);

  return (
    <section id="execom" className="py-10 sm:py-16 border-t border-border/60">
      <div className="container">
        <div className="text-center max-w-2xl mx-auto mb-7 sm:mb-12">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            Student Leadership
          </p>
          <h2 className="mt-1 text-2xl sm:text-3xl md:text-4xl font-bold text-foreground">
            Meet the <span className="text-gradient-emerald">ExeCom</span>
          </h2>
          <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm text-muted-foreground">
            The student leaders driving innovation across our campus communities.
          </p>
        </div>

        <div className="space-y-7 sm:space-y-10">
          {grouped.map(({ community, list }) => {
            const visible = expanded ? list : list.slice(0, PREVIEW_PER_COMMUNITY);
            return (
              <div key={community.key} className="space-y-3 sm:space-y-4">
                <div className="flex items-center justify-between gap-2 sm:gap-3 flex-wrap border-b border-border/70 pb-2.5 sm:pb-3">
                  <h3 className="text-base sm:text-lg font-bold flex items-center gap-2 sm:gap-2.5 text-foreground">
                    <span className="h-7 w-7 sm:h-8 sm:w-8 rounded-lg bg-gradient-emerald grid place-items-center text-xs font-bold text-primary-foreground shadow-sm">
                      {community.short.charAt(0)}
                    </span>
                    {community.short}
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] sm:text-xs font-medium text-muted-foreground">
                      {list.length}
                    </span>
                  </h3>
                  <Button
                    asChild
                    size="sm"
                    variant="outline"
                    className="h-8 px-2.5 sm:px-3 text-xs bg-card border-border text-foreground hover:border-primary/50 hover:text-primary"
                  >
                    <Link to={`/execom/${community.key}`}>
                      <Users className="h-3.5 w-3.5 mr-1 sm:mr-1.5" />
                      View all
                      <ArrowRight className="ml-1 sm:ml-1.5 h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>

                <div className="row g-3 g-sm-4">
                  {visible.map((m) => {
                    const c = contacts[m.id];
                    return (
                      <div key={m.id} className="col-12 col-sm-6 col-lg-3">
                        <div className="glass-card flex h-full flex-col rounded-2xl p-3.5 sm:p-4">
                          <div className="flex items-center gap-3">
                            {m.photo_url ? (
                              <img
                                src={m.photo_url}
                                alt={m.full_name}
                                className="h-12 w-12 sm:h-14 sm:w-14 rounded-xl object-cover border border-border shrink-0"
                                loading="lazy"
                              />
                            ) : (
                              <div className="h-12 w-12 sm:h-14 sm:w-14 rounded-xl bg-secondary grid place-items-center shrink-0">
                                <UserCircle2 className="h-6 w-6 sm:h-7 sm:w-7 text-muted-foreground" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="font-semibold text-sm text-foreground truncate">{m.full_name}</div>
                              {m.current_position && (
                                <div className="text-xs font-medium text-gold truncate">{m.current_position}</div>
                              )}
                            </div>
                          </div>
                          <div className="mt-auto pt-3 border-t border-border/60">
                            {c ? (
                              <div className="space-y-1 text-xs text-muted-foreground">
                                <div className="flex items-center gap-2 truncate">
                                  <Mail className="h-3 w-3 text-primary shrink-0" />
                                  <span className="truncate">{c.gmail}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <Phone className="h-3 w-3 text-primary shrink-0" />
                                  {c.phone}
                                </div>
                              </div>
                            ) : (
                              <div className="text-[11px] text-muted-foreground">
                                {user ? "Contact visible to admins" : "Sign in to view contact"}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
