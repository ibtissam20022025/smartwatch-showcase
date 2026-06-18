/* ============================================================
   AURÉLIA Méridian — scroll engine
   ============================================================ */

gsap.registerPlugin(ScrollTrigger);

/* ---------- Config ---------- */
const FRAME_COUNT = 192;
const FRAME_SPEED = 1.9;          // product animation completes by ~1/1.9 ≈ 53% scroll
const IMAGE_SCALE = 0.9;          // padded-cover sweet spot
const framePath = (i) => `frames/frame_${String(i + 1).padStart(4, "0")}.webp`;

/* ---------- Elements ---------- */
const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d", { alpha: false });
const canvasWrap = document.querySelector(".canvas-wrap");
const heroSection = document.getElementById("hero");
const heroContent = document.querySelector(".hero-content");
const scrollContainer = document.getElementById("scroll-container");
const overlay = document.getElementById("dark-overlay");
const header = document.querySelector(".site-header");
const loader = document.getElementById("loader");
const loaderFill = document.getElementById("loader-bar-fill");
const loaderPercent = document.getElementById("loader-percent");

/* ---------- State ---------- */
const frames = new Array(FRAME_COUNT);
let currentFrame = 0;
let bgColor = "#d8d8d6";
let dpr = Math.min(window.devicePixelRatio || 1, 2);

/* ---------- Lenis smooth scroll ---------- */
const lenis = new Lenis({
  duration: 1.25,
  easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
  smoothWheel: true,
});
lenis.on("scroll", ScrollTrigger.update);
gsap.ticker.add((time) => lenis.raf(time * 1000));
gsap.ticker.lagSmoothing(0);
window.lenis = lenis; // exposed for tooling / debugging

/* ---------- Canvas sizing ---------- */
function resizeCanvas() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  drawFrame(currentFrame);
}

/* ---------- Background sampling (so padded borders blend) ---------- */
function sampleBgColor(img) {
  try {
    const s = document.createElement("canvas");
    s.width = 24; s.height = 24;
    const sc = s.getContext("2d");
    sc.drawImage(img, 0, 0, 24, 24);
    // sample the four corners and average
    const pts = [[1, 1], [22, 1], [1, 22], [22, 22]];
    let r = 0, g = 0, b = 0;
    for (const [x, y] of pts) {
      const d = sc.getImageData(x, y, 1, 1).data;
      r += d[0]; g += d[1]; b += d[2];
    }
    r = Math.round(r / 4); g = Math.round(g / 4); b = Math.round(b / 4);
    bgColor = `rgb(${r},${g},${b})`;
  } catch (e) { /* CORS-safe: keep fallback */ }
}

/* ---------- Frame renderer (padded cover) ---------- */
function drawFrame(index) {
  const img = frames[index];
  if (!img || !img.complete) return;
  const cw = canvas.width, ch = canvas.height;
  const iw = img.naturalWidth, ih = img.naturalHeight;
  const scale = Math.max(cw / iw, ch / ih) * IMAGE_SCALE;
  const dw = iw * scale, dh = ih * scale;
  const dx = (cw - dw) / 2, dy = (ch - dh) / 2;
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, cw, ch);
  ctx.drawImage(img, dx, dy, dw, dh);
}

/* ---------- Two-phase preloader ---------- */
function loadImage(i) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => { frames[i] = img; resolve(); };
    img.onerror = () => resolve();
    img.src = framePath(i);
  });
}

async function preload() {
  let loaded = 0;
  const setProgress = (n) => {
    const pct = Math.round((n / FRAME_COUNT) * 100);
    loaderFill.style.width = pct + "%";
    loaderPercent.textContent = pct + "%";
  };

  // Phase 1 — first frames for instant first paint
  const PRIME = 12;
  for (let i = 0; i < PRIME; i++) {
    await loadImage(i);
    loaded++; setProgress(loaded);
  }
  if (frames[0]) { sampleBgColor(frames[0]); resizeCanvas(); }

  // Phase 2 — remaining frames in parallel batches
  const rest = [];
  for (let i = PRIME; i < FRAME_COUNT; i++) {
    rest.push(loadImage(i).then(() => { loaded++; setProgress(loaded); }));
  }
  await Promise.all(rest);

  setProgress(FRAME_COUNT);
  startExperience();
}

/* ---------- Boot the experience ---------- */
function startExperience() {
  resizeCanvas();
  drawFrame(0);

  setTimeout(() => {
    loader.classList.add("hidden");
    lenis.start();
    heroIntro();
  }, 350);

  initHeroTransition();
  initFrameScrub();
  initSections();
  initCounters();
  initMarquee();
  initDarkBand();
  initEndingFade();

  ScrollTrigger.refresh();
}

/* ---------- Hero intro (on load) ---------- */
function heroIntro() {
  const chars = document.querySelectorAll(".hero-heading .char");
  const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
  tl.from(".hero-label", { y: 20, opacity: 0, duration: 0.9 })
    .from(chars, { yPercent: 115, opacity: 0, stagger: 0.045, duration: 1.1 }, "-=0.4")
    .from(".hero-tagline", { y: 24, opacity: 0, duration: 1.0 }, "-=0.6")
    .from(".scroll-indicator", { opacity: 0, duration: 1.0 }, "-=0.4");
}

/* ---------- Circle-wipe hero reveal ---------- */
function initHeroTransition() {
  ScrollTrigger.create({
    trigger: heroSection,
    start: "top top",
    end: "bottom top",
    scrub: true,
    onUpdate: (self) => {
      const p = self.progress;
      // hero content fades & lifts away
      gsap.set(heroContent, { opacity: Math.max(0, 1 - p * 1.5), y: -p * 80 });
      // canvas reveals via expanding circle, then fully uncovers
      if (p >= 0.82) {
        canvasWrap.style.clipPath = "none";
      } else {
        const radius = (p / 0.82) * 145;
        canvasWrap.style.clipPath = `circle(${radius}% at 50% 50%)`;
      }
    },
  });
}

/* ---------- Frame-to-scroll binding ---------- */
function initFrameScrub() {
  ScrollTrigger.create({
    trigger: scrollContainer,
    start: "top top",
    end: "bottom bottom",
    scrub: true,
    onUpdate: (self) => {
      const accelerated = Math.min(self.progress * FRAME_SPEED, 1);
      const index = Math.min(Math.floor(accelerated * FRAME_COUNT), FRAME_COUNT - 1);
      if (index !== currentFrame) {
        currentFrame = index;
        if (index % 18 === 0 && frames[index]) sampleBgColor(frames[index]);
        requestAnimationFrame(() => drawFrame(currentFrame));
      }
    },
  });
}

/* ---------- Section choreography ---------- */
const SELECTOR =
  ".section-label, .section-heading, .section-body, .stat, .stats-label, " +
  ".cta-heading, .cta-note, .cta-button, .cta-subnote";

function buildTimeline(section) {
  const type = section.dataset.animation;
  const children = section.querySelectorAll(SELECTOR);
  const tl = gsap.timeline({ paused: true });
  switch (type) {
    case "fade-up":
      tl.from(children, { y: 54, opacity: 0, stagger: 0.12, duration: 0.95, ease: "power3.out" });
      break;
    case "slide-left":
      tl.from(children, { x: -90, opacity: 0, stagger: 0.13, duration: 0.95, ease: "power3.out" });
      break;
    case "slide-right":
      tl.from(children, { x: 90, opacity: 0, stagger: 0.13, duration: 0.95, ease: "power3.out" });
      break;
    case "scale-up":
      tl.from(children, { scale: 0.86, opacity: 0, transformOrigin: "left center", stagger: 0.12, duration: 1.0, ease: "power2.out" });
      break;
    case "stagger-up":
      tl.from(children, { y: 64, opacity: 0, stagger: 0.13, duration: 0.85, ease: "power3.out" });
      break;
    case "clip-reveal":
      tl.from(children, { clipPath: "inset(100% 0 0 0)", opacity: 0, stagger: 0.14, duration: 1.15, ease: "power4.inOut" });
      break;
    default:
      tl.from(children, { y: 40, opacity: 0, stagger: 0.1, duration: 0.9, ease: "power3.out" });
  }
  return tl;
}

let statsShown = false;

function initSections() {
  const sections = [...document.querySelectorAll(".scroll-section")].map((el) => ({
    el,
    enter: parseFloat(el.dataset.enter) / 100,
    leave: parseFloat(el.dataset.leave) / 100,
    persist: el.dataset.persist === "true",
    tl: buildTimeline(el),
    shown: false,
  }));

  ScrollTrigger.create({
    trigger: scrollContainer,
    start: "top top",
    end: "bottom bottom",
    scrub: true,
    onUpdate: (self) => {
      const p = self.progress;
      sections.forEach((s) => {
        const within = s.persist ? p >= s.enter : p >= s.enter && p <= s.leave;
        if (within && !s.shown) {
          s.shown = true;
          s.el.style.visibility = "visible";
          gsap.to(s.el, { opacity: 1, duration: 0.45, overwrite: "auto" });
          s.tl.play();
          if (s.persist) s.el.style.pointerEvents = "auto";
          if (s.el.classList.contains("section-stats") && !statsShown) {
            statsShown = true;
            runCounters();
          }
        } else if (!within && s.shown) {
          s.shown = false;
          s.tl.reverse();
          s.el.style.pointerEvents = "none";
          gsap.to(s.el, {
            opacity: 0, duration: 0.4, overwrite: "auto",
            onComplete: () => { if (!s.shown) s.el.style.visibility = "hidden"; },
          });
        }
      });
    },
  });
}

/* ---------- Count-up stats ---------- */
function runCounters() {
  document.querySelectorAll(".stat-number").forEach((el) => {
    const target = parseFloat(el.dataset.value);
    const decimals = parseInt(el.dataset.decimals || "0", 10);
    const obj = { v: 0 };
    gsap.to(obj, {
      v: target,
      duration: 2.0,
      ease: "power2.out",
      onUpdate: () => {
        el.textContent = decimals === 0
          ? Math.round(obj.v).toLocaleString("en-US")
          : obj.v.toFixed(decimals);
      },
    });
  });
}
function initCounters() { /* triggered via initSections when the band appears */ }

/* ---------- Horizontal marquee ---------- */
function initMarquee() {
  document.querySelectorAll(".marquee-wrap").forEach((wrap) => {
    const speed = parseFloat(wrap.dataset.scrollSpeed) || -22;
    const enter = parseFloat(wrap.dataset.enter) / 100;
    const leave = parseFloat(wrap.dataset.leave) / 100;
    const text = wrap.querySelector(".marquee-text");

    gsap.to(text, {
      xPercent: speed,
      ease: "none",
      scrollTrigger: { trigger: scrollContainer, start: "top top", end: "bottom bottom", scrub: true },
    });

    const fade = 0.05;
    ScrollTrigger.create({
      trigger: scrollContainer,
      start: "top top",
      end: "bottom bottom",
      scrub: true,
      onUpdate: (self) => {
        const p = self.progress;
        let o = 0;
        if (p >= enter - fade && p < enter) o = (p - (enter - fade)) / fade;
        else if (p >= enter && p <= leave) o = 1;
        else if (p > leave && p <= leave + fade) o = 1 - (p - leave) / fade;
        wrap.style.opacity = o;
      },
    });
  });
}

/* ---------- Stats veil (light) — softens the video so the specs read crisp ---------- */
function initDarkBand() {
  const band = document.querySelector(".section-stats");
  const enter = parseFloat(band.dataset.enter) / 100;
  const leave = parseFloat(band.dataset.leave) / 100;
  const fade = 0.04;
  const PEAK = 0.9; // near-paper veil; a faint product ghost remains for texture
  ScrollTrigger.create({
    trigger: scrollContainer,
    start: "top top",
    end: "bottom bottom",
    scrub: true,
    onUpdate: (self) => {
      const p = self.progress;
      let o = 0;
      if (p >= enter - fade && p < enter) o = PEAK * ((p - (enter - fade)) / fade);
      else if (p >= enter && p <= leave) o = PEAK;
      else if (p > leave && p <= leave + fade) o = PEAK * (1 - (p - leave) / fade);
      overlay.style.opacity = o;
    },
  });
}

/* ---------- Ending: dissolve product to clean paper for the CTA ---------- */
function initEndingFade() {
  const start = 0.90, end = 0.965; // after the stats overlay has fully cleared
  ScrollTrigger.create({
    trigger: scrollContainer,
    start: "top top",
    end: "bottom bottom",
    scrub: true,
    onUpdate: (self) => {
      const p = self.progress;
      let o = 1;
      if (p >= end) o = 0;
      else if (p > start) o = 1 - (p - start) / (end - start);
      canvasWrap.style.opacity = o;
    },
  });
}

/* ---------- Resize ---------- */
let resizeTimer;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    resizeCanvas();
    ScrollTrigger.refresh();
  }, 180);
});

/* ---------- Go ---------- */
lenis.stop();          // hold scroll until frames are ready
resizeCanvas();
preload();
