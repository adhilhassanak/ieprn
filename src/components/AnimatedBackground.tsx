export const AnimatedBackground = () => (
  <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
    <div className="absolute inset-0 grid-pattern opacity-60" />
    <div className="absolute -top-32 -left-32 h-[26rem] w-[26rem] rounded-full bg-primary/10 blur-[110px]" />
    <div className="absolute top-1/4 -right-32 h-[24rem] w-[24rem] rounded-full bg-gold/10 blur-[120px]" />
    <div className="absolute -bottom-32 left-1/3 h-80 w-80 rounded-full bg-primary/8 blur-[110px]" />
  </div>
);
