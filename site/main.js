{
const $ = s => document.querySelector(s), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
$('#wall').onclick = e => { const b = e.target.closest('button'); if (!b) return; const t = b.querySelector('img').alt; $('#lbi').src = `img/${b.dataset.n}.webp`; $('#lbi').alt = $('#lbt').textContent = t; $('#lb').showModal(); };
$('#lb').onclick = e => e.target === $('#lb') && $('#lb').close();
const cmp = $('#cmp'), cmpr = $('#cmpr'); let cmpTouched = false;
const setCmp = v => { v = clamp(v, 0, 100); cmpr.value = v; cmp.style.setProperty('--x', v + '%'); };
cmpr.oninput = () => { cmpTouched = true; setCmp(+cmpr.value); };
const drag = e => { const r = cmp.getBoundingClientRect(); setCmp((e.clientX - r.left) / r.width * 100); };
cmp.onpointerdown = e => { cmpTouched = true; cmp.setPointerCapture(e.pointerId); drag(e); }; cmp.onpointermove = e => { if (cmp.hasPointerCapture(e.pointerId)) drag(e); };
document.querySelectorAll('.arr button').forEach(b => b.onclick = () => { const s = $('#' + b.dataset.for); s.scrollBy({ left: b.dataset.d * (s.firstElementChild.offsetWidth + 18) * 2, behavior: calm ? 'auto' : 'smooth' }); });
const menu = $('#menu'); $('#mb').onclick = () => menu.showModal(); menu.onclick = e => e.target.closest('a,button') && menu.close();

// quote form
$('#qf').onsubmit = async e => {
  e.preventDefault(); const f = e.target, say = t => $('#qo').textContent = t, btn = f.querySelector('button'); let bad = null;
  for (const x of f.elements) if (x.willValidate && x.name) { const ok = x.checkValidity(); x.setAttribute('aria-invalid', !ok); if (!ok && !bad) bad = x; }
  if (bad) { bad.focus(); return say('Please add your name, a valid email and a few project details.'); }
  if (!f.dataset.endpoint) return say('Preview only: nothing was sent. This form still needs to be connected to Axis.');
  btn.disabled = true; say('Sending…');
  try { const r = await fetch(f.dataset.endpoint, { method: 'POST', body: new FormData(f), headers: { Accept: 'application/json' } }); if (!r.ok) throw 0; f.reset(); say('Got it. Axis will be in touch about your project.'); }
  catch { say('That didn’t send. Please try again in a moment.'); }
  btn.disabled = false;
};

// before/after: one short hint the first time it comes into view
new IntersectionObserver(([e], o) => { if (!e.isIntersecting) return; o.disconnect(); if (calm) return; const t0 = performance.now();
  (function f(n) { if (cmpTouched) return; const k = clamp((n - t0) / 1900); setCmp(62 - Math.sin(k * Math.PI * 2) * 26 * (1 - k * .5)); if (k < 1) requestAnimationFrame(f); })(t0); }, { threshold: .55 }).observe(cmp);

// concrete
let hero, sign; const hc = $('#slab'), sc = $('#sign');
const still = () => { hc.remove(); $('.hero').classList.add('still'); };
const layout = (w, h) => { const p = Math.max(18, Math.min(72, w * .044)); if (w < 700) { const W = w - p * 2, y = 112, r = Math.min(W * .47, (h * .50 - 14) / 2); return [['AX', p, y, W, r], ['IS', p, y + r + 26, W, r]]; } const H = Math.min(h * .40, (w - p * 2) * .30); return [['AXIS', p, Math.max(128, h * .155), w - p * 2, H]]; };
const start = (w, h) => { const l = layout(w, h).pop(); return l[2] + l[4] + 44; };
const idle = () => new Promise(r => { const go = () => (window.requestIdleCallback || setTimeout)(r, { timeout: 600 }); document.readyState === 'complete' ? go() : addEventListener('load', go, { once: true }); setTimeout(r, 2500); });
document.fonts.load('200px "Special Gothic Expanded One"', 'AXIS').then(idle).then(async () => {
  try { hero = await new Slab(hc, { layout, start, top: 84, still: calm, lost: still }).init(); scroll();
    const at = e => { const r = hc.getBoundingClientRect(); hero.pointer(e.clientX - r.left, e.clientY - r.top); };
    $('.hero').addEventListener('pointermove', e => !calm && at(e)); $('.hero').addEventListener('pointerdown', e => !calm && at(e)); $('.hero').addEventListener('pointerleave', () => hero.leave());
    new IntersectionObserver(([e]) => hero.pause(!e.isIntersecting)).observe(hc); } catch (e) { console.warn('slab', e); still(); }
  let made = false; new IntersectionObserver(async (es, o) => { const seen = es[0].isIntersecting; if (seen && !made) { made = true; try {
      const mark = new Path2D($('#logo-d').getAttribute('d')), st = () => { const w = Math.min(210, sign.w * .36), h = w * 648 / 1100; sign.stamp(mark, [1100, 648], [sign.w - w - 26, sign.h - h - 24, w, h]); };
      sign = new Slab(sc, { mode: 'sign', smoothed: st }); await sign.init(); st();
      let dn = false; const pos = (e, f) => { const r = sc.getBoundingClientRect(); sign.pen(e.clientX - r.left, e.clientY - r.top, f); };
      sc.onpointerdown = e => { dn = true; sc.setPointerCapture(e.pointerId); pos(e, true); }; sc.onpointermove = e => dn && pos(e); sc.onpointerup = sc.onpointercancel = () => dn = false; $('#smooth').onclick = () => sign.trowel();
      addEventListener('resize', () => { sign.resize(); st(); });
    } catch (e) { console.warn('sign', e); o.disconnect(); $('.sign').hidden = $('#smooth').hidden = true; } } else if (sign && sign.ready) sign.pause(!seen); }, { rootMargin: '200px' }).observe(sc);
});
addEventListener('resize', () => { if (hero) hero.resize(); scroll(); });

// scroll
const arts = [...document.querySelectorAll('#svc article')], pics = [...document.querySelectorAll('#pic img')]; let cur = 0, q = false, ly = scrollY; const secs = [...document.querySelectorAll('main > section, footer')];
const prog = el => { const r = el.getBoundingClientRect(); return clamp(-r.top / (r.height - innerHeight)); };
function scroll() { q = false; const vh = innerHeight; if (hero) hero.setScroll(prog($('.hero')));
  const sq = $('.fly .sq'), p = prog($('.fly')), s = sq.offsetWidth; sq.style.transform = `translate3d(${-(s - innerWidth) * p}px,${-Math.max(0, s - vh) * p}px,0)`;
  let k = 0; arts.forEach((a, i) => { if (a.getBoundingClientRect().top < vh * .56) k = i; }); if (k !== cur) { pics.forEach((x, i) => x.className = i === k ? 'on' : i === cur ? 'was' : ''); cur = k; }
  const n = prog($('.night .sc')), big = Math.hypot(innerWidth, vh), L = $('#lit').style; L.setProperty('--a', calm ? big + 'px' : big * 1.15 * clamp((n - .04) / .22) + 'px'); L.setProperty('--b', calm ? big + 'px' : big * .8 * clamp((n - .22) / .2) + 'px');
  $('.lead').style.opacity = calm ? 1 : clamp(1 - scrollY / (vh * .26)); $('.lead').style.visibility = scrollY > vh * .26 && !calm ? 'hidden' : '';
  let sec = null; for (const el of secs) { const r = el.getBoundingClientRect(); if (r.top <= 40 && r.bottom > 40) sec = el; }
  const hd = $('header'), inHero = sec && sec.classList.contains('hero'); hd.classList.toggle('lite', !!sec && 'lite' in sec.dataset); hd.style.backgroundColor = inHero || !sec ? 'transparent' : sec.dataset.bg || '#cfcdc7';
  if (Math.abs(scrollY - ly) > 6) { hd.classList.toggle('hide', scrollY > ly && scrollY > 60); ly = scrollY; } }
addEventListener('scroll', () => { if (!q) { q = true; requestAnimationFrame(scroll); } }, { passive: true }); scroll();
$('#np').addEventListener('pointermove', e => { const L = $('#lit').style; L.setProperty('--mx', e.clientX + 'px'); L.setProperty('--my', e.clientY + 'px'); L.setProperty('--m', '300px'); });
}
