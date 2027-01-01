// Lit scene behind the landing hero phone (after a CashPod-style render, in Noble lime on the dark page):
// a soft ambient glow, a lens-flare star above the phone's top-right corner with thin rays (an X and one
// long horizontal), and a glowing oval platform under the phone. Decoration only: aria-hidden, no pointer
// events, fixed size (no layout shift). Only transform and opacity animate, and there is no blur filter:
// the rays get their soft edge from a static mask. Loops pause with the phone (data-run="0" on the
// figure). With prefers-reduced-motion every loop ends at once and the scene stays still.
// Mobile: rays, halo and glow at ~60% (the white core stays white), all smaller (shorter horizontal ray, narrower platform).

const LIME = 'var(--nb-signal-400)'
const lime = (pct: number) => `color-mix(in oklab, ${LIME} ${pct}%, transparent)`

// Bright at the star, fading out to both ends. The horizontal ray passes above the headline column,
// so beyond ~15% of its length from the centre it stays at or below 0.25.
const RAY = `linear-gradient(90deg, transparent 0%, ${lime(12)} 20%, ${lime(25)} 35%, ${lime(80)} 46%, #fff 50%, ${lime(80)} 54%, ${lime(25)} 65%, ${lime(12)} 80%, transparent 100%)`
const RAY_MASK = 'linear-gradient(to bottom, transparent 0%, #000 50%, transparent 100%)'

function Ray({ cls, angle }: { cls: string; angle: number }) {
  return (
    <span className={`absolute left-0 top-0 block -translate-x-1/2 -translate-y-1/2 ${cls}`}
      style={{ rotate: `${angle}deg`, background: RAY, maskImage: RAY_MASK, WebkitMaskImage: RAY_MASK }} />
  )
}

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

/** Sits last inside the phone figure (over the phone): the star and its rays. */
export function HeroFlare({ booked }: { booked: boolean }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute right-[4%] top-0 z-[3] h-0 w-0">
      <div className="nb-flare-rays absolute left-0 top-0 opacity-60 md:opacity-100">
        <div className={`nb-flare-flicker transition-opacity duration-[800ms] ${booked ? 'opacity-100' : 'opacity-85'}`}>
          <Ray cls="h-[5px] w-[720px] md:h-[6px] md:w-[1800px]" angle={0} />
          <Ray cls="h-[4px] w-[300px] md:h-[5px] md:w-[520px]" angle={38} />
          <Ray cls="h-[4px] w-[300px] md:h-[5px] md:w-[520px]" angle={-38} />
        </div>
      </div>
      {/* halo and white core */}
      <span className="absolute left-0 top-0 h-[90px] w-[90px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-60 md:h-[120px] md:w-[120px] md:opacity-100"
        style={{ background: `radial-gradient(closest-side, ${lime(55)}, ${lime(18)} 45%, transparent)` }} />
      <span className="absolute left-0 top-0 h-[10px] w-[10px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white"
        style={{ boxShadow: `0 0 6px 2px #fff, 0 0 18px 6px ${lime(70)}` }} />
      {/* a short flash each time the flow reaches "Booked" (the class restarts the animation) */}
      <span className={`absolute left-0 top-0 h-[140px] w-[140px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-0 md:h-[200px] md:w-[200px] ${booked ? 'nb-flare-flash' : ''}`}
        style={{ background: `radial-gradient(closest-side, #fff, ${lime(60)} 30%, transparent)` }} />
    </div>
  )
}
