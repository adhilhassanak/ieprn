import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { motion } from "framer-motion";

type H = { id: string; image_url: string; caption: string | null };

export const HighlightsGrid = () => {
  const [items, setItems] = useState<H[]>([]);
  const [open, setOpen] = useState<H | null>(null);

  useEffect(() => {
    supabase
      .from("highlights")
      .select("id, image_url, caption")
      .order("created_at", { ascending: false })
      .limit(12)
      .then(({ data }) => setItems(data ?? []));
  }, []);

  if (items.length === 0) return null;

  return (
    <section className="py-10 sm:py-16 border-t border-border/60 bg-card/30">
      <div className="container">
        <div className="text-center max-w-2xl mx-auto mb-6 sm:mb-10">
          <p className="text-xs font-semibold uppercase tracking-wider text-gold">
            Campus Moments
          </p>
          <h2 className="mt-1 text-2xl sm:text-3xl md:text-4xl font-bold text-foreground">
            From our <span className="text-gradient-gold">past events</span>
          </h2>
          <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm text-muted-foreground">
            Snapshots of what our student communities have built together.
          </p>
        </div>

        <div className="row g-2 g-sm-3">
          {items.map((h, i) => (
            <div key={h.id} className="col-6 col-md-4 col-lg-3">
              <motion.button
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.04 }}
                onClick={() => setOpen(h)}
                className="group relative w-full aspect-square overflow-hidden rounded-xl sm:rounded-2xl border border-border bg-card shadow-sm hover:border-primary/50 hover:shadow-elevated transition-smooth"
              >
                <img
                  src={h.image_url}
                  alt={h.caption ?? "highlight"}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                {h.caption && (
                  <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-transparent text-left text-xs font-medium text-white opacity-0 group-hover:opacity-100 transition-opacity">
                    {h.caption}
                  </div>
                )}
              </motion.button>
            </div>
          ))}
        </div>

        {open && (
          <button
            onClick={() => setOpen(null)}
            className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-6"
          >
            <div className="max-w-3xl w-full flex flex-col items-center">
              <img
                src={open.image_url}
                alt={open.caption ?? "highlight"}
                className="max-h-[82vh] max-w-full rounded-2xl shadow-2xl border border-border bg-card"
              />
              {open.caption && (
                <div className="mt-3 rounded-xl bg-card border border-border px-4 py-2 text-sm font-medium text-foreground shadow-lg">
                  {open.caption}
                </div>
              )}
            </div>
          </button>
        )}
      </div>
    </section>
  );
};
