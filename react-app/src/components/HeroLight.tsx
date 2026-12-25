/**
 * The warm light behind the home page's opening (same colours, beams and movement),
 * for the top of other pages. It fades into the page colour, so the parent only needs `relative`.
 */
export default function HeroLight() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 h-[max(100vh,680px)] overflow-hidden [mask-image:linear-gradient(#000_45%,transparent)]"
    >
      <div className="absolute inset-0 bg-[radial-gradient(122%_108%_at_52%_30%,#241811_0%,#160f09_46%,#0b0704_100%)]" />
      <div className="absolute left-[13%] top-[-25%] h-[160%] w-[180px] rotate-[16deg] bg-[linear-gradient(rgba(210,171,110,0.16),rgba(210,171,110,0.02)_60%,transparent)] blur-[26px] [animation:lumDrift_12s_ease-in-out_infinite] motion-reduce:[animation:none]" />
      <div className="absolute left-[32%] top-[-25%] h-[160%] w-[120px] rotate-[16deg] bg-[linear-gradient(rgba(247,233,208,0.12),transparent_62%)] blur-[30px] [animation:lumDrift_15s_ease-in-out_infinite_2s] motion-reduce:[animation:none]" />
      <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_18%_42%,rgba(179,120,74,0.16)_0%,transparent_46%)] [animation:lumBreathe_9s_ease-in-out_infinite] motion-reduce:[animation:none]" />
    </div>
  );
}
