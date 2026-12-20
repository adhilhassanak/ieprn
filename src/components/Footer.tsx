import { Link } from "react-router-dom";
import { Instagram, Facebook, Linkedin, Mail, Sparkles } from "lucide-react";
import { COMMUNITY_LIST } from "@/lib/communities";

const socialIcon = (k: "instagram" | "facebook" | "linkedin") => {
  if (k === "instagram") return Instagram;
  if (k === "facebook") return Facebook;
  return Linkedin;
};

export const Footer = () => {
  return (
    <footer className="mt-12 sm:mt-20 border-t border-border bg-card/80 backdrop-blur-md">
      <div className="container py-8 sm:py-12">
        <div className="row g-4">
          <div className="col-12 col-sm-6 col-lg-3 space-y-3">
            <Link to="/" className="inline-flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-emerald text-primary-foreground shadow-sm">
                <Sparkles className="h-4 w-4" />
              </span>
              <span className="text-base font-bold text-foreground">
                I&amp;E <span className="text-primary">Community Portal</span>
              </span>
            </Link>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Empowering students through innovation, entrepreneurship, and community-driven events at the College of Engineering Perumon.
            </p>
          </div>

          <div className="col-12 col-sm-6 col-lg-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">
              Communities
            </h4>
            <ul className="space-y-2 text-sm text-foreground/85">
              {COMMUNITY_LIST.map((c) => (
                <li key={c.key} className="hover:text-primary transition-smooth">
                  <span className="font-medium text-foreground">{c.short}</span>
                  <span className="text-muted-foreground"> — {c.name}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="col-12 col-sm-6 col-lg-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">
              Follow Us
            </h4>
            <div className="space-y-2.5">
              {COMMUNITY_LIST.map((c) => (
                <div key={c.key} className="flex items-center gap-3">
                  <span className="text-xs font-medium w-14 text-muted-foreground">{c.short}</span>
                  <div className="flex items-center gap-1.5">
                    {(["instagram", "facebook", "linkedin"] as const).map((k) => {
                      const url = c.social[k];
                      if (!url) return null;
                      const Icon = socialIcon(k);
                      return (
                        <a
                          key={k}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${c.short} on ${k}`}
                          className="grid h-8 w-8 place-items-center rounded-lg border border-border bg-secondary/70 text-muted-foreground hover:text-primary hover:border-primary/60 hover:bg-primary/10 transition-smooth"
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </a>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="col-12 col-sm-6 col-lg-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">
              Faculty Coordinator
            </h4>
            <div className="rounded-xl border border-border bg-secondary/60 p-4">
              <p className="text-sm font-semibold text-foreground">Ms Beenu Mary</p>
              <p className="text-xs text-muted-foreground mt-0.5">Asst. Professor, EEE Dept</p>
              <a
                href="mailto:ieprn.coep@gmail.com"
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
              >
                <Mail className="h-3.5 w-3.5" /> Contact Coordinator
              </a>
            </div>
          </div>
        </div>
      </div>

      <div className="border-t border-border/80 bg-secondary/25">
        <div className="container py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>© {new Date().getFullYear()} College of Engineering Perumon · I&amp;E Community Portal</span>
          <div className="flex items-center gap-4">
            <Link to="/past-events" className="hover:text-primary transition-smooth">Past Events</Link>
            <Link to="/gallery" className="hover:text-primary transition-smooth">Gallery</Link>
            <Link to="/trust" className="hover:text-primary transition-smooth">Trust &amp; Security</Link>
          </div>
        </div>
      </div>
    </footer>
  );
};
