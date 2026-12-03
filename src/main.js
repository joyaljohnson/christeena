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
  // Starts on the seal tap and loops; there is no on-screen button. It pauses while the
  // invitation is out of sight (another app, locked phone) and picks up again on return.
  let musicStarted = false;
  function startMusic() {
    if (!audio) return;
    musicStarted = true;
    const p = audio.play();
    if (p && p.catch) p.catch(() => {});
  }
  document.addEventListener("visibilitychange", () => {
    if (!audio || !musicStarted) return;
    if (document.hidden) audio.pause();
    else { const p = audio.play(); if (p && p.catch) p.catch(() => {}); }
  });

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
    // once it has swung back past upright the flap is behind the letter, so it is never seen again
    els.flap.style.visibility = Math.abs(angle) > 90 ? "hidden" : "";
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

      // 4. once the flap is up, the letter starts writing itself, line by line
      if (angle < -60) startLetter();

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

  // ---------------- writing, drawing and fading in, strictly in order ----------------
  // The page is a sequence of sections (the letter first). Sections play one after another;
  // inside a section every line plays after the previous one; inside a line every word
  // after the previous word, and inside a word every letter after the previous letter.
  // A section waits until it is on screen and the section before it has finished.
  const motion = !reduceMotion.matches;
  const TEXT = [
    ".verse__text", ".verse__ref", ".card__intro", ".person__name", ".person__parents", ".person__house",
    ".highlight__label", ".highlight__weekday", ".highlight__month", ".highlight__day", ".highlight__year",
    ".highlight__time", ".highlight__venue", ".card__footnote", ".section__title", ".countdown__unit",
    ".event__when", ".event__name", ".part__time", ".event__venue", ".section__text", ".soon", ".names li",
    ".closing__line", ".closing__signoff", ".closing__names",
  ].map((s) => `.page ${s}`).join(", ");
  const DRAW = ".page .floral, .page .divider, .page .emblem__rings";
  const STROKE = ".page svg.icon, .page svg.heart-cross, .page .emblem__names, .page .scroll-cue svg";
  const FADE = ".page .btn, .page .part__link, .page .countdown__label";

  // writingSpeed comes from settings.json (set on the /admin page): 1 = normal, 2 = twice as fast
  const SPEED = Math.min(3, Math.max(0.4, parseFloat(root.dataset.writingSpeed) || 1));
  const LETTER_MS = 40 / SPEED, SCRIPT_LETTER_MS = 85 / SPEED, WORD_GAP_MS = 90 / SPEED, LINE_GAP_MS = 260 / SPEED;

  // Wrap every letter in a span with its own start time (screen readers get one plain copy).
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
    const slow = el.classList.contains("script") || el.closest(".script");
    const step = slow ? SCRIPT_LETTER_MS : LETTER_MS;
    let t = 0, inWord = false;
    const wrap = (n) => [...n.childNodes].forEach((c) => {
      if (c.nodeType !== 3) { if (c.nodeName === "BR") inWord = false; return wrap(c); }
      const frag = document.createDocumentFragment();
      for (const ch of c.nodeValue) {
        if (/\s/.test(ch)) { frag.appendChild(document.createTextNode(ch)); inWord = false; continue; }
        if (!inWord && t > 0) t += WORD_GAP_MS; // a small pause between words
        inWord = true;
        const s = document.createElement("span");
        s.className = "ch";
        s.style.setProperty("--d", `${t}ms`);
        s.textContent = ch;
        frag.appendChild(s);
        t += step;
      }
      c.replaceWith(frag);
    });
    wrap(shown);
    el.append(plain, shown);
    el.classList.add("type");
    el._dur = t + 200; // when the last letter has appeared
  }

  if (motion) {
    document.querySelectorAll(TEXT).forEach(splitLetters);
    document.querySelectorAll(DRAW).forEach((el) => el.classList.add("draw"));
    document.querySelectorAll(STROKE).forEach((el) => el.classList.add("draw-svg"));
    document.querySelectorAll(FADE).forEach((el) => el.classList.add("seq-fade"));
    // the envelope's own florals draw in as soon as the page opens
    // (not for the WhatsApp preview photo, which must show them finished)
    if (intro && !root.classList.contains("og")) intro.querySelectorAll(".floral").forEach((el, k) => {
      el.classList.add("draw");
      setTimeout(() => el.classList.add("is-on"), 300 + k * 250);
    });
    // Once a piece of line art has finished drawing, drop the sweep mask and keep only the
    // artwork's own mask: Chrome leaves a hairline box round a two-layer composited mask.
    document.addEventListener("animationend", (e) => {
      if (e.animationName === "draw") e.target.classList.remove("draw");
    });
  }

  // How long to wait after starting an item before the next one starts.
  function holdAfter(el) {
    if (el.classList.contains("type")) return el._dur + LINE_GAP_MS;
    if (el.classList.contains("floral")) return 300 / SPEED;
    if (el.classList.contains("draw")) return 900 / SPEED;
    if (el.classList.contains("draw-svg")) return 600 / SPEED;
    return 300 / SPEED; // cards fading up, buttons and links
  }
  const start = (el) => el.classList.add(el.classList.contains("reveal") ? "is-in" : "is-on");
  const showNow = (el) => {
    el.classList.add("is-in", "is-on", "is-now");
    el.classList.remove("draw"); // finished line art needs no sweep mask (see animationend above)
  };
  const scrolledPast = (sec) => sec.getBoundingClientRect().bottom < 0;

  const ITEMS = ".type, .draw, .draw-svg, .reveal, .seq-fade";
  const seq = motion
    ? [card, ...document.querySelectorAll(".details > section")].map((sec) => ({
        sec, items: [...sec.querySelectorAll(ITEMS)], inView: false, started: false, done: false,
      }))
    : [];

  // ---- auto-scroll: the page follows the line being written ----
  // It only ever moves down, gently. As soon as the reader scrolls by themselves it stops
  // for the rest of the visit, and sections then start as they are scrolled into view.
  // can be switched off from the /admin page (settings.json)
  let autoScroll = motion && root.dataset.autoScroll !== "false";
  // One continuous glide driven by a critically damped spring: the speed rises and falls
  // gradually (never jumps), new lines only move the target further down, and a target
  // that moves while gliding just carries the motion on without a stop.
  const GLIDE_STIFFNESS = 2.4; // rad/s: higher catches up faster, lower is lazier
  const GLIDE_MAX_SPEED = 300; // px per second
  let scrollTarget = 0, gliding = false;
  function glideTo(y) {
    scrollTarget = Math.max(scrollTarget, window.scrollY, y);
    if (gliding) return;
    gliding = true;
    // the position is kept as a fraction here: the browser rounds scrollY, and reading it
    // back every frame would make the speed stutter
    let pos = window.scrollY, v = 0, last = performance.now();
    const tick = (now) => {
      if (!autoScroll) { gliding = false; return; }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (Math.abs(window.scrollY - pos) > 3) pos = window.scrollY; // moved by something else
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const target = Math.min(scrollTarget, max);
      const w = GLIDE_STIFFNESS;
      v += (w * w * (target - pos) - 2 * w * v) * dt;
      v = Math.min(GLIDE_MAX_SPEED, Math.max(0, v)); // only ever downwards
      pos = Math.min(target, pos + v * dt);
      window.scrollTo(0, pos);
      if (target - pos < 0.5 && v < 4) { gliding = false; return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  // once the line that is starting is past ~70% of the screen, ease it back to ~60%;
  // small, frequent nudges blend into one slow drift
  function follow(el) {
    if (!autoScroll || el.classList.contains("reveal")) return;
    // corner florals and the scroll arrow sit at the very bottom of the letter; they are
    // decoration, so the page never scrolls just to show them
    if (el.classList.contains("floral") || el.closest(".scroll-cue")) return;
    const r = el.getBoundingClientRect();
    if (r.bottom > window.innerHeight * 0.7) glideTo(window.scrollY + r.bottom - window.innerHeight * 0.6);
  }
  function stopAutoScroll() {
    if (!autoScroll) return;
    autoScroll = false;
  }
  function listenForReader() {
    window.addEventListener("wheel", stopAutoScroll, { passive: true });
    window.addEventListener("touchmove", stopAutoScroll, { passive: true });
    window.addEventListener("keydown", (e) => {
      if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End", " "].includes(e.key)) stopAutoScroll();
    });
  }

  function runSection(i) {
    const s = seq[i];
    if (!s || s.started) return;
    if (i > 0 && !seq[i - 1].done) return;           // the one before is still playing
    // not reached yet (with auto-scroll on, the page brings it into view itself)
    if (!s.inView && !scrolledPast(s.sec) && !autoScroll) return;
    s.started = true;
    let k = 0;
    const next = () => {
      // if the reader has already scrolled past this section, show the rest at once
      if (scrolledPast(s.sec)) { s.items.slice(k).forEach(showNow); k = s.items.length; }
      if (k >= s.items.length) { s.done = true; runSection(i + 1); return; }
      const el = s.items[k++];
      follow(el);
      start(el);
      setTimeout(next, holdAfter(el));
    };
    next();
  }

  // the letter starts as soon as the flap is up
  function startLetter() {
    if (!seq.length) return;
    seq[0].inView = true;
    runSection(0);
  }

  let observing = false;
  function observeAnims() {
    if (observing) return;
    observing = true;
    if (!motion || !("IntersectionObserver" in window)) {
      document.querySelectorAll(".page .reveal").forEach((n) => n.classList.add("is-in"));
      seq.forEach((s) => s.items.forEach(showNow));
      return;
    }
    startLetter();
    listenForReader();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const i = seq.findIndex((s) => s.sec === e.target);
        seq[i].inView = true;
        io.unobserve(e.target);
        runSection(i);
      }
    }, { rootMargin: "0px 0px -15% 0px" });
    seq.slice(1).forEach((s) => io.observe(s.sec));
  }
  if (!intro) observeAnims();
})();
