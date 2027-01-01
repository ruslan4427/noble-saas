// Soft lime glow behind the landing hero phone, on the dark page. Decoration only: aria-hidden, no pointer
// events, fixed size (no layout shift). Only transform and opacity animate, no blur filter. It breathes
// 0.18 <-> 0.25 (0.28 on "Booked"), pauses with the phone (data-run="0" on the figure) and, with
// prefers-reduced-motion, stays still at 0.2. Wide enough to spill past the phone and the cards, and tall
// enough to reach the top of the page under the see-through header, but it fades out before the headline. Mobile: x0.6.

const LIME = 'var(--nb-signal-400)'

/** Sits first inside the phone figure (z-0), behind the phone. */
export function HeroGlow({ booked }: { booked: boolean }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 opacity-60 md:opacity-100">
      {/* x1.12 on Booked: 0.25 -> 0.28 at the peak */}
      <div className={`nb-glow-boost absolute inset-0 transition-opacity duration-[1120ms] ${booked ? 'opacity-100' : 'opacity-[0.893]'}`}>
        <div className="nb-glow-a absolute left-1/2 top-1/2 -ml-[320px] -mt-[520px] h-[1040px] w-[640px] rounded-full md:-ml-[500px] md:-mt-[760px] md:h-[1520px] md:w-[1000px]"
          style={{ background: `radial-gradient(closest-side, ${LIME}, transparent)` }} />
      </div>
    </div>
  )
}
