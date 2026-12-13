/**
 * The landing page's motion, ported from the approved specimen (docs/05): the product window types itself in
 * and follows the scroll, the braided ribbons (one WebGL2 shader) un-weave as the story scrolls, sections rise
 * in, feature cards play only on screen, and the isometric diagram separates. Everything is scoped to the page
 * root and torn down on leave. With reduced motion every scene shows its final state.
 *
 * Phones draw the ribbons on demand: a still frame (as with reduced motion), redrawn only while the scroll is
 * moving the braid, so there's no frame loop, time animation or pointer light. Devices that ask to save data
 * or have little memory keep the flat ink panel, as browsers without WebGL2 do.
 */
import { FRAG, VERT } from './ribbons.glsl';

export function startLanding(root: HTMLElement, reduced: boolean): () => void {
  const cleanups: Array<() => void> = [];
  const timers = new Set<number>();
  const later = (ms: number, fn: () => void) => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
  };
  const on = <K extends keyof WindowEventMap>(
    type: K,
    fn: (e: WindowEventMap[K]) => void,
    opts?: AddEventListenerOptions,
  ) => {
    window.addEventListener(type, fn, opts);
    cleanups.push(() => window.removeEventListener(type, fn, opts));
  };
  const $ = <T extends Element>(sel: string) => root.querySelector<T>(sel)!;
  const $$ = <T extends Element>(sel: string) => [...root.querySelectorAll<T>(sel)];
  const phoneQuery = window.matchMedia('(max-width: 900px)');
  root.classList.add('js');
  let stopped = false;

  // ── Shared, eased pointer: the light leans a little toward the cursor ─────
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, last: -1e9 };
  on(
    'pointermove',
    (e) => {
      pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.ty = -((e.clientY / window.innerHeight) * 2 - 1);
      pointer.last = performance.now();
    },
    { passive: true },
  );

  // ── Window: the Paste screen types itself in on load ──────────────────────
  const SEGMENTS: Array<[string, string?, string?]> = [
    ['Build a '],
    ['modern', 'unclear', 'wavy'],
    [' '],
    ['website', 'confirmed', 'solid'],
    [' '],
    ['quickly', 'unclear', 'wavy'],
  ];
  const wavy = () => {
    let d = 'M0 4';
    for (let i = 0; i < 10; i++) d += ` Q ${i * 10 + 5} ${i % 2 ? 8 : 0} ${(i + 1) * 10} 4`;
    return d;
  };
  const demo = $<HTMLElement>('#demo');
  const bubble = $<HTMLElement>('#bubble');
  const scan = demo.querySelector('.scan')!;
  const screens = [...demo.querySelectorAll('.screen')];
  const stepItems = [...demo.querySelectorAll('.win-steps li')];
  const piles = [...demo.querySelectorAll('.pile')];
  const counts = piles.map((p) => p.querySelector<HTMLElement>('.count')!);
  const hand = demo.querySelector<HTMLElement>('.hand')!;
  const quill = demo.querySelector<SVGElement>('.quill')!;
  const qItems = [...demo.querySelectorAll('.brief-qs li')];

  function runIntro() {
    bubble.textContent = '';
    const chars: HTMLElement[] = [];
    const words: HTMLElement[] = [];
    for (const [text, kind, mark] of SEGMENTS) {
      let host: HTMLElement = bubble;
      if (kind) {
        host = document.createElement('span');
        host.className = 'w';
        host.dataset.k = kind;
        bubble.append(host);
        words.push(host);
      }
      for (const ch of text) {
        const s = document.createElement('span');
        s.className = 'c';
        s.textContent = ch;
        host.append(s);
        chars.push(s);
      }
      if (kind) {
        const d = mark === 'wavy' ? wavy() : 'M0 4 L100 4';
        host.insertAdjacentHTML(
          'beforeend',
          `<svg viewBox="0 0 100 8" preserveAspectRatio="none"><path pathLength="1" d="${d}"/></svg>`,
        );
      }
    }
    scan.classList.remove('on');
    if (reduced) {
      chars.forEach((c) => c.classList.add('on'));
      words.forEach((w) => w.classList.add('on'));
      scan.classList.add('on');
      return;
    }
    const start = 700;
    chars.forEach((c, i) => later(start + i * 34, () => c.classList.add('on')));
    const typed = start + chars.length * 34;
    words.forEach((w, i) => later(typed + 250 + [1, 0, 2][i]! * 240, () => w.classList.add('on')));
    later(typed + 1000, () => scan.classList.add('on'));
  }

  // ── Window: Review and Brief screens follow the scroll ────────────────────
  function setWrite(p: number) {
    hand.style.clipPath = `inset(-20% ${((1 - p) * 100).toFixed(1)}% -20% 0)`;
    quill.style.transform = `translate(${(29 + p * hand.offsetWidth).toFixed(1)}px, ${(Math.sin(p * 26) * 2).toFixed(1)}px)`;
  }
  let step = -1;
  let stepGen = 0;
  function setStep(n: number) {
    if (n === step) return;
    step = n;
    const my = ++stepGen;
    const live = () => my === stepGen;
    const at = (ms: number, fn: () => void) => later(ms, () => live() && fn());
    screens.forEach((s, i) => s.classList.toggle('on', i === n));
    stepItems.forEach((li, i) => {
      li.classList.toggle('done', i < n);
      li.classList.toggle('current', i === n);
    });
    piles.forEach((p) => p.classList.toggle('on', reduced));
    qItems.forEach((li) => li.classList.toggle('on', reduced));
    setWrite(reduced ? 1 : 0);
    if (reduced) return;
    if (n === 1) {
      piles.forEach((p, i) => at(120 + i * 130, () => p.classList.add('on')));
      counts.forEach((c, i) =>
        at(150 + i * 130, () => {
          const end = Number(c.dataset.n);
          let k = 0;
          const tick = () => {
            if (!live()) return;
            c.textContent = String(++k);
            if (k < end) later(Math.max(20, 220 / end), tick);
          };
          tick();
        }),
      );
    }
    if (n === 2) {
      at(250, () => {
        const t0 = performance.now();
        const frame = (now: number) => {
          if (!live() || stopped) return;
          const p = Math.min(1, (now - t0) / 1200);
          setWrite(p);
          if (p < 1) requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
      });
      qItems.forEach((li, i) => at(900 + i * 120, () => li.classList.add('on')));
    }
  }

  // ── Scroll drives the step and the braid ──────────────────────────────────
  // Positions come from each step's heading: on phone the step blocks pass under the pinned art, so a
  // block's top crosses the screen long before its words can be seen.
  const head1 = $<HTMLElement>('.beat[data-step="1"] h2');
  const head2 = $<HTMLElement>('.beat[data-step="2"] h2');
  const scroll = { target: 0, value: 0, moved: -1e9 };
  let ribbons: { replay(): void; drawOnce(): void; wake(): void; stop(): void } | null = null;
  function onScroll() {
    const vh = window.innerHeight;
    const phone = phoneQuery.matches;
    const focus = vh * (phone ? 0.92 : 0.66);
    const t1 = head1.getBoundingClientRect().top;
    const t2 = head2.getBoundingClientRect().top;
    setStep(t2 < focus ? 2 : t1 < focus ? 1 : 0);
    // The braid un-weaves from the first scroll until the first step's heading reaches the upper part of
    // the screen, so there's time to watch it while reading.
    const startY = vh * (phone ? 1.3 : 1.6);
    const endY = vh * (phone ? 0.6 : 0.3);
    scroll.target = Math.min(1, Math.max(0, (startY - t1) / (startY - endY)));
    scroll.moved = performance.now();
    if (reduced) {
      scroll.value = scroll.target;
      ribbons?.drawOnce();
    } else {
      ribbons?.wake();
    }
  }
  on('scroll', onScroll, { passive: true });
  on('resize', onScroll);

  // ── Ribbons: three paper strips, braided, one WebGL2 fragment shader ──────
  function createRibbons(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      powerPreference: 'low-power',
    });
    if (!gl) return null; // the panel stays flat ink, which still looks intended
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
        throw new Error(gl.getShaderInfoLog(s) ?? '');
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(prog) ?? '');
    gl.useProgram(prog);
    gl.bindVertexArray(gl.createVertexArray());
    const u = Object.fromEntries(
      ['uRes', 'uTime', 'uMouse', 'uScroll', 'uBlues', 'uShift'].map((n) => [
        n,
        gl.getUniformLocation(prog, n),
      ]),
    );
    let start = performance.now();
    let raf = 0;
    let frame = 0;
    let visible = false;
    const draw = (now: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
      // Reduced motion and phones show the still frame: no time animation, no pointer light.
      const still = reduced || phoneQuery.matches;
      gl.uniform2f(u.uRes!, w, h);
      gl.uniform1f(u.uTime!, still ? 20 : (now - start) / 1000);
      gl.uniform2f(u.uMouse!, still ? 0 : pointer.x, still ? 0 : pointer.y);
      gl.uniform1f(u.uScroll!, scroll.value);
      gl.uniform1f(u.uBlues!, 1); // ink blues (chosen 2026-12-08)
      gl.uniform1f(u.uShift!, phoneQuery.matches ? 0.08 : 0.2);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      canvas.classList.add('is-on');
    };
    const loop = (now: number) => {
      if (phoneQuery.matches) {
        // On demand: draw while the braid eases toward the scroll position, then stop until it moves again.
        scroll.value += (scroll.target - scroll.value) * 0.045;
        const moving = Math.abs(scroll.target - scroll.value) > 0.001;
        if (!moving) scroll.value = scroll.target;
        draw(now);
        raf = moving ? requestAnimationFrame(loop) : 0;
        return;
      }
      raf = requestAnimationFrame(loop);
      frame++;
      pointer.x += (pointer.tx - pointer.x) * 0.05;
      pointer.y += (pointer.ty - pointer.y) * 0.05;
      scroll.value += (scroll.target - scroll.value) * 0.045;
      // Once the intro is over, draw at ~30 fps unless the cursor or the page is moving.
      const busy = now - start < 4000 || now - pointer.last < 1500 || now - scroll.moved < 1500;
      if (!busy && frame % 2) return;
      draw(now);
    };
    const play = () => {
      if (stopped) return;
      if (reduced) return draw(performance.now());
      if (!raf && visible && !document.hidden) raf = requestAnimationFrame(loop);
    };
    const pause = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };
    const io = new IntersectionObserver(([e]) => {
      visible = Boolean(e?.isIntersecting);
      if (visible) play();
      else pause();
    });
    io.observe(canvas);
    const onVisibility = () => (document.hidden ? pause() : play());
    document.addEventListener('visibilitychange', onVisibility);
    return {
      replay() {
        start = performance.now();
        play();
      },
      drawOnce() {
        draw(performance.now());
      },
      wake: play,
      stop() {
        pause();
        io.disconnect();
        document.removeEventListener('visibilitychange', onVisibility);
        // The context is not force-lost: React may start the page again on the same canvas (development
        // runs effects twice), and a lost context can't compile. The browser frees it with the canvas.
      },
    };
  }
  // Compiling the shader is the heaviest work on the page: it waits until the browser is idle, so the
  // headline and buttons appear first. Until then the panel is flat ink, as it is without WebGL2.
  const device = navigator as Navigator & {
    connection?: { saveData?: boolean };
    deviceMemory?: number;
  };
  const lowEnd = device.connection?.saveData === true || (device.deviceMemory ?? 8) <= 2;
  const startRibbons = () => {
    if (stopped || lowEnd) return;
    try {
      ribbons = createRibbons($<HTMLCanvasElement>('#ribbons'));
      ribbons?.replay();
    } catch (error) {
      console.error(error);
    }
  };
  const ribbonsIdle = window.requestIdleCallback
    ? window.requestIdleCallback(startRibbons, { timeout: 1200 })
    : window.setTimeout(startRibbons, 200);
  cleanups.push(() =>
    window.cancelIdleCallback
      ? window.cancelIdleCallback(ribbonsIdle)
      : window.clearTimeout(ribbonsIdle),
  );

  // ── Section entrances ─────────────────────────────────────────────────────
  const revealer = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          revealer.unobserve(e.target);
        }
      }
    },
    { rootMargin: '0px 0px -12% 0px' },
  );
  $$('[data-reveal]').forEach((el) => revealer.observe(el));
  cleanups.push(() => revealer.disconnect());

  // ── Feature cards: scenes play only on screen; tabs follow the carousel ──────
  const features = $<HTMLElement>('#features');
  const track = $<HTMLElement>('#track');
  const cards = [...track.querySelectorAll<HTMLElement>('.fcard')];
  const tabs = [...features.querySelectorAll<HTMLButtonElement>('.cat-tabs button')];
  const cardIO = new IntersectionObserver(
    (entries) => entries.forEach((e) => e.target.classList.toggle('play', e.isIntersecting)),
    { threshold: 0.3 },
  );
  cards.forEach((c) => cardIO.observe(c));
  cleanups.push(() => cardIO.disconnect());
  const padLeft = () => parseFloat(getComputedStyle(track).paddingLeft) || 0;
  const selectTab = (cat: string) =>
    tabs.forEach((t) => t.setAttribute('aria-selected', String(t.dataset.cat === cat)));
  const listen = (el: Element, type: string, fn: EventListener, opts?: AddEventListenerOptions) => {
    el.addEventListener(type, fn, opts);
    cleanups.push(() => el.removeEventListener(type, fn, opts));
  };
  features.querySelectorAll<HTMLElement>('[data-dir]').forEach((b) =>
    listen(b, 'click', () => {
      const gap = parseFloat(getComputedStyle(track).columnGap) || 24;
      const stepWidth = cards[0]!.getBoundingClientRect().width + gap;
      track.scrollBy({
        left: Number(b.dataset.dir) * stepWidth,
        behavior: reduced ? 'auto' : 'smooth',
      });
    }),
  );
  tabs.forEach((t) =>
    listen(t, 'click', () => {
      const first = cards.find((c) => c.dataset.cat === t.dataset.cat);
      if (!first) return;
      selectTab(t.dataset.cat!);
      track.scrollTo({ left: first.offsetLeft - padLeft(), behavior: reduced ? 'auto' : 'smooth' });
    }),
  );
  let spy = 0;
  listen(
    track,
    'scroll',
    () => {
      cancelAnimationFrame(spy);
      spy = requestAnimationFrame(() => {
        const left = track.getBoundingClientRect().left + padLeft();
        const current = cards.find((c) => c.getBoundingClientRect().right > left + 60) ?? cards[0]!;
        selectTab(current.dataset.cat!);
      });
    },
    { passive: true },
  );

  // Readiness card: cycles through the three bands while it's on screen.
  const ready = $<HTMLElement>('#ready-card');
  const BANDS = [
    {
      v: 34,
      band: 'Not ready to quote',
      c: '#e9607a',
      drv: '+9 if they answer: Which pages do you need?',
    },
    {
      v: 62,
      band: 'Almost there',
      c: '#f0a23a',
      drv: '+7 if they answer: Who will approve the work?',
    },
    { v: 88, band: 'Ready to quote', c: '#3dba7a', drv: 'Just a few small things to confirm.' },
  ];
  let bandIndex = 0;
  const showBand = () => {
    const b = BANDS[bandIndex++ % BANDS.length]!;
    ready.style.setProperty('--v', String(b.v));
    ready.style.setProperty('--rc', b.c);
    ready.querySelector('.rnum')!.textContent = String(b.v);
    ready.querySelector('.rband')!.textContent = b.band;
    ready.querySelector('.rdrv')!.textContent = b.drv;
  };
  showBand();
  if (!reduced) {
    const id = window.setInterval(() => {
      if (ready.closest('.fcard')?.classList.contains('play')) showBand();
    }, 2600);
    cleanups.push(() => window.clearInterval(id));
  }

  // ── Exploded diagram: isometric layers that separate as the section scrolls in ─
  const iso = buildIso($<SVGSVGElement>('#iso'));
  // On phone the labels are hidden (the list beside the diagram says the same), so crop to the drawing.
  const fitIso = () =>
    iso.svg.setAttribute('viewBox', phoneQuery.matches ? '-210 -330 490 600' : '-500 -330 780 600');
  fitIso();
  phoneQuery.addEventListener('change', fitIso);
  cleanups.push(() => phoneQuery.removeEventListener('change', fitIso));
  const isoScroll = () => {
    const r = iso.fig.getBoundingClientRect();
    const vh = window.innerHeight;
    iso.set(reduced ? 1 : Math.min(1, Math.max(0, (vh * 0.95 - r.top) / (vh * 0.55))));
  };
  on('scroll', isoScroll, { passive: true });
  on('resize', isoScroll);
  isoScroll();

  // ── Go ────────────────────────────────────────────────────────────────────
  const inFrame = requestAnimationFrame(() => root.classList.add('in'));
  setStep(0);
  onScroll();
  runIntro();

  return () => {
    stopped = true;
    cancelAnimationFrame(inFrame);
    cancelAnimationFrame(spy);
    timers.forEach((id) => window.clearTimeout(id));
    timers.clear();
    ribbons?.stop();
    cleanups.forEach((fn) => fn());
  };
}

/** The four layers of "What happens to a message", drawn as isometric plates. */
function buildIso(svg: SVGSVGElement) {
  const C = Math.cos(Math.PI / 6);
  type Pt = [number, number, number];
  const P = (x: number, y: number, z: number) => [(x - y) * C, (x + y) * 0.5 - z] as const;
  const pts = (list: Pt[]) =>
    list
      .map(([x, y, z]) =>
        P(x, y, z)
          .map((v) => v.toFixed(1))
          .join(','),
      )
      .join(' ');
  const on = (list: Array<[number, number]>, z: number): Pt[] => list.map(([x, y]) => [x, y, z]);
  const rect = (x0: number, y0: number, x1: number, y1: number): Array<[number, number]> => [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
    [x0, y0],
  ];
  const ring = (cx: number, cy: number, r: number): Array<[number, number]> =>
    Array.from({ length: 41 }, (_, i) => [
      cx + r * Math.cos((i / 40) * Math.PI * 2),
      cy + r * Math.sin((i / 40) * Math.PI * 2),
    ]);
  const W = 300;
  const D = 200;
  const T = 10;
  const GAP = 24;
  const LAYERS = [
    { name: 'Your message', note: 'Contact details masked on your device', kind: 'msg' },
    { name: 'AI reading', note: 'Proposes points, never decides', kind: 'ai' },
    { name: 'Code checks', note: 'Every quote must be in the message', kind: 'code' },
    { name: 'Your brief', note: 'Only what passed the checks', kind: 'brief' },
  ];
  svg.innerHTML = LAYERS.map((L, i) => {
    const z = i * GAP;
    const top = z + T;
    const cls = L.kind === 'code' ? 'hi' : L.kind === 'msg' ? 'dev' : '';
    const line = (list: Array<[number, number]>, c = 'det') =>
      `<polyline class="${c}" points="${pts(on(list, top))}"/>`;
    let g = `<g class="layer ${cls}">`;
    g += `<polygon class="side side-l" points="${pts([
      [0, D, top],
      [W, D, top],
      [W, D, z],
      [0, D, z],
    ])}"/>`;
    g += `<polygon class="side side-r" points="${pts([
      [W, 0, top],
      [W, D, top],
      [W, D, z],
      [W, 0, z],
    ])}"/>`;
    g += `<polygon class="top" points="${pts(
      on(
        [
          [0, 0],
          [W, 0],
          [W, D],
          [0, D],
        ],
        top,
      ),
    )}"/>`;
    if (L.kind === 'msg') {
      g += line(rect(24, 22, 176, 88));
      [40, 56, 72].forEach(
        (y, k) =>
          (g += line(
            [
              [38, y],
              [160 - k * 34, y],
            ],
            'det thin',
          )),
      );
      g += line(rect(124, 112, 276, 174));
      [132, 150].forEach(
        (y, k) =>
          (g += line(
            [
              [138, y],
              [260 - k * 44, y],
            ],
            'det thin',
          )),
      );
    } else if (L.kind === 'ai') {
      [60, 120, 180, 240].forEach((x) => {
        g += line(ring(x, 100, 22));
        g += line(ring(x, 100, 6));
      });
    } else if (L.kind === 'code') {
      [
        [24, 62],
        [80, 118],
        [136, 174],
      ].forEach(([y0, y1]) => {
        const m = (y0! + y1!) / 2;
        g += line(rect(24, y0!, 276, y1!));
        g += line(
          [
            [40, m],
            [190, m],
          ],
          'det thin',
        );
        g += line(
          [
            [232, m - 2],
            [244, y1! - 9],
            [262, y0! + 9],
          ],
          'det tick',
        );
      });
    } else {
      [
        [24, 54],
        [64, 94],
        [104, 134],
        [144, 174],
      ].forEach(([y0, y1], k) => {
        g +=
          k === 1
            ? `<polygon class="sel" points="${pts(on(rect(24, y0!, 276, y1!).slice(0, 4), top))}"/>`
            : line(rect(24, y0!, 276, y1!));
        if (k !== 1)
          g += line(
            [
              [40, (y0! + y1!) / 2],
              [150 + k * 20, (y0! + y1!) / 2],
            ],
            'det thin',
          );
      });
    }
    const [cx, cy] = P(0, D, top);
    const lx = cx - 64;
    g += `<polyline class="lead" points="${(cx - 8).toFixed(1)},${cy.toFixed(1)} ${lx.toFixed(1)},${cy.toFixed(1)}"/>`;
    g += `<text class="lab" x="${(lx - 10).toFixed(1)}" y="${(cy - 4).toFixed(1)}" text-anchor="end">${L.name}</text>`;
    g += `<text class="note" x="${(lx - 10).toFixed(1)}" y="${(cy + 15).toFixed(1)}" text-anchor="end">${L.note}</text>`;
    return g + '</g>';
  }).join('');
  const groups = [...svg.querySelectorAll('.layer')];
  return {
    svg,
    fig: svg.closest('figure')!,
    set(p: number) {
      const e = 1 - Math.pow(1 - p, 3);
      const extra = 4 + 60 * e;
      groups.forEach((g, i) =>
        g.setAttribute('transform', `translate(0 ${(-i * extra).toFixed(1)})`),
      );
    },
  };
}
