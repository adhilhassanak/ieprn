export const AnimatedBackground = () => (
  <div
    aria-hidden="true"
    className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-gradient-to-br from-[#f8fafc] via-[#f1f6ff] to-[#ffffff] dark:bg-none"
  >
    <div className="absolute inset-0 grid-pattern opacity-40" />
    <div className="animate-blob-slow absolute -top-36 -left-32 h-[28rem] w-[28rem] rounded-full bg-sky-200/35 blur-[110px] dark:bg-primary/10" />
    <div className="animate-blob-slower absolute top-1/4 -right-32 h-[26rem] w-[26rem] rounded-full bg-blue-100/45 blur-[120px] dark:bg-gold/10" />
    <div className="animate-blob-slow absolute -bottom-32 left-1/3 h-80 w-80 rounded-full bg-indigo-100/35 blur-[110px] dark:bg-primary/8" />
    <div className="animate-blob-slower hidden md:block absolute top-1/2 left-1/4 h-48 w-48 rounded-full bg-white/60 blur-[60px] dark:bg-transparent" />
  </div>
);
