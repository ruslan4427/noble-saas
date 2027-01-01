// Lit scene behind the landing hero phone (after a CashPod-style render, in Noble lime on the dark page):
// a soft ambient glow and a glowing oval platform under the phone. Decoration only: aria-hidden, no pointer
// events, fixed size (no layout shift). Only transform and opacity animate, no blur filter. Loops pause with
// the phone (data-run="0" on the figure). With prefers-reduced-motion the scene stays still.
// Mobile: everything at ~60% and smaller (narrower platform).

const LIME = 'var(--nb-signal-400)'
const lime = (pct: number) => `color-mix(in oklab, ${LIME} ${pct}%, transparent)`

/** Sits first inside the phone figure (z-0) — the platform and glow stay behind the phone. */
export function HeroGlow({ booked }: { booked: boolean }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 opacity-60 md:opacity-100">
      {/* ambient: one wide radial glow, 0.12 ↔ 0.15 */}
      <div className="nb-glow-a absolute left-1/2 top-1/2 -ml-[300px] -mt-[380px] h-[760px] w-[600px] rounded-full md:-ml-[480px] md:-mt-[500px] md:h-[1000px] md:w-[960px]"
        style={{ background: `radial-gradient(closest-side, ${LIME}, transparent)` }} />

      {/* platform: a flat oval in perspective on the "floor", ~2.5x the phone's width, two rings */}
      <div className="absolute left-1/2 bottom-0 h-[130px] w-[560px] -translate-x-1/2 translate-y-1/2 md:h-[200px] md:w-[880px]">
        <div className={`nb-platform h-full w-full transition-opacity duration-[1120ms] ${booked ? 'opacity-100' : 'opacity-80'}`}>
          <div className="absolute inset-0 rounded-[50%]"
            style={{ border: `1px solid ${lime(30)}`, background: `radial-gradient(closest-side, ${lime(16)}, ${lime(6)} 60%, transparent)` }} />
          <div className="absolute inset-[22%] rounded-[50%]"
            style={{ border: `1px solid ${lime(45)}`, background: `radial-gradient(closest-side, ${lime(22)}, transparent)`, boxShadow: `0 0 24px ${lime(18)}` }} />
        </div>
      </div>
    </div>
  )
}
