// Christeena & Samuel — envelope intro, music, countdown, reveals.
(() => {
  "use strict";

  const root = document.documentElement;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const $ = (sel, el = document) => el.querySelector(sel);

  const intro = $("#intro");
  const card = $("#card");
  const main = $("#main");
  const audio = $(".audio");
  const musicBtn = $(".music");

  // ---------------- easing helpers ----------------
  const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
  const seg = (t, a, b) => clamp01((t - a) / (b - a));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = {
    inOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
    inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    outCubic: (t) => 1 - Math.pow(1 - t, 3),
    inQuad: (t) => t * t,
    outBack: (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2),
  };
  // Damped spring from 0 to 1 (underdamped: a small overshoot, then it settles).
  const spring = (t, w, z) => {
    if (t <= 0) return 0;
    const wd = w * Math.sqrt(1 - z * z);
    return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t));
  };

  // ---------------- music ----------------
  function setMusicButton(playing) {
    musicBtn.setAttribute("aria-pressed", String(playing));
    musicBtn.setAttribute("aria-label", playing ? "Pause music" : "Play music");
  }
  function startMusic() {
    if (!audio) return;
    const p = audio.play();
    if (p && p.then) {
      p.then(() => { musicBtn.hidden = false; setMusicButton(true); }).catch(() => {});
    }
  }
  musicBtn.addEventListener("click", () => {
    if (audio.paused) { audio.play().then(() => setMusicButton(true)).catch(() => {}); }
    else { audio.pause(); setMusicButton(false); }
  });
  audio.addEventListener("error", () => { musicBtn.hidden = true; });

  // ---------------- envelope intro ----------------
  // The phone screen is the camera: the envelope fills it. Tapping the seal lifts the flap
  // up out of frame and the letter shows where the flap was; then the envelope is pulled
  // down, uncovering the letter line by line until the page takes over.
  const els = intro && {
    back: $(".env-back", intro),
    front: $(".env-front", intro),
    flap: $(".env-flap", intro),
    seal: $(".seal", intro),
  };
  let state = "closed"; // closed | opening | done
  let raf = 0;

  function setEnvelope(dy, angle) {
    const t = `translate3d(0, ${dy}px, 0)`;
    els.back.style.transform = t;
    els.front.style.transform = t;
    els.flap.style.transform = `${t} perspective(1400px) rotateX(${angle}deg)`;
    els.flap.style.zIndex = Math.abs(angle) > 90 ? 2 : 6;
  }

  function resetIntro() {
    cancelAnimationFrame(raf);
    state = "closed";
    root.classList.add("is-intro");
    intro.classList.remove("is-gone", "is-opening", "is-fading");
    main.inert = true;
    els.seal.style.transform = "";
    els.seal.querySelector("img").style.filter = "";
    root.classList.remove("is-revealing");
    setEnvelope(0, 0);
  }

  function finish() {
    cancelAnimationFrame(raf);
    state = "done";
    root.classList.remove("is-intro");
    intro.classList.add("is-gone");
    main.inert = false;
    main.focus({ preventScroll: true });
    observeAnims();
  }

  function fadeOut() {
    state = "opening";
    intro.classList.add("is-opening", "is-fading");
    root.classList.remove("is-intro");
    setTimeout(finish, 520);
  }

  function open() {
    if (state !== "closed") return;
    startMusic();
    if (reduceMotion.matches) return fadeOut();

    state = "opening";
    window.scrollTo(0, 0);
    // the real letter sits right behind the envelope and is uncovered as it moves
    intro.classList.add("is-opening");
    root.classList.add("is-revealing");
    const H = els.front.getBoundingClientRect().height;
    const cardAnims = anims.filter((el) => card.contains(el)).map((el) => ({ el, top: el.getBoundingClientRect().top, on: false }));

    const T = {
      press: [0, 0.2], lift: [0.2, 0.8],
      flap: 0.75,          // flap swings up and out of frame
      pull: [2.5, 7.0],    // envelope is drawn down, uncovering the card
      end: 7.1,
    };
    const sealImg = els.seal.querySelector("img");
    const t0 = performance.now();

    const frame = (now) => {
      const t = (now - t0) / 1000;

      // 1. press the seal, then lift it off the paper
      const press = seg(t, ...T.press), lift = seg(t, ...T.lift);
      const scale = t < T.press[1] ? 1 - 0.05 * ease.outCubic(press) : lerp(0.95, 1.14, ease.outBack(lift));
      els.seal.style.transform = `translate(-50%, calc(-54% - ${10 * ease.outCubic(lift)}px)) translateZ(${1 + 30 * ease.outCubic(lift)}px) scale(${scale})`;
      sealImg.style.filter = `drop-shadow(0 ${3 + 9 * lift}px ${3 + 9 * lift}px rgba(70,45,10,${0.35 - 0.1 * lift})) drop-shadow(0 ${8 + 18 * lift}px ${14 + 16 * lift}px rgba(70,45,10,.18))`;

      // 2. the flap lifts towards the camera and out of the top of the frame
      const angle = -180 * spring(t - T.flap, 3.4, 0.72);

      // 3. the envelope is pulled down slowly; the card stays where it is
      const pull = ease.inOutCubic(seg(t, ...T.pull));
      const dy = (H + 40) * pull;
      setEnvelope(dy, angle);

      // 4. each line writes itself, and each drawing draws itself, once it is uncovered
      if (angle < -60) {
        const edge = H * 0.3 + dy;
        for (const it of cardAnims) if (!it.on && it.top + 6 < edge) { it.on = true; play(it.el); }
      }

      if (t >= T.end) return finish();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  }

  if (intro) {
    main.inert = true;
    resetIntro();
    els.seal.addEventListener("click", open);
    // Coming back via the back/forward cache: show the envelope again.
    window.addEventListener("pageshow", (e) => { if (e.persisted) resetIntro(); });
  }

  // ---------------- countdown ----------------
  const cd = $(".countdown");
  if (cd) {
    const targets = JSON.parse(cd.dataset.targets).map((x) => ({ ...x, at: new Date(x.at).getTime() }));
    const label = $("[data-countdown-label]", cd);
    const cells = Object.fromEntries([...cd.querySelectorAll("[data-unit]")].map((n) => [n.dataset.unit, n]));
    const pad = (n) => String(n).padStart(2, "0");
    const tick = () => {
      const now = Date.now();
      const next = targets.find((x) => x.at > now);
      if (!next) {
        label.textContent = cd.dataset.after;
        cd.classList.add("is-done");
        return;
      }
      if (label.textContent !== next.label) label.textContent = next.label;
      let s = Math.floor((next.at - now) / 1000);
      const d = Math.floor(s / 86400); s -= d * 86400;
      const h = Math.floor(s / 3600); s -= h * 3600;
      const m = Math.floor(s / 60); s -= m * 60;
      cells.days.textContent = d;
      cells.hours.textContent = pad(h);
      cells.minutes.textContent = pad(m);
      cells.seconds.textContent = pad(s);
      setTimeout(tick, 1000 - (now % 1000));
    };
    tick();
  }

  // ---------------- writing, drawing and fading in ----------------
  // Text is written letter by letter, line art draws itself, cards fade up, each when it
  // is uncovered (on the letter) or scrolled into view (below it).
  const motion = !reduceMotion.matches;
  const TEXT = [
    ".verse__text", ".verse__ref", ".card__intro", ".person__name", ".person__parents", ".person__house",
    ".highlight__label", ".highlight__weekday", ".highlight__month", ".highlight__day", ".highlight__year",
    ".highlight__time", ".highlight__venue", ".card__footnote", ".section__title", ".countdown__unit",
    ".event__when", ".event__name", ".part__time", ".event__venue", ".section__text", ".soon", ".names li",
  ].map((s) => `.page ${s}`).join(", ");
  const DRAW = ".page .floral, .page .divider, .page .emblem__rings";
  const STROKE = ".page svg.icon, .page svg.heart-cross, .page .emblem__names, .page .scroll-cue svg";

  // Wrap every letter in a span (screen readers get one plain copy instead).
  function splitLetters(el) {
    const plain = document.createElement("span");
    plain.className = "sr-only";
    const parts = [];
    const walk = (n) => n.childNodes.forEach((c) => {
      if (c.nodeType === 3) parts.push(c.nodeValue); else if (c.nodeName === "BR") parts.push(" "); else walk(c);
    });
    walk(el);
    plain.textContent = parts.join("").replace(/\s+/g, " ").trim();
    const shown = document.createElement("span");
    shown.setAttribute("aria-hidden", "true");
    while (el.firstChild) shown.appendChild(el.firstChild);
    let i = 0;
    const wrap = (n) => [...n.childNodes].forEach((c) => {
      if (c.nodeType !== 3) return wrap(c);
      const frag = document.createDocumentFragment();
      for (const ch of c.nodeValue) {
        if (/\s/.test(ch)) { frag.appendChild(document.createTextNode(ch)); continue; }
        const s = document.createElement("span");
        s.className = "ch";
        s.style.setProperty("--i", i++);
        s.textContent = ch;
        frag.appendChild(s);
      }
      c.replaceWith(frag);
    });
    wrap(shown);
    el.append(plain, shown);
    el.classList.add("type");
    // script lines are written more slowly, like a pen
    const slow = el.classList.contains("script") || el.closest(".script");
    el.style.setProperty("--speed", slow ? "110ms" : "58ms");
  }

  const anims = [];
  if (motion) {
    document.querySelectorAll(TEXT).forEach((el) => { splitLetters(el); anims.push(el); });
    document.querySelectorAll(DRAW).forEach((el) => { el.classList.add("draw"); anims.push(el); });
    document.querySelectorAll(STROKE).forEach((el) => { el.classList.add("draw-svg"); anims.push(el); });
    // the envelope's own florals draw in as soon as the page opens
    // (not for the WhatsApp preview photo, which must show them finished)
    if (intro && !root.classList.contains("og")) intro.querySelectorAll(".floral").forEach((el, k) => {
      el.classList.add("draw");
      setTimeout(() => el.classList.add("is-on"), 300 + k * 250);
    });
  }

  // Start one animation; things that come into view together start a beat apart.
  let lastStart = 0;
  function play(el) {
    if (el.dataset.played) return;
    el.dataset.played = "1";
    const now = performance.now();
    const at = Math.min(now + 900, Math.max(now, lastStart + 260)); // never wait more than ~1s
    lastStart = at;
    setTimeout(() => el.classList.add("is-on"), at - now);
  }

  let observing = false;
  function observeAnims() {
    if (observing) return;
    observing = true;
    const reveals = document.querySelectorAll(".page .reveal");
    if (!motion || !("IntersectionObserver" in window)) {
      reveals.forEach((n) => n.classList.add("is-in"));
      anims.forEach((n) => n.classList.add("is-on"));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries
        .filter((e) => e.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        .forEach((e) => {
          io.unobserve(e.target);
          if (e.target.classList.contains("reveal")) e.target.classList.add("is-in");
          else play(e.target);
        });
    }, { rootMargin: "0px 0px -10% 0px" });
    reveals.forEach((n) => io.observe(n));
    anims.forEach((n) => { if (!n.dataset.played) io.observe(n); });
  }
  if (!intro) observeAnims();
})();
