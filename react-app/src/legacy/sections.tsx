/* The home page sections staff change in the admin panel. The look is the original markup of HomeMarkup.tsx;
   only the words, photos and how many there are come from the data. motion.ts finds its parts by the data-* names. */
import type { SiteFamily, SiteGallery, SiteImage, SitePiece, SiteProject } from '@site';

const bg = (x: { images: SiteImage[] }) => (x.images[0] ? `url('${x.images[0].src}')` : undefined);
const at = (x: { focus: { x: number; y: number } }) => `${x.focus.x}% ${x.focus.y}%`;
const nn = (i: number) => String(i + 1).padStart(2, '0');

/** Two in the first row, narrow and wide. Then two, wide and narrow, or three with the middle one wider. */
function Family({ x, i, three }: { x: SiteFamily; i: number; three: boolean }) {
  const wide = i === 1 || i === (three ? 3 : 2);
  const arrow = wide;
  return (
        <div data-hg="proj" style={{ position: 'relative', flex: three && i > 1 ? (wide ? '1.3 1 340px' : '1 1 280px') : wide ? '1.6 1 420px' : '1 1 300px', minHeight: 'clamp(320px,52vh,540px)' }}>
          <div style={{ position: 'absolute', inset: '0', borderRadius: '22px', overflow: 'hidden', border: '1px solid rgba(176,162,141,0.12)', background: '#1e1812' }}>
            <div data-hg-img="" style={{ position: 'absolute', inset: '0', backgroundImage: bg(x), backgroundSize: 'cover', backgroundPosition: at(x), transition: 'transform 1.2s ease' }}></div>
            <div aria-hidden="true" style={{ position: 'absolute', inset: '0', background: 'linear-gradient(transparent 45%,rgba(13,10,7,0.85))', pointerEvents: 'none' }}></div>
            <div style={{ position: 'absolute', left: '0', bottom: '0', zIndex: '2', width: '100%', padding: '1.8rem 2rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              <span style={{ fontFamily: "'Jost',sans-serif", fontWeight: '400', fontSize: '0.68rem', letterSpacing: '0.3em', textTransform: 'uppercase', color: '#d2ab6e' }}>{nn(i)}</span>
              <h3 style={{ fontFamily: "'Cormorant Garamond',serif", fontWeight: '400', fontSize: 'clamp(1.7rem,2.6vw,2.3rem)', lineHeight: '1.05' }}>{x.title}</h3>
              <p style={{ fontSize: '0.85rem', letterSpacing: '0.02em', color: '#b0a28d', maxWidth: '24em' }}>{x.data.text}</p>
            </div>
          </div>
          {arrow ? (
            <>
          <a className="lg11" href={`/gallery?cat=${x.data.cat}`} aria-label={`${x.title} in the gallery`} style={{ position: 'absolute', top: '0', right: '0', width: '106px', height: '106px', background: '#14100c', borderBottomLeftRadius: '26px', display: 'grid', placeItems: 'center', zIndex: '3', cursor: 'pointer' }} >
            <span data-hg-arrow="" style={{ width: '58px', height: '58px', borderRadius: '50%', background: '#b3784a', display: 'grid', placeItems: 'center', transition: 'transform 0.5s cubic-bezier(0.16,1,0.3,1)' }}>
              <svg width="19" height="19" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M5.5 14.5 L14.5 5.5 M7.5 5.5 H14.5 V12.5" stroke="#14100c" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"></path></svg>
            </span>
          </a>
          <span aria-hidden="true" style={{ position: 'absolute', top: '0', right: '106px', width: '26px', height: '26px', background: 'radial-gradient(circle at 0 100%,transparent 25px,#14100c 26px)', zIndex: '3', pointerEvents: 'none' }}></span>
          <span aria-hidden="true" style={{ position: 'absolute', top: '106px', right: '0', width: '26px', height: '26px', background: 'radial-gradient(circle at 0 100%,transparent 25px,#14100c 26px)', zIndex: '3', pointerEvents: 'none' }}></span>
            </>
          ) : null}
        </div>
  );
}

export function HomeCollections({ items, text }: { items: SiteFamily[]; text: string }) {
  return (
      <section id="collections" data-screen-label="Collections" style={{ padding: '0 clamp(1.5rem,5vw,4.5rem) clamp(5rem,12vh,9rem)' }}>
        <div data-reveal="" style={{ borderTop: '1px solid rgba(176,162,141,0.16)', paddingTop: '2.4rem', marginBottom: '3rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap-reverse', gap: '1.5rem 3rem' }}>
          <p style={{ maxWidth: '24em', fontSize: '0.85rem', lineHeight: '1.75', letterSpacing: '0.02em', color: '#b0a28d', paddingTop: '0.9rem' }}>{text}</p>
          <h2 style={{ fontFamily: "'Cormorant Garamond',serif", fontWeight: '300', fontSize: 'clamp(2.8rem,7vw,5.6rem)', lineHeight: '0.95', textAlign: 'right', marginLeft: 'auto' }}>Collections</h2>
        </div>
        {[items.slice(0, 2), items.slice(2, 5)].map((row, r) => (
          <div key={r} data-stagger="" style={{ display: 'flex', flexWrap: 'wrap', gap: '1.4rem', marginBottom: r ? undefined : '1.4rem' }}>
            {row.map((x, k) => <Family key={x.id} x={x} i={r * 2 + k} three={items.length > 4} />)}
          </div>
        ))}
      </section>
  );
}

/** Row by row, how wide each photo is for its height. Eight pieces fill 2 + 3 + 3; fewer are spread so no row looks empty. */
const TWO = [1.5, 0.72], TWO_B = [0.72, 1.5], THREE = [0.75, 1.3, 0.75], THREE_B = [0.75, 1.5, 0.75];
const ROWS: Record<number, number[][]> = {
  1: [[1.5]], 2: [TWO], 3: [THREE], 4: [TWO, TWO_B], 5: [TWO, THREE], 6: [THREE, THREE_B], 7: [TWO, THREE, TWO_B], 8: [TWO, THREE, THREE_B],
};

function Piece({ x, i, ratio }: { x: SitePiece; i: number; ratio: number }) {
  return (
          <article data-hg="work" style={{ display: 'flex', flexDirection: 'column', flex: `${ratio} 1 ${Math.round(ratio * 215)}px`, minWidth: 'min(100%,250px)', maxWidth: ratio < 1 ? 'min(100%,440px)' : undefined }}>
            <div data-hg-stage="" style={{ aspectRatio: String(ratio), borderRadius: '18px', border: '1px solid rgba(176,162,141,0.14)', position: 'relative', overflow: 'hidden', background: '#1e1812', transition: 'border-color 0.5s' }}>
              <div className="lg13" data-hg-img="" style={{ position: 'absolute', inset: '0', backgroundImage: bg(x), backgroundSize: 'cover', backgroundPosition: at(x), transition: 'transform 1.4s cubic-bezier(0.16,1,0.3,1)' }} ></div>
              <div aria-hidden="true" style={{ position: 'absolute', inset: '0', background: 'linear-gradient(rgba(13,10,7,0) 62%,rgba(13,10,7,0.42))', pointerEvents: 'none' }}></div>
              <span aria-hidden="true" style={{ position: 'absolute', top: '1.1rem', right: '1.3rem', fontFamily: "'Cormorant Garamond',serif", fontStyle: 'italic', fontSize: '1.05rem', color: 'rgba(241,233,219,0.72)', letterSpacing: '0.08em' }}>{nn(i)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '1.2rem', marginTop: '1.3rem' }}>
              <div>
                <span style={{ display: 'block', fontSize: '0.66rem', letterSpacing: '0.2em', textTransform: 'uppercase', color: '#b3784a', marginBottom: '0.45rem' }}>{x.data.label}</span>
                <h3 style={{ fontFamily: "'Cormorant Garamond',serif", fontWeight: '400', fontSize: ratio < 1 ? '1.45rem' : '1.7rem', marginBottom: '0.2rem' }}>{x.title}</h3>
                <p style={{ fontSize: '0.8rem', letterSpacing: '0.04em', color: '#b0a28d', margin: '0' }}>{x.data.spec}</p>
              </div>
              <span data-hg-enq="" style={{ flex: 'none', fontSize: '0.72rem', letterSpacing: '0.18em', textTransform: 'uppercase', color: '#b3784a', opacity: '0', transform: 'translateY(6px)', transition: 'opacity 0.45s,transform 0.45s', paddingBottom: '0.2rem' }}>View →</span>
            </div>
          </article>
  );
}

export function HomePieces({ items }: { items: SitePiece[] }) {
  const rows = ROWS[items.length] ?? ROWS[8]!;
  let n = 0;
  return (
      <section id="current" data-screen-label="Selected pieces" style={{ padding: '0 clamp(1.5rem,5vw,4.5rem) clamp(5rem,12vh,9rem)' }}>
        <div data-reveal="" style={{ borderTop: '1px solid rgba(176,162,141,0.16)', paddingTop: '2.4rem', marginBottom: '3rem' }}>
          <span style={{ display: 'block', marginBottom: '1rem', fontFamily: "'Jost',sans-serif", fontWeight: '400', fontSize: '0.72rem', letterSpacing: '0.34em', textTransform: 'uppercase', color: '#b3784a' }}>Selected pieces</span>
          <h2 style={{ fontFamily: "'Cormorant Garamond',serif", fontWeight: '300', fontSize: 'clamp(1.8rem,4vw,3rem)' }}>From the current collection</h2>
        </div>
        {rows.map((row, r) => (
          <div key={r} data-stagger="" style={{ display: 'flex', flexWrap: 'wrap', gap: '2.2rem', alignItems: 'flex-start', marginBottom: r < rows.length - 1 ? '2.6rem' : undefined }}>
            {row.map((ratio) => {
              const i = n++;
              const x = items[i];
              return x ? <Piece key={x.id} x={x} i={i} ratio={ratio} /> : null;
            })}
          </div>
        ))}
      </section>
  );
}

export const projectLine = (x: SiteProject) => [x.data.type, x.data.loc].filter(Boolean).join(' · ');
/** The same projects in the shape motion.ts reads for the scrolling scene and the details window. */
export const toMotion = (items: SiteProject[]) =>
  items.map((x) => ({ cat: projectLine(x), name: x.title, imgs: x.images.map((m) => m.src), img: x.images[0]?.src, loc: x.data.loc, year: x.data.year, scope: x.data.scope, fin: x.data.fin, desc: x.data.desc }));

export function HomeProjects({ items }: { items: SiteProject[] }) {
  const first = items[0];
  return (
      <section id="projects" data-screen-label="Projects" style={{ marginBottom: 'clamp(5rem,12vh,9rem)' }}>
        <div data-pj-cinema="" data-wide-only="" data-wide-disp="block" style={{ position: 'relative', height: `${100 + items.length * 70}vh` }}>
        <div data-pj-sticky="" style={{ position: 'absolute', top: '0', left: '0', right: '0', height: '100vh', overflow: 'hidden', background: '#0e0c09', willChange: 'transform' }}>
          {items.map((x, i) => (
          <div key={x.id} data-pj-layer={i} style={{ position: 'absolute', inset: '0', zIndex: i + 1, clipPath: i ? 'inset(0 0 100% 0)' : 'inset(0 0 0 0)', willChange: 'clip-path' }}>
            <div data-pj-img="" style={{ position: 'absolute', inset: '-3.5% 0', backgroundImage: bg(x), backgroundSize: 'cover', backgroundPosition: at(x), willChange: 'transform', transform: 'scale(1.02)' }}></div>
            <div aria-hidden="true" style={{ position: 'absolute', inset: '0', background: 'linear-gradient(105deg,rgba(13,10,7,0.72) 0%,rgba(13,10,7,0.18) 50%,rgba(13,10,7,0.5) 100%)', pointerEvents: 'none' }}></div>
            <div aria-hidden="true" style={{ position: 'absolute', inset: '0', background: 'linear-gradient(rgba(13,10,7,0.25) 0%,rgba(13,10,7,0) 30%,rgba(13,10,7,0) 52%,rgba(13,10,7,0.88) 100%)', pointerEvents: 'none' }}></div>
          </div>
          ))}
          <div data-pj-sweep="" aria-hidden="true" style={{ position: 'absolute', top: '-25%', bottom: '-25%', left: '-45%', width: '38%', zIndex: '9', background: 'linear-gradient(100deg,transparent,rgba(240,214,166,0.10) 42%,rgba(240,214,166,0.20) 50%,rgba(240,214,166,0.10) 58%,transparent)', transform: 'skewX(-14deg)', pointerEvents: 'none' }}></div>
          <div style={{ position: 'absolute', top: '0', left: '0', right: '0', zIndex: '10', display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 'clamp(5.2rem,9vh,6.5rem) clamp(1.5rem,5vw,4.5rem) 0', pointerEvents: 'none' }}>
            <span style={{ fontFamily: "'Jost',sans-serif", fontWeight: '400', fontSize: '0.72rem', letterSpacing: '0.34em', textTransform: 'uppercase', color: '#d2ab6e' }}>Projects — where the work lives</span>
            <div style={{ flex: 'none', textAlign: 'right' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.45rem', justifyContent: 'flex-end', marginBottom: '0.9rem' }}>
                <span data-pj-num="" style={{ display: 'inline-block', fontFamily: "'Cormorant Garamond',serif", fontStyle: 'italic', fontWeight: '400', fontSize: '2.4rem', color: '#f1e9db', lineHeight: '1' }}>01</span>
                <span style={{ fontFamily: "'Cormorant Garamond',serif", fontStyle: 'italic', fontSize: '1.15rem', color: '#b0a28d' }}>/ {nn(items.length - 1)}</span>
              </div>
              <div aria-hidden="true" style={{ width: 'clamp(90px,12vw,150px)', height: '1px', background: 'rgba(176,162,141,0.25)' }}>
                <div data-pj-prog="" style={{ width: '100%', height: '100%', background: '#b3784a', transform: 'scaleX(0)', transformOrigin: 'left center' }}></div>
              </div>
            </div>
          </div>
          <nav data-pj-rail="" data-wide-only="" data-wide-disp="flex" aria-label="Projects" style={{ position: 'absolute', right: 'clamp(1.5rem,4vw,4.2rem)', top: '50%', transform: 'translateY(-50%)', zIndex: '10', display: 'flex', flexDirection: 'column', gap: '1.05rem', textAlign: 'right' }}>
            {items.map((x, i) => (
            <button className="lg21" key={x.id} data-pj-jump={i} type="button" style={{ background: 'none', border: 'none', padding: '0', cursor: 'pointer', fontFamily: "'Jost',sans-serif", fontSize: '0.72rem', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'rgba(241,233,219,0.4)', display: 'flex', alignItems: 'center', gap: '0.65rem', justifyContent: 'flex-end', transition: 'color 0.4s' }} >
              <span data-pj-dash="" aria-hidden="true" style={{ display: 'inline-block', width: '12px', height: '1px', background: 'rgba(176,162,141,0.35)', transition: 'width 0.5s cubic-bezier(0.16,1,0.3,1),background 0.5s' }}></span>
              <span>{x.title}</span>
            </button>
            ))}
          </nav>
          <div style={{ position: 'absolute', left: '0', right: '0', bottom: '0', zIndex: '10', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '2rem', padding: '0 clamp(1.5rem,5vw,4.5rem) clamp(2.2rem,6vh,4rem)', pointerEvents: 'none' }}>
            <div style={{ maxWidth: '72%' }}>
              <span data-pj-cat="" style={{ display: 'block', marginBottom: '1rem', fontFamily: "'Jost',sans-serif", fontWeight: '400', fontSize: '0.74rem', letterSpacing: '0.3em', textTransform: 'uppercase', color: '#d2ab6e' }}>{first ? projectLine(first) : ''}</span>
              <h3 data-pj-title="" style={{ fontFamily: "'Cormorant Garamond',serif", fontWeight: '300', fontSize: 'clamp(2.2rem,5.6vw,4.8rem)', lineHeight: '1.02', letterSpacing: '-0.01em', color: '#f1e9db', margin: '0' }}>{first?.title}</h3>
              <button className="lg27" data-pj-open="" type="button" style={{ pointerEvents: 'auto', alignSelf: 'flex-start', marginTop: '1.3rem', background: 'none', border: '1px solid rgba(210,171,110,0.5)', color: '#f1e9db', padding: '0.75rem 1.6rem', borderRadius: '999px', fontFamily: "'Jost',sans-serif", fontSize: '0.7rem', letterSpacing: '0.22em', textTransform: 'uppercase', cursor: 'pointer', transition: 'background 0.4s,border-color 0.4s' }} >Project details →</button>
            </div>
          </div>
        </div>
        </div>
        <div data-narrow-only="" data-narrow-disp="block" style={{ display: 'none', padding: '0 clamp(1.5rem,5vw,4.5rem)' }}>
          <div style={{ borderTop: '1px solid rgba(176,162,141,0.16)', paddingTop: '2.4rem', marginBottom: '2.4rem' }}>
            <span style={{ display: 'block', marginBottom: '1rem', fontFamily: "'Jost',sans-serif", fontWeight: '400', fontSize: '0.72rem', letterSpacing: '0.34em', textTransform: 'uppercase', color: '#b3784a' }}>Projects</span>
            <h2 style={{ fontFamily: "'Cormorant Garamond',serif", fontWeight: '300', fontSize: 'clamp(1.8rem,4vw,3rem)' }}>Where the work lives</h2>
          </div>
          {items.map((x, i) => (
          <article key={x.id} style={{ marginBottom: '2.4rem' }}>
            <button data-pj-mopen={i} type="button" style={{ display: 'block', width: '100%', background: 'none', border: 'none', padding: '0', cursor: 'pointer', textAlign: 'left', color: 'inherit', font: 'inherit' }}>
              <span style={{ display: 'block', aspectRatio: '4/3', borderRadius: '16px', overflow: 'hidden', border: '1px solid rgba(176,162,141,0.14)', background: '#1e1812' }}><span style={{ display: 'block', width: '100%', height: '100%', backgroundImage: bg(x), backgroundSize: 'cover', backgroundPosition: at(x) }}></span></span>
              <span style={{ display: 'block', marginTop: '1.1rem', fontFamily: "'Jost',sans-serif", fontSize: '0.68rem', letterSpacing: '0.26em', textTransform: 'uppercase', color: '#d2ab6e' }}>{projectLine(x)}</span>
              <span style={{ display: 'block', marginTop: '0.4rem', fontFamily: "'Cormorant Garamond',serif", fontWeight: '300', fontSize: '1.9rem', lineHeight: '1.05', color: '#f1e9db' }}>{x.title}</span>
              <span style={{ display: 'inline-block', marginTop: '0.7rem', fontSize: '0.72rem', letterSpacing: '0.2em', textTransform: 'uppercase', color: '#b3784a', borderBottom: '1px solid rgba(179,120,74,0.4)', paddingBottom: '2px' }}>Project details →</span>
            </button>
          </article>
          ))}
        </div>
      </section>
  );
}

function Shot({ x }: { x: SiteGallery }) {
  const m = x.images[0];
  return (
    <div style={{ flex: 'none', height: '100%', aspectRatio: m ? (m.w / m.h).toFixed(3) : '1', borderRadius: '14px', overflow: 'hidden', background: '#1e1812' }}>
      <div style={{ width: '100%', height: '100%', backgroundImage: bg(x), backgroundSize: 'cover', backgroundPosition: 'center' }}></div>
    </div>
  );
}

/** The first fourteen photos drift in two rows; with fewer, they repeat so the rows still fill a wide screen. */
export function HomeGallery({ items }: { items: SiteGallery[] }) {
  const some = items.slice(0, 14);
  const fill = (row: SiteGallery[]) => (row.length ? Array.from({ length: Math.max(7, row.length) }, (_, k) => row[k % row.length]!) : []);
  const upper = fill(some.slice(0, Math.ceil(some.length / 2)));
  const lower = fill(some.length > 1 ? some.slice(Math.ceil(some.length / 2)) : some);
  return (
      <section id="gallery" data-screen-label="Gallery" style={{ padding: 'clamp(5rem,12vh,9rem) 0 0' }}>
        <div data-reveal="" style={{ borderTop: '1px solid rgba(176,162,141,0.16)', margin: '0 clamp(1.5rem,5vw,4.5rem)', paddingTop: '2.4rem', marginBottom: '3rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <span style={{ display: 'block', marginBottom: '1rem', fontFamily: "'Jost',sans-serif", fontWeight: '400', fontSize: '0.72rem', letterSpacing: '0.34em', textTransform: 'uppercase', color: '#b3784a' }}>Gallery</span>
            <h2 style={{ fontFamily: "'Cormorant Garamond',serif", fontWeight: '300', fontSize: 'clamp(1.8rem,4vw,3rem)' }}>From our clients’ homes</h2>
          </div>
          <span style={{ fontFamily: "'Cormorant Garamond',serif", fontWeight: '300', fontSize: '1.1rem', color: '#b0a28d' }}>{items.length} photographs, installed &amp; lit</span>
        </div>
        <a data-gal-strip="" href="/gallery" aria-label="Open the full gallery" style={{ display: 'block', position: 'relative', overflow: 'hidden', paddingBottom: 'clamp(5rem,12vh,9rem)', WebkitMaskImage: 'linear-gradient(90deg,transparent,#000 5%,#000 95%,transparent)', maskImage: 'linear-gradient(90deg,transparent,#000 5%,#000 95%,transparent)', cursor: 'pointer' }}>
          <div data-gal-row="-1" data-gal-speed="0.5" style={{ display: 'flex', gap: '1.3rem', width: 'max-content', height: 'clamp(200px,24vw,290px)', willChange: 'transform', marginBottom: '1.3rem' }}>
            {upper.map((x, k) => <Shot key={k} x={x} />)}
            <div aria-hidden="true" style={{ display: 'flex', gap: '1.3rem', height: '100%' }}>
              {upper.map((x, k) => <Shot key={k} x={x} />)}
            </div>
          </div>
          <div data-gal-row="1" data-gal-speed="0.38" style={{ display: 'flex', gap: '1.3rem', width: 'max-content', height: 'clamp(200px,24vw,290px)', willChange: 'transform' }}>
            {lower.map((x, k) => <Shot key={k} x={x} />)}
            <div aria-hidden="true" style={{ display: 'flex', gap: '1.3rem', height: '100%' }}>
              {lower.map((x, k) => <Shot key={k} x={x} />)}
            </div>
          </div>
          <span data-gal-cta="" style={{ position: 'absolute', left: '50%', top: 'calc(50% - clamp(2.5rem,6vh,4.5rem))', transform: 'translate(-50%,-50%)', zIndex: '3', display: 'inline-flex', alignItems: 'center', gap: '0.8rem', whiteSpace: 'nowrap', padding: '1.1rem 2.4rem', borderRadius: '999px', border: '1px solid rgba(210,171,110,0.55)', background: 'rgba(13,10,7,0.62)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)', fontSize: '0.78rem', letterSpacing: '0.22em', textTransform: 'uppercase', color: '#f1e9db', transition: 'background 0.45s,border-color 0.45s,transform 0.45s cubic-bezier(0.16,1,0.3,1)', boxShadow: '0 24px 60px rgba(0,0,0,0.5)' }}>Explore the gallery<span aria-hidden="true" style={{ fontSize: '1rem', lineHeight: '1' }}>→</span></span>
        </a>
      </section>
  );
}
