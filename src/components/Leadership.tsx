import { useFaculty, usePrincipal } from "@/hooks/useFaculty";
import { Mail, Phone, UserCircle2 } from "lucide-react";

/**
 * Unified Leadership block — renders Principal first, then Faculty cards
 * ordered by priority. Execom members are rendered separately via PublicExecom.
 */
export const Leadership = () => {
  const { principal } = usePrincipal();
  const { faculty } = useFaculty(true);

  if (!principal && faculty.length === 0) return null;

  return (
    <section id="leadership" className="py-10 sm:py-16 border-t border-border/60 bg-card/30">
      <div className="container">
        <div className="text-center max-w-2xl mx-auto mb-7 sm:mb-10">
          <p className="text-xs font-semibold uppercase tracking-wider text-gold">
            Guidance &amp; Mentorship
          </p>
          <h2 className="mt-1 text-2xl sm:text-3xl md:text-4xl font-bold text-foreground">
            Our <span className="text-gradient-gold">Leadership</span>
          </h2>
          <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm text-muted-foreground">
            Principal &middot; Faculty Leads &middot; Faculty Coordinators
          </p>
        </div>

        {principal && (
          <div className="max-w-lg mx-auto mb-6 sm:mb-10">
            <div className="glass-strong rounded-2xl p-5 sm:p-6 text-center border-gold/30">
              {principal.photo_url ? (
                <img
                  src={principal.photo_url}
                  alt={principal.name}
                  className="h-20 w-20 sm:h-24 sm:w-24 rounded-full object-cover mx-auto ring-4 ring-gold/15 border border-gold/30"
                />
              ) : (
                <div className="h-20 w-20 sm:h-24 sm:w-24 rounded-full bg-secondary grid place-items-center mx-auto">
                  <UserCircle2 className="h-10 w-10 sm:h-12 sm:w-12 text-muted-foreground" />
                </div>
              )}
              <div className="mt-3 sm:mt-4 text-lg sm:text-xl font-bold text-foreground">{principal.name}</div>
              <div className="inline-block mt-1 rounded-full bg-gold/10 px-3 py-0.5 text-xs font-semibold text-gold">
                {principal.designation ?? "Principal"}
              </div>
              {(principal.email || principal.phone) && (
                <div className="mt-4 pt-3 border-t border-border/70 flex flex-wrap items-center justify-center gap-4 text-xs text-muted-foreground">
                  {principal.email && (
                    <span className="inline-flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 text-primary" />
                      {principal.email}
                    </span>
                  )}
                  {principal.phone && (
                    <span className="inline-flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-primary" />
                      {principal.phone}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {faculty.length > 0 && (
          <div className="row g-3 g-sm-4">
            {faculty.map((f) => (
              <div key={f.id} className="col-12 col-sm-6 col-lg-3">
                <div className="glass-card flex h-full flex-col rounded-2xl p-3.5 sm:p-4">
                  <div className="flex items-center gap-3">
                    {f.photo_url ? (
                      <img
                        src={f.photo_url}
                        alt={f.name}
                        loading="lazy"
                        className="h-12 w-12 sm:h-14 sm:w-14 rounded-xl object-cover border border-border shrink-0"
                      />
                    ) : (
                      <div className="h-12 w-12 sm:h-14 sm:w-14 rounded-xl bg-secondary grid place-items-center shrink-0">
                        <UserCircle2 className="h-6 w-6 sm:h-7 sm:w-7 text-muted-foreground" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-foreground truncate">{f.name}</div>
                      {f.designation && (
                        <div className="text-xs font-medium text-gold truncate">{f.designation}</div>
                      )}
                      {f.department && (
                        <div className="text-[11px] text-muted-foreground truncate">{f.department}</div>
                      )}
                    </div>
                  </div>
                  {(f.email || f.phone) && (
                    <div className="mt-auto pt-3 border-t border-border/60 space-y-1 text-xs text-muted-foreground">
                      {f.email && (
                        <div className="flex items-center gap-2 truncate">
                          <Mail className="h-3 w-3 text-primary shrink-0" />
                          <span className="truncate">{f.email}</span>
                        </div>
                      )}
                      {f.phone && (
                        <div className="flex items-center gap-2">
                          <Phone className="h-3 w-3 text-primary shrink-0" />
                          {f.phone}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
