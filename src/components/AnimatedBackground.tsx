export const AnimatedBackground = () => (
  <div
    aria-hidden="true"
    className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-gradient-to-br from-[#f8fbff] via-[#f1f6ff] to-[#ffffff] dark:bg-none"
  >
    {/* Subtle grid texture */}
    <div className="absolute inset-0 grid-pattern opacity-45 dark:opacity-50" />

    {/* Soft ambient top lighting glow */}
    <div className="animate-ambient-pulse absolute -top-24 left-1/2 -translate-x-1/2 h-[22rem] w-[72rem] max-w-[140vw] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(219,234,254,0.65),rgba(240,247,255,0.2)_55%,transparent_75%)] dark:hidden" />

    {/* Slowly drifting soft blue & white gradient blobs */}
    <div className="animate-blob-slow absolute -top-32 -left-28 h-[24rem] w-[24rem] sm:h-[32rem] sm:w-[32rem] rounded-full bg-gradient-to-br from-sky-200/45 via-blue-100/40 to-white/30 blur-[64px] sm:blur-[92px] dark:from-primary/10 dark:via-primary/5 dark:to-transparent" />
    <div className="animate-blob-slower absolute top-[18%] -right-32 h-[22rem] w-[22rem] sm:h-[30rem] sm:w-[30rem] rounded-full bg-gradient-to-bl from-blue-200/40 via-indigo-100/35 to-white/25 blur-[68px] sm:blur-[96px] dark:from-gold/10 dark:via-gold/5 dark:to-transparent" />
    <div className="animate-blob-drift absolute -bottom-32 left-[22%] h-[20rem] w-[20rem] sm:h-[26rem] sm:w-[26rem] rounded-full bg-gradient-to-tr from-sky-100/50 via-blue-100/35 to-indigo-50/30 blur-[64px] sm:blur-[92px] dark:from-primary/8 dark:via-transparent dark:to-transparent" />
    <div className="animate-blob-slower hidden md:block absolute top-[48%] left-[12%] h-64 w-64 rounded-full bg-white/70 blur-[56px] dark:hidden" />

    {/* Gentle floating translucent shapes (light theme only, desktop/tablet) */}
    <div className="animate-shape-float hidden sm:block absolute top-[16%] left-[8%] h-24 w-24 rounded-3xl border border-blue-200/45 bg-white/35 shadow-[0_8px_32px_rgba(59,130,246,0.06)] backdrop-blur-[2px] rotate-12 dark:hidden" />
    <div className="animate-shape-float-reverse hidden md:block absolute top-[58%] right-[9%] h-32 w-32 rounded-full border border-sky-200/50 bg-gradient-to-br from-white/45 to-blue-100/20 shadow-[0_10px_36px_rgba(37,99,235,0.05)] backdrop-blur-[2px] dark:hidden" />
    <div className="animate-shape-float hidden lg:block absolute bottom-[14%] left-[42%] h-16 w-16 rounded-2xl border border-indigo-200/40 bg-white/30 rotate-45 dark:hidden" />
  </div>
);
