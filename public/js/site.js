/* site.js - CasaBatangueño hero cinema, volumetric clouds, search popovers, cards, Leaflet map, shared-element flight & application */
let map, markerLayer, detailMiniMap;
let allPropertiesCache = [];
let currentList = [];

const ALANGILAN = [13.7845, 121.0735];
const FAVS_KEY = 'CasaBatangueño_favs';

const SLIDE_CAPTIONS = [
  {
    title: 'Discover Alangilan',
    desc: 'Verified apartments, dormitories, and rooms near BatStateU Alangilan and Golden Country Homes.',
  },
  {
    title: 'Places to stay',
    desc: 'Student dorms, boarding houses, studio units, and private rooms with live bed availability.',
  },
  {
    title: 'Apply online',
    desc: 'Compare monthly rates in ₱, inspect house rules, and receive an instant APP reference number.',
  },
];

// Search state shared between hero search bar and detail application form
const OPEN_PROPERTY_SESSION_KEY = 'CasaBatangueño_open_property_' + location.pathname;
const _savedSearch = readStore(SEARCH_DRAFT_KEY, {}) || {};
const searchState = {
  q: typeof _savedSearch.q === 'string' ? _savedSearch.q : '',
  type: typeof _savedSearch.type === 'string' ? _savedSearch.type : '',
  onlyAvailable: !!_savedSearch.onlyAvailable,
  moveInDate: typeof _savedSearch.moveInDate === 'string' ? _savedSearch.moveInDate : '',
  minPrice: typeof _savedSearch.minPrice === 'string' ? _savedSearch.minPrice : '',
  maxPrice: typeof _savedSearch.maxPrice === 'string' ? _savedSearch.maxPrice : '',
  occupants: Number(_savedSearch.occupants) > 0 ? Math.min(10, Number(_savedSearch.occupants)) : 1,
  occupantsSet: !!_savedSearch.occupantsSet,
  amenity: typeof _savedSearch.amenity === 'string' ? _savedSearch.amenity : '',
};

function saveSearchState(patch = {}) {
  Object.assign(searchState, patch);
  writeStore(SEARCH_DRAFT_KEY, {
    q: searchState.q,
    type: searchState.type,
    onlyAvailable: searchState.onlyAvailable,
    moveInDate: searchState.moveInDate,
    minPrice: searchState.minPrice,
    maxPrice: searchState.maxPrice,
    occupants: searchState.occupants,
    occupantsSet: searchState.occupantsSet,
    amenity: searchState.amenity,
  });
}

function getFavs() {
  try {
    return new Set(JSON.parse(localStorage.getItem(FAVS_KEY) || '[]').map(Number));
  } catch {
    return new Set();
  }
}

function toggleFav(id, btn) {
  const favs = getFavs();
  const numId = Number(id);
  const liked = !favs.has(numId);
  if (liked) favs.add(numId);
  else favs.delete(numId);
  localStorage.setItem(FAVS_KEY, JSON.stringify([...favs]));
  document.querySelectorAll(`[data-fav="${numId}"]`).forEach((el) => {
    el.classList.toggle('is-liked', liked);
    el.setAttribute('aria-pressed', String(liked));
    el.innerHTML = heartIconSvg(liked);
  });
  if (btn) {
    btn.classList.remove('is-pop');
    void btn.offsetWidth;
    btn.classList.add('is-pop');
    setTimeout(() => btn.classList.remove('is-pop'), 260);
  }
}

function heartIconSvg(filled = false) {
  return `<svg width="15" height="15" viewBox="0 0 24 24" fill="${filled ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21.3l7.8-7.8 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>
  </svg>`;
}

function amenityIconSvg(name) {
  const lower = String(name || '').toLowerCase();
  if (lower.includes('wi-fi') || lower.includes('wifi')) {
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.6a10 10 0 0 1 14 0"/><path d="M8.5 16.1a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1"/></svg>`;
  }
  if (lower.includes('cctv') || lower.includes('security') || lower.includes('keycard')) {
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 5-3.2 8.7-7 10-3.8-1.3-7-5-7-10V6l7-3z"/><path d="M9.5 12l2 2 3.5-3.5"/></svg>`;
  }
  if (lower.includes('air') || lower.includes('ac')) {
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1"/></svg>`;
  }
  if (lower.includes('laundry')) {
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="2.5" width="16" height="19" rx="2"/><circle cx="12" cy="13.5" r="4.5"/><path d="M8 6h2"/></svg>`;
  }
  if (lower.includes('generator') || lower.includes('backup')) {
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/></svg>`;
  }
  if (lower.includes('study') || lower.includes('lounge')) {
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`;
  }
  if (lower.includes('kitchen')) {
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10h18M6 10v9a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-9M9 6V3M15 6V3"/></svg>`;
  }
  return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9 12l2 2 4-4"/></svg>`;
}

// ---------------- Procedural Volumetric Clouds (pure black bg for screen blend) ----------------
function generateVolumetricClouds() {
  const frontEl = $('#cloudFrontImg');
  const backEl = $('#cloudBackImg');
  const topEl = $('#cloudTopImg');
  if (!frontEl && !backEl && !topEl) return;

  const w = 1400;
  const h = 680;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  // Deterministic pseudo-random soft cumulus bank across bottom
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const puffs = 72;
  for (let i = 0; i < puffs; i++) {
    const t = i / puffs;
    const x = t * w + (rand() - 0.5) * 140;
    const y = h * (0.48 + rand() * 0.48);
    const r = 130 + rand() * 210;
    const alpha = 0.08 + rand() * 0.12;
    const g = ctx.createRadialGradient(x, y, r * 0.08, x, y, r);
    g.addColorStop(0, `rgba(244, 255, 248, ${alpha * 1.45})`);
    g.addColorStop(0.45, `rgba(228, 248, 236, ${alpha * 0.8})`);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Dense lower cloud mist band
  const baseGrad = ctx.createLinearGradient(0, h * 0.36, 0, h);
  baseGrad.addColorStop(0, 'rgba(0,0,0,0)');
  baseGrad.addColorStop(0.55, 'rgba(232,250,238,0.22)');
  baseGrad.addColorStop(1, 'rgba(244,255,248,0.68)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, h * 0.36, w, h * 0.64);

  const dataUrl = `url("${canvas.toDataURL('image/jpeg', 0.88)}")`;
  if (frontEl) frontEl.style.backgroundImage = dataUrl;
  if (backEl) backEl.style.backgroundImage = dataUrl;
  if (topEl) topEl.style.backgroundImage = dataUrl;
}

// ---------------- Hero Cinema: Slides, Misty Wipe, Concentric Rail, Ken Burns, Scroll ----------------
function initHeroCinema() {
  const hero = $('#hero');
  if (!hero) return;

  const slides = $$('.hero-slide', hero);
  const photos = slides.map((s) => $('.slide-photo', s));
  const mistBand = $('#mistBand');
  const thumbs = $$('.rail-thumb', hero);
  const ringInner = $('#ringInner');
  const ringOuter = $('#ringOuter');
  const connector = $('#railConnector');
  const caption = $('#railCaption');
  const captionTitle = $('#railCaptionTitle');
  const captionDesc = $('#railCaptionDesc');
  const captionBar = $('#railCaptionBar');
  const slideStack = $('#slideStack');
  const cloudBottom = $('#cloudBottom');
  const cloudTop = $('#cloudTop');
  const rail = $('#heroRail');

  let activeIdx = 0;
  let queuedIdx = null;
  let wipeRaf = null;
  let autoTimer = null;
  let captionTimer = null;
  let isTransitioning = false;
  let slideStartTime = performance.now();
  let pointerX = 0;
  let pointerY = 0;

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function layoutRail(idx = activeIdx) {
    const vw = window.innerWidth;
    if (vw <= 640) {
      thumbs.forEach((btn) => {
        btn.style.width = '';
        btn.style.height = '';
        btn.style.left = '';
        btn.style.top = '';
        btn.style.transitionDelay = '';
        btn.classList.toggle('is-active', Number(btn.dataset.thumb) === idx);
      });
      if (ringInner) ringInner.style.cssText = '';
      if (ringOuter) ringOuter.style.cssText = '';
      if (connector) connector.style.cssText = '';
      if (caption) caption.style.cssText = '';
      return;
    }

    const vh = hero.getBoundingClientRect().height || window.innerHeight;
    const activeSize = clamp(vw * 0.113, 96, 190);
    const inactiveSize = clamp(vw * 0.054, 46, 92);
    const gap = Math.max(8, vw * 0.009);
    const centerX = vw * 0.855;
    let curTop = 74 + vh * 0.085;

    // Order in DOM: top = slide 2, middle = slide 1, bottom = slide 0
    let activeCenterY = curTop;
    let activeLeft = centerX - activeSize / 2;

    thumbs.forEach((btn) => {
      const sIdx = Number(btn.dataset.thumb);
      const isAct = sIdx === idx;
      const size = isAct ? activeSize : inactiveSize;
      const left = centerX - size / 2;
      btn.style.width = `${size}px`;
      btn.style.height = `${size}px`;
      btn.style.left = `${left}px`;
      btn.style.top = `${curTop}px`;
      btn.classList.toggle('is-active', isAct);
      if (isAct) {
        activeCenterY = curTop + size / 2;
        activeLeft = left;
      }
      curTop += size + gap;
    });

    const innerR = activeSize / 2 + vw * 0.05;
    const outerR = activeSize / 2 + vw * 0.108;
    if (ringInner) {
      ringInner.style.width = `${innerR * 2}px`;
      ringInner.style.height = `${innerR * 2}px`;
      ringInner.style.left = `${centerX - innerR}px`;
      ringInner.style.top = `${activeCenterY - innerR}px`;
    }
    if (ringOuter) {
      ringOuter.style.width = `${outerR * 2}px`;
      ringOuter.style.height = `${outerR * 2}px`;
      ringOuter.style.left = `${centerX - outerR}px`;
      ringOuter.style.top = `${activeCenterY - outerR}px`;
    }

    const connW = Math.max(40, vw * 0.047);
    const connLeft = activeLeft - vw * 0.008 - connW;
    if (connector) {
      connector.style.width = `${connW}px`;
      connector.style.left = `${connLeft}px`;
      connector.style.top = `${activeCenterY - 1.5}px`;
    }

    const barH = Math.max(84, vw * 0.065);
    if (captionBar) captionBar.style.height = `${barH}px`;
    if (caption) {
      const capRight = connLeft - Math.max(16, vw * 0.012);
      const capW = Math.min(340, Math.max(220, vw * 0.25));
      caption.style.width = `${capW}px`;
      caption.style.left = `${Math.max(20, capRight - capW)}px`;
      caption.style.top = `${activeCenterY - barH / 2}px`;
    }
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function goToSlide(nextIdx) {
    if (nextIdx === activeIdx) return;
    if (isTransitioning) {
      queuedIdx = nextIdx;
      return;
    }
    isTransitioning = true;
    const prevIdx = activeIdx;
    activeIdx = nextIdx;

    const outgoing = slides[prevIdx];
    const incoming = slides[nextIdx];
    const outPhoto = photos[prevIdx];
    const inPhoto = photos[nextIdx];
    const mobileMode = window.innerWidth <= 640;

    // Rail re-layouts and hides connector/caption on desktop
    layoutRail(nextIdx);
    if (!mobileMode) {
      if (connector) connector.classList.remove('is-visible');
      if (caption) caption.classList.remove('is-visible');
      clearTimeout(captionTimer);
      captionTimer = setTimeout(() => {
        const copy = SLIDE_CAPTIONS[nextIdx];
        if (captionTitle && copy) captionTitle.textContent = copy.title;
        if (captionDesc && copy) captionDesc.textContent = copy.desc;
        if (connector) connector.classList.add('is-visible');
        if (caption) caption.classList.add('is-visible');
      }, 650);
    } else {
      const copy = SLIDE_CAPTIONS[nextIdx];
      if (captionTitle && copy) captionTitle.textContent = copy.title;
      if (captionDesc && copy) captionDesc.textContent = copy.desc;
    }

    slides.forEach((s) => {
      s.classList.remove('is-active', 'is-outgoing', 'is-incoming');
      s.style.webkitMaskImage = '';
      s.style.maskImage = '';
      s.style.opacity = '';
    });

    outgoing.classList.add('is-outgoing');

    if (mobileMode) {
      incoming.style.opacity = '0';
      if (inPhoto) inPhoto.style.transform = 'translate3d(0, 0, 0) scale(1.09)';
      incoming.classList.add('is-incoming');
      if (mistBand) mistBand.style.opacity = '0';
    } else {
      const initMask = 'linear-gradient(to left, #000 0%, rgba(0,0,0,.6) 0%, transparent 0%)';
      incoming.style.webkitMaskImage = initMask;
      incoming.style.maskImage = initMask;
      if (inPhoto) inPhoto.style.transform = 'translate3d(2%, 0, 0) scale(1.12)';
      incoming.classList.add('is-incoming');
    }

    const start = performance.now();
    const duration = mobileMode ? 900 : 1250;

    if (wipeRaf) cancelAnimationFrame(wipeRaf);
    function step(now) {
      const raw = Math.min(1, (now - start) / duration);
      const p = easeInOutCubic(raw);

      if (mobileMode) {
        incoming.style.opacity = String(p);
        const inScale = 1.09 - 0.05 * p;
        if (inPhoto) inPhoto.style.transform = `translate3d(0, 0, 0) scale(${inScale})`;
        const outScale = 1.04 + 0.03 * p;
        if (outPhoto) outPhoto.style.transform = `translate3d(0, 0, 0) scale(${outScale})`;
      } else {
        const transStart = p * 135;
        const opaqueEnd = Math.max(0, transStart - 35);
        const mid = Math.max(0, (opaqueEnd + transStart) / 2);
        const end = Math.min(100, Math.max(0, transStart));
        const mask = `linear-gradient(to left, #000 ${Math.min(100, opaqueEnd)}%, rgba(0,0,0,.6) ${Math.min(100, mid)}%, transparent ${end}%)`;
        incoming.style.webkitMaskImage = mask;
        incoming.style.maskImage = mask;

        const inScale = 1.12 - 0.08 * p;
        const inShift = 2 * (1 - p);
        if (inPhoto) inPhoto.style.transform = `translate3d(${inShift}%, 0, 0) scale(${inScale})`;

        const outScale = 1.04 + 0.05 * p;
        const outShift = -2 * p;
        if (outPhoto) outPhoto.style.transform = `translate3d(${outShift}%, 0, 0) scale(${outScale})`;

        if (mistBand) {
          const vw = window.innerWidth;
          const bandW = vw * 0.34;
          const edgeX = vw * (1 - transStart / 100);
          mistBand.style.opacity = String(Math.sin(Math.PI * p) * 0.95);
          mistBand.style.transform = `translate3d(${edgeX - bandW * 0.5}px, 0, 0)`;
        }
      }

      if (raw < 1) {
        wipeRaf = requestAnimationFrame(step);
      } else {
        wipeRaf = null;
        outgoing.classList.remove('is-outgoing');
        outgoing.style.opacity = '';
        incoming.classList.remove('is-incoming');
        incoming.classList.add('is-active');
        incoming.style.opacity = '';
        incoming.style.webkitMaskImage = '';
        incoming.style.maskImage = '';
        if (mistBand) mistBand.style.opacity = '0';
        slideStartTime = performance.now();
        isTransitioning = false;
        if (queuedIdx !== null && queuedIdx !== activeIdx) {
          const next = queuedIdx;
          queuedIdx = null;
          goToSlide(next);
        } else {
          queuedIdx = null;
        }
      }
    }
    wipeRaf = requestAnimationFrame(step);
  }

  function restartAutoAdvance() {
    clearInterval(autoTimer);
    autoTimer = setInterval(() => {
      if (document.hidden) return;
      if (typeof window.isDetailOpen === 'function' && window.isDetailOpen()) return;
      goToSlide((activeIdx + 1) % slides.length);
    }, 5200);
  }

  thumbs.forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.thumb);
      goToSlide(idx);
      restartAutoAdvance();
    });
  });

  // Staggered intro word-rise & thumbnail scale-in
  slides.forEach((slide) => {
    $$('.word-rise', slide).forEach((w, i) => {
      w.style.transitionDelay = `${250 + i * 90}ms`;
    });
  });
  if (window.innerWidth > 640) {
    thumbs.forEach((btn, i) => {
      btn.style.transitionDelay = `${350 + i * 140}ms, 0ms, 0ms, 0ms, ${350 + i * 140}ms, 0ms`;
    });
  }

  layoutRail(0);
  if (connector) connector.classList.remove('is-visible');
  if (caption) caption.classList.remove('is-visible');

  requestAnimationFrame(() => {
    hero.classList.add('is-intro');
    setTimeout(() => {
      if (connector) connector.classList.add('is-visible');
      if (caption) caption.classList.add('is-visible');
      thumbs.forEach((btn) => { btn.style.transitionDelay = '0ms'; });
    }, 900);
  });

  // Continuous slow Ken Burns + pointer parallax on live slide
  hero.addEventListener('mousemove', (e) => {
    const rect = hero.getBoundingClientRect();
    pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
  }, { passive: true });

  function kenBurnsLoop(now) {
    if (!isTransitioning && !document.hidden) {
      const vh = hero.offsetHeight || window.innerHeight || 800;
      if (window.scrollY <= vh) {
        const elapsed = Math.min(12, (now - slideStartTime) / 1000);
        const scale = 1.04 + elapsed * 0.0035;
        const px = -pointerX * 0.6;
        const py = -pointerY * 0.5;
        const livePhoto = photos[activeIdx];
        if (livePhoto) {
          livePhoto.style.transform = `translate3d(${px}%, ${py}%, 0) scale(${scale})`;
        }
      }
    }
    requestAnimationFrame(kenBurnsLoop);
  }
  requestAnimationFrame(kenBurnsLoop);

  // Scroll choreography
  function onScrollHero() {
    const sy = Math.max(0, window.scrollY);
    const vh = window.innerHeight || 800;
    if (slideStack) slideStack.style.transform = `translate3d(0, ${sy * 0.42}px, 0)`;
    if (cloudBottom) {
      const sc = 1 + (0.35 * sy) / vh;
      cloudBottom.style.transform = `translate3d(0, ${-sy * 0.38}px, 0) scale(${sc})`;
    }
    if (cloudTop) {
      const op = Math.max(0, Math.min(1, sy / (0.45 * vh)));
      cloudTop.style.opacity = String(op);
      cloudTop.style.transform = `translate3d(0, ${-sy * 0.16}px, 0)`;
    }
    if (rail) {
      const railOp = Math.max(0, Math.min(1, 1 - sy / (0.5 * vh)));
      rail.style.opacity = String(railOp);
      rail.style.transform = `translate3d(0, ${sy * 0.2}px, 0)`;
    }
  }

  let lastResizeW = window.innerWidth;
  window.addEventListener('scroll', onScrollHero, { passive: true });
  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    if (w <= 640 && lastResizeW <= 640) return;
    lastResizeW = w;
    layoutRail(activeIdx);
  }, { passive: true });
  restartAutoAdvance();
}

// ---------------- Hero Search Bar & Popovers ----------------
function initHeroSearch() {
  const form = $('#heroSearchForm');
  if (!form) return;

  const fields = $$('.search-field', form);
  const popType = $('#popType');
  const popDate = $('#popDate');
  const popGuests = $('#popGuests');
  const pops = [popType, popDate, popGuests].filter(Boolean);

  const qInput = $('#q');
  const typeSub = $('#typeSubLabel');
  const moveInSub = $('#moveInSubLabel');
  const occSub = $('#occupantsSubLabel');
  const minPriceEl = $('#minPrice');
  const maxPriceEl = $('#maxPrice');
  const onlyAvailEl = $('#onlyAvailable');

  const occCountEl = $('#occCount');
  const occMinus = $('#occMinus');
  const occPlus = $('#occPlus');

  let calYear = 2026;
  let calMonth = 11; // 0-indexed (11 = December)
  if (searchState.moveInDate && /^\d{4}-\d{2}-\d{2}$/.test(searchState.moveInDate)) {
    const [sy, sm] = searchState.moveInDate.split('-').map(Number);
    if (sy && sm) {
      calYear = sy;
      calMonth = sm - 1;
    }
  }

  function setActiveField(name) {
    fields.forEach((f) => {
      const isMatch = f.dataset.field === name;
      f.classList.toggle('is-active', isMatch);
      if (f.tagName === 'BUTTON') f.setAttribute('aria-expanded', String(isMatch));
    });
    if (popType) popType.classList.toggle('is-open', name === 'type');
    if (popDate) popDate.classList.toggle('is-open', name === 'movein');
    if (popGuests) popGuests.classList.toggle('is-open', name === 'occupants');
  }

  function closeAllPopovers() {
    pops.forEach((p) => p.classList.remove('is-open'));
    fields.forEach((f) => {
      if (f.tagName === 'BUTTON') f.setAttribute('aria-expanded', 'false');
    });
  }

  fields.forEach((f) => {
    f.addEventListener('click', (e) => {
      e.stopPropagation();
      const name = f.dataset.field;
      const targetPop = name === 'type' ? popType : name === 'movein' ? popDate : name === 'occupants' ? popGuests : null;
      const alreadyOpen = targetPop && targetPop.classList.contains('is-open');
      if (alreadyOpen) closeAllPopovers();
      else setActiveField(name);
      if (name === 'location' && qInput) qInput.focus();
    });
  });

  pops.forEach((p) => p.addEventListener('click', (e) => e.stopPropagation()));
  document.addEventListener('click', closeAllPopovers);

  // Restore saved hero search inputs
  if (qInput && searchState.q) qInput.value = searchState.q;
  if (typeSub) typeSub.textContent = searchState.type || 'Any type';
  $$('.type-opt', form).forEach((b) => {
    b.classList.toggle('is-selected', (b.dataset.type || '') === searchState.type);
  });
  if (onlyAvailEl) onlyAvailEl.checked = !!searchState.onlyAvailable;
  if (minPriceEl && searchState.minPrice) minPriceEl.value = searchState.minPrice;
  if (maxPriceEl && searchState.maxPrice) maxPriceEl.value = searchState.maxPrice;

  // Type selection
  $$('.type-opt', form).forEach((btn) => {
    btn.addEventListener('click', () => {
      $$('.type-opt', form).forEach((b) => b.classList.remove('is-selected'));
      btn.classList.add('is-selected');
      saveSearchState({ type: btn.dataset.type || '' });
      if (typeSub) typeSub.textContent = searchState.type || 'Any type';
      loadFeatured();
    });
  });

  if (onlyAvailEl) {
    onlyAvailEl.addEventListener('change', () => {
      saveSearchState({ onlyAvailable: onlyAvailEl.checked });
      loadFeatured();
    });
  }

  // Calendar rendering (Monday first)
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const todayIso = new Date().toISOString().slice(0, 10);
  if (searchState.moveInDate && moveInSub) {
    const [y, m, d] = searchState.moveInDate.split('-').map(Number);
    if (y && m && d) moveInSub.textContent = `${SHORT_MONTHS[m - 1]} ${d}, ${y}`;
  }

  function renderCalendar() {
    const grid = $('#calGrid');
    const monthLabel = $('#calMonthLabel');
    if (!grid || !monthLabel) return;
    monthLabel.textContent = `${MONTHS[calMonth]} ${calYear}`;

    const dows = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
    let html = dows.map((d) => `<div class="cal-dow">${d}</div>`).join('');

    const firstDay = new Date(calYear, calMonth, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();

    for (let i = 0; i < startOffset; i++) {
      html += '<div></div>';
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const mm = String(calMonth + 1).padStart(2, '0');
      const dd = String(day).padStart(2, '0');
      const iso = `${calYear}-${mm}-${dd}`;
      const disabled = iso < todayIso;
      const selected = searchState.moveInDate === iso;
      html += `<button type="button" class="cal-day${selected ? ' is-selected' : ''}" data-date="${iso}" ${disabled ? 'disabled' : ''}>${day}</button>`;
    }
    grid.innerHTML = html;

    $$('.cal-day', grid).forEach((dBtn) => {
      dBtn.addEventListener('click', () => {
        saveSearchState({ moveInDate: dBtn.dataset.date });
        const [y, m, d] = searchState.moveInDate.split('-').map(Number);
        if (moveInSub) moveInSub.textContent = `${SHORT_MONTHS[m - 1]} ${d}, ${y}`;
        renderCalendar();
        // Open Occupants popover automatically after picking move-in date
        setTimeout(() => setActiveField('occupants'), 160);
      });
    });
  }

  if ($('#calPrev')) {
    $('#calPrev').addEventListener('click', () => {
      calMonth--;
      if (calMonth < 0) { calMonth = 11; calYear--; }
      renderCalendar();
    });
  }
  if ($('#calNext')) {
    $('#calNext').addEventListener('click', () => {
      calMonth++;
      if (calMonth > 11) { calMonth = 0; calYear++; }
      renderCalendar();
    });
  }
  renderCalendar();

  if (minPriceEl) {
    minPriceEl.addEventListener('input', () => { saveSearchState({ minPrice: minPriceEl.value.trim() }); });
  }
  if (maxPriceEl) {
    maxPriceEl.addEventListener('input', () => { saveSearchState({ maxPrice: maxPriceEl.value.trim() }); });
  }

  // Occupants stepper
  function updateOccupantsUI() {
    if (occCountEl) occCountEl.textContent = String(searchState.occupants);
    if (occMinus) occMinus.disabled = searchState.occupants <= 1;
    if (occPlus) occPlus.disabled = searchState.occupants >= 10;
    if (occSub) {
      occSub.textContent = searchState.occupantsSet
        ? `${searchState.occupants} ${searchState.occupants === 1 ? 'occupant' : 'occupants'}`
        : 'Add guests';
    }
  }
  if (occMinus) {
    occMinus.addEventListener('click', () => {
      if (searchState.occupants > 1) {
        saveSearchState({ occupants: searchState.occupants - 1, occupantsSet: true });
        updateOccupantsUI();
        loadFeatured();
      }
    });
  }
  if (occPlus) {
    occPlus.addEventListener('click', () => {
      if (searchState.occupants < 10) {
        saveSearchState({ occupants: searchState.occupants + 1, occupantsSet: true });
        updateOccupantsUI();
        loadFeatured();
      }
    });
  }
  updateOccupantsUI();

  if (qInput) {
    let qTimer;
    qInput.addEventListener('input', () => {
      saveSearchState({ q: qInput.value.trim() });
      clearTimeout(qTimer);
      qTimer = setTimeout(loadFeatured, 250);
    });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    closeAllPopovers();
    saveSearchState({
      q: qInput ? qInput.value.trim() : '',
      minPrice: minPriceEl ? minPriceEl.value.trim() : '',
      maxPrice: maxPriceEl ? maxPriceEl.value.trim() : '',
    });
    await loadFeatured();
    const stays = $('#stays');
    if (stays) stays.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

// ---------------- Card Component & Scroll Entrance ----------------
function cardHtml(p) {
  const favs = getFavs();
  const liked = favs.has(Number(p.id));
  const imgSrc = (p.images && p.images[0]) || '/images/APT-01.png';
  const roomsText = `${p.availableRoomsCount} of ${p.totalRoomsCount} rooms · ${p.availableBedsCount} beds free`;
  return `<article class="stay-card" data-property-id="${p.id}" tabindex="0" role="button" aria-label="View details for ${esc(p.name)}">
    <img class="stay-card-img" loading="lazy" src="${esc(imgSrc)}" alt="${esc(p.name)}">
    <div class="stay-card-scrim"></div>
    <div class="stay-price-pill">${money(p.monthlyPrice)}<small>/month</small></div>
    <button type="button" class="stay-heart-btn${liked ? ' is-liked' : ''}" data-fav="${p.id}" aria-label="Save ${esc(p.name)}" aria-pressed="${liked}">
      ${heartIconSvg(liked)}
    </button>
    <div class="stay-card-info">
      <h3 class="stay-card-title">${esc(p.name)}</h3>
      <div class="stay-card-loc">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 1 1 13 0c0 5.4-6.5 11-6.5 11z"/>
          <circle cx="12" cy="10" r="2.2"/>
        </svg>
        <span>${esc(p.city)} · ${esc(p.propertyType)}</span>
      </div>
      <div class="stay-card-meta">
        <span>${esc(roomsText)}</span>
        <span class="stay-stars" aria-label="Verified listing">★★★★★<span>4.8</span></span>
      </div>
    </div>
  </article>`;
}

function observeCardEntrances(container) {
  const cards = $$('.stay-card', container);
  if (!cards.length) return;
  if (!('IntersectionObserver' in window)) {
    cards.forEach((c) => c.classList.add('is-in'));
    return;
  }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        const idx = cards.indexOf(entry.target);
        entry.target.style.transitionDelay = `${(idx % 4) * 90}ms`;
        entry.target.classList.add('is-in');
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });
  cards.forEach((c) => io.observe(c));
}

// ---------------- Featured & Rentals Data Fetching ----------------
async function loadFeatured() {
  const featuredEl = $('#featuredCards');
  if (!featuredEl) return;

  const params = new URLSearchParams();
  if (searchState.q) params.set('q', searchState.q);
  if (searchState.type) params.set('type', searchState.type);
  if (searchState.minPrice) params.set('minPrice', searchState.minPrice);
  if (searchState.maxPrice) params.set('maxPrice', searchState.maxPrice);
  if (searchState.occupantsSet && searchState.occupants > 0) params.set('occupants', String(searchState.occupants));
  if (searchState.onlyAvailable) params.set('onlyAvailable', 'true');

  try {
    const qs = params.toString();
    const list = await api('/public/properties' + (qs ? '?' + qs : ''));
    if (!qs) allPropertiesCache = list;
    currentList = list;
    const subEl = $('#staysSub');
    if (subEl) {
      subEl.textContent = qs
        ? `${list.length} propert${list.length === 1 ? 'y' : 'ies'} matching your filters in Alangilan, Batangas City.`
        : 'Verified apartments, dormitories, studio units, and boarding houses in Alangilan, Batangas City.';
    }
    featuredEl.innerHTML = list.length
      ? list.map(cardHtml).join('')
      : '<div class="empty" style="grid-column:1/-1">No properties match your current filters. Try clearing a filter or viewing all rentals.</div>';
    observeCardEntrances(featuredEl);
  } catch (e) {
    featuredEl.innerHTML = `<div class="empty" style="grid-column:1/-1">${esc(e.message)}</div>`;
  }
}

// ---------------- Rentals Page Map + Filters ----------------
function initMap() {
  map = L.map('map').setView(ALANGILAN, 15);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap contributors', maxZoom: 19 }).addTo(map);
  markerLayer = L.layerGroup().addTo(map);
}

function drawMap(list) {
  if (!map || !markerLayer) return;
  markerLayer.clearLayers();
  list.forEach((p) => {
    L.marker([p.latitude, p.longitude]).addTo(markerLayer).bindPopup(
      `<strong>${esc(p.name)}</strong><br>${money(p.monthlyPrice)}/mo<br><a href="#" data-details="${p.id}">View details</a>`
    );
  });
  if (list.length) map.fitBounds(list.map((p) => [p.latitude, p.longitude]), { padding: [40, 40], maxZoom: 15 });
  else map.setView(ALANGILAN, 15);
}

function populateAmenities(list) {
  const sel = $('#amenity');
  if (!sel) return;
  const currentVal = sel.value;
  const all = [...new Set(list.flatMap((p) => p.amenities || []))].sort();
  sel.innerHTML = '<option value="">Any amenity</option>' + all.map((a) => `<option value="${esc(a)}">${esc(a)}</option>`).join('');
  if (currentVal) sel.value = currentVal;
}

function saveRentalsFilters() {
  saveSearchState({
    q: $('#q') ? $('#q').value.trim() : '',
    type: $('#type') ? $('#type').value.trim() : '',
    minPrice: $('#minPrice') ? $('#minPrice').value.trim() : '',
    maxPrice: $('#maxPrice') ? $('#maxPrice').value.trim() : '',
    occupants: $('#occupants') && $('#occupants').value ? Math.min(10, Math.max(1, Number($('#occupants').value) || 1)) : 1,
    occupantsSet: !!($('#occupants') && $('#occupants').value.trim()),
    amenity: $('#amenity') ? $('#amenity').value.trim() : '',
    onlyAvailable: !!($('#onlyAvailable') && $('#onlyAvailable').checked),
  });
}

function readFilterParams() {
  const params = new URLSearchParams();
  ['q', 'type', 'minPrice', 'maxPrice', 'occupants', 'amenity'].forEach((id) => {
    const el = $('#' + id);
    if (el && el.value.trim()) params.set(id, el.value.trim());
  });
  const avail = $('#onlyAvailable');
  if (avail && avail.checked) params.set('onlyAvailable', 'true');
  return params;
}

function applyQueryParams() {
  const qs = new URLSearchParams(location.search);
  const hasExplicitQuery = ['q', 'type', 'minPrice', 'maxPrice', 'occupants', 'amenity', 'onlyAvailable'].some((k) => qs.has(k));
  if (hasExplicitQuery) {
    ['q', 'type', 'minPrice', 'maxPrice', 'occupants', 'amenity'].forEach((id) => {
      const el = $('#' + id);
      if (el && qs.has(id)) el.value = qs.get(id);
    });
    const avail = $('#onlyAvailable');
    if (avail && qs.get('onlyAvailable') === 'true') avail.checked = true;
    saveRentalsFilters();
  } else {
    if ($('#q') && searchState.q) $('#q').value = searchState.q;
    if ($('#type') && searchState.type) $('#type').value = searchState.type;
    if ($('#minPrice') && searchState.minPrice) $('#minPrice').value = searchState.minPrice;
    if ($('#maxPrice') && searchState.maxPrice) $('#maxPrice').value = searchState.maxPrice;
    if ($('#occupants') && searchState.occupantsSet && searchState.occupants) $('#occupants').value = String(searchState.occupants);
    if ($('#amenity') && searchState.amenity) $('#amenity').value = searchState.amenity;
    if ($('#onlyAvailable')) $('#onlyAvailable').checked = !!searchState.onlyAvailable;
  }
}

async function loadProperties() {
  const cardsEl = $('#cards');
  if (!cardsEl) return;
  const params = readFilterParams();
  try {
    const list = await api('/public/properties?' + params);
    currentList = list;
    if (!params.toString()) allPropertiesCache = list;
    if ($('#count')) $('#count').textContent = `${list.length} propert${list.length === 1 ? 'y' : 'ies'} found`;
    cardsEl.innerHTML = list.length ? list.map(cardHtml).join('') : '<div class="empty" style="grid-column:1/-1">No properties match your filters.</div>';
    observeCardEntrances(cardsEl);
    drawMap(list);
  } catch (e) {
    cardsEl.innerHTML = `<div class="empty" style="grid-column:1/-1">${esc(e.message)}</div>`;
  }
}

// ---------------- Shared-Element Flight & Full-Screen Detail + Application View ----------------
let detailOpen = false;

window.isDetailOpen = () => detailOpen;

window.closeDetailView = () => {
  const overlay = $('#detailOverlay');
  if (!overlay || !detailOpen) return;
  detailOpen = false;
  writeSession(OPEN_PROPERTY_SESSION_KEY, null);
  overlay.classList.remove('is-revealed', 'is-open');
  overlay.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
  if (typeof window.updateNavSolid === 'function') window.updateNavSolid();
  setTimeout(() => {
    if (!detailOpen) {
      if (detailMiniMap) {
        try { detailMiniMap.remove(); } catch {}
        detailMiniMap = null;
      }
      overlay.innerHTML = '';
    }
  }, 560);
};

async function openDetails(id, sourceCardEl = null) {
  const overlay = $('#detailOverlay');
  if (!overlay) return;
  writeSession(OPEN_PROPERTY_SESSION_KEY, String(id));

  // Locate source image rect before DOM shifts
  const srcImg = sourceCardEl ? $('.stay-card-img', sourceCardEl) : null;
  const srcRect = srcImg ? srcImg.getBoundingClientRect() : null;
  const initialImgSrc = srcImg ? srcImg.getAttribute('src') : '';

  const [p, allProps] = await Promise.all([
    api('/public/properties/' + id),
    allPropertiesCache.length ? Promise.resolve(allPropertiesCache) : api('/public/properties'),
  ]);
  if (!allPropertiesCache.length) allPropertiesCache = allProps;

  // Check if customer is signed in to prefill form
  let me = null;
  if (typeof CUSTOMER_TOKEN_KEY === 'string' && localStorage.getItem(CUSTOMER_TOKEN_KEY)) {
    try {
      const u = await api('/auth/me', { tokenKey: CUSTOMER_TOKEN_KEY });
      if (u && u.role === 'customer') me = u;
    } catch {
      localStorage.removeItem(CUSTOMER_TOKEN_KEY);
    }
  }

  const formatPhDigits = (val) => {
    let d = String(val || '').replace(/\D/g, '');
    if (d.startsWith('63') && d.length > 10) d = d.slice(2);
    if (d.startsWith('0')) d = d.slice(1);
    d = d.slice(0, 10);
    return [d.slice(0, 3), d.slice(3, 6), d.slice(6, 10)].filter(Boolean).join(' ');
  };
  const prefillPhone = me && me.phone ? formatPhDigits(me.phone) : '';
  const minDate = new Date().toISOString().slice(0, 10);
  const defaultMoveIn = searchState.moveInDate && searchState.moveInDate >= minDate ? searchState.moveInDate : '';

  const applyDraft = readStore(APPLY_DRAFT_KEY, {}) || {};
  const propDraft = (applyDraft.byProperty && applyDraft.byProperty[String(p.id)]) || {};
  const draftFullName = applyDraft.fullName !== undefined && applyDraft.fullName !== '' ? applyDraft.fullName : (me ? me.fullName : '');
  const draftEmail = applyDraft.email !== undefined && applyDraft.email !== '' ? applyDraft.email : (me ? me.email : '');
  const draftPhone = applyDraft.contactNumber !== undefined && applyDraft.contactNumber !== '' ? applyDraft.contactNumber : prefillPhone;
  const draftRoomType = propDraft.preferredRoomType || p.propertyType;
  const draftMoveIn = propDraft.expectedMoveInDate !== undefined ? propDraft.expectedMoveInDate : defaultMoveIn;
  const draftOccupants = propDraft.occupants || searchState.occupants || 1;
  const draftMessage = propDraft.message !== undefined ? propDraft.message : (applyDraft.message || '');

  // Collect unique gallery photos (property photos + room interior photos)
  const roomImgs = (p.rooms || []).flatMap((r) => r.images || []);
  const gallery = [...new Set([...(p.images || []), ...roomImgs].filter(Boolean))];
  if (!gallery.length) gallery.push(initialImgSrc || '/images/APT-01.png');
  const mainSrc = gallery[0];
  const thumbList = gallery.slice(0, 3);
  const extraCount = Math.max(0, gallery.length - 3);

  const favs = getFavs();
  const liked = favs.has(Number(p.id));
  const types = ['Apartment', 'Dormitory', 'Boarding House', 'Studio Unit', 'Shared Room', 'Private Room'];
  const similar = allProps.filter((x) => x.id !== p.id).slice(0, 4);

  const roomsRows = (p.rooms || []).map((r) => `
    <tr data-room-type="${esc(r.roomType)}" style="${r.status === 'Available' ? 'cursor:pointer' : ''}">
      <td><strong>${esc(r.roomNumber)}</strong></td>
      <td>${esc(r.roomType)}</td>
      <td>${r.availableBeds}/${r.capacity}</td>
      <td>${money(r.monthlyPrice)}</td>
      <td>${badge(r.status)}</td>
    </tr>`).join('');

  overlay.innerHTML = `<div class="detail-inner">
    <nav class="detail-crumb detail-reveal" style="transition-delay:180ms" aria-label="Breadcrumb">
      <button type="button" id="detailHomeBtn">Home</button>
      <span aria-hidden="true">›</span>
      <a href="/rentals.html">Rentals</a>
      <span aria-hidden="true">›</span>
      <span>${esc(p.propertyType)}</span>
      <span aria-hidden="true">›</span>
      <span class="is-muted">${esc(p.name)}, ${esc(p.city)}</span>
    </nav>

    <div class="detail-cols">
      <div>
        <div class="detail-main-photo-wrap" id="detailMainWrap">
          <img class="detail-main-photo${srcRect ? '' : ' is-landed'}" id="detailMainImg" src="${esc(mainSrc)}" alt="${esc(p.name)}">
          <button type="button" class="stay-heart-btn${liked ? ' is-liked' : ''}" data-fav="${p.id}" aria-label="Save ${esc(p.name)}" aria-pressed="${liked}">
            ${heartIconSvg(liked)}
          </button>
        </div>

        <div class="detail-thumbs detail-reveal" style="transition-delay:250ms">
          ${thumbList.map((img, i) => `
            <button type="button" class="detail-thumb" data-gallery-src="${esc(img)}" aria-label="View photo ${i + 1}">
              <img src="${esc(img)}" alt="${esc(p.name)} photo ${i + 1}">
              ${i === 2 && extraCount > 0 ? `<span class="detail-thumb-more">+${extraCount}</span>` : ''}
            </button>`).join('')}
        </div>

        <div class="detail-section-box detail-reveal" style="transition-delay:320ms">
          <h3>Room Availability</h3>
          <div style="overflow:auto">
            <table class="detail-rooms-table">
              <thead><tr><th>Room</th><th>Type</th><th>Beds free</th><th>Price/mo</th><th>Status</th></tr></thead>
              <tbody>${roomsRows || '<tr><td colspan="5" class="muted">No rooms listed.</td></tr>'}</tbody>
            </table>
          </div>
        </div>

        <div class="detail-section-box detail-reveal" style="transition-delay:390ms">
          <h3>Location in Alangilan</h3>
          <p class="muted" style="margin:0 0 10px">${esc(p.address)}, ${esc(p.city)}</p>
          <div id="detailMiniMap" style="height:220px;border-radius:12px"></div>
        </div>
      </div>

      <div>
        <div class="detail-reveal" style="transition-delay:250ms">
          <h1 class="detail-title">${esc(p.name)}</h1>
          <div class="detail-host-row">
            <span>Managed by</span>
            <img class="detail-host-avatar" src="/assets/aistudio/image_20c07129.png" alt="Lance Caringal">
            <strong>Lance Caringal</strong>
            <span>· ${esc(p.contactPhone)} · ${esc(p.contactEmail)}</span>
          </div>
        </div>

        <div class="detail-reveal" style="transition-delay:320ms">
          <h2 class="detail-about-head">About ${esc(p.name)}</h2>
          <p class="detail-desc">${esc(p.description)}</p>
        </div>

        <div class="booking-card detail-reveal" id="bookingCard" style="transition-delay:390ms">
          <div class="booking-price">${money(p.monthlyPrice)} <span>/month</span></div>
          ${me ? `<p class="muted" style="margin:0 0 10px">Applying as <strong>${esc(me.fullName)}</strong></p>` : ''}
          <form id="detailApplyForm">
            <div class="booking-grid">
              <div class="booking-box">
                <label for="appFullName">Full name *</label>
                <input id="appFullName" name="fullName" value="${esc(draftFullName)}" placeholder="Juan Dela Cruz" required>
              </div>
              <div class="booking-box">
                <label for="appEmail">Email *</label>
                <input id="appEmail" name="email" type="email" value="${esc(draftEmail)}" placeholder="name@gmail.com" required>
              </div>
              <div class="booking-box">
                <label for="appPhone">Contact number *</label>
                <div class="booking-phone-wrap">
                  <span class="booking-phone-prefix">+63</span>
                  <input id="appPhone" name="contactNumber" type="tel" inputmode="numeric" maxlength="12" placeholder="9** *** ****" value="${esc(draftPhone)}" required autocomplete="tel-national">
                </div>
              </div>
              <div class="booking-box">
                <label for="appRoomType">Preferred room type</label>
                <select id="appRoomType" name="preferredRoomType">
                  ${types.map((t) => `<option ${t === draftRoomType ? 'selected' : ''}>${t}</option>`).join('')}
                </select>
              </div>
              <div class="booking-box">
                <label for="appMoveIn">Expected move-in *</label>
                <input id="appMoveIn" name="expectedMoveInDate" type="date" min="${minDate}" value="${esc(draftMoveIn)}" required>
              </div>
              <div class="booking-box">
                <label for="appOccupants">Occupants</label>
                <input id="appOccupants" name="occupants" type="number" min="1" max="10" value="${esc(draftOccupants)}">
              </div>
            </div>
            <div class="booking-box" style="margin-bottom:10px">
              <label for="appMessage">Message (optional)</label>
              <textarea id="appMessage" name="message" rows="2" maxlength="500" placeholder="Share your preferred room or move-in schedule…">${esc(draftMessage)}</textarea>
            </div>
            <button type="submit" class="booking-submit-btn" id="detailSubmitBtn">Apply Now</button>
          </form>
        </div>

        <div class="detail-rating-row detail-reveal" style="transition-delay:460ms">
          <div class="detail-rating-score">
            <strong>4.8</strong>
            <span class="muted">(${p.availableRoomsCount} open · ${p.totalRoomsCount} total)</span>
            <span class="detail-stars-red" aria-label="5 stars">★★★★★</span>
          </div>
          <div class="detail-avatars" aria-hidden="true">
            <img src="/assets/aistudio/image_20c07129.png" alt="">
            <img src="/assets/aistudio/image_20c07129.png" alt="">
            <img src="/assets/aistudio/image_20c07129.png" alt="">
          </div>
        </div>

        <div class="detail-reveal" style="transition-delay:530ms">
          <h3 style="margin:0 0 12px;font-family:'Gilda Display',Georgia,serif;font-weight:400;font-size:20px">Amenities</h3>
          <div class="detail-amenities-grid">
            ${(p.amenities || []).map((a) => `
              <div class="detail-amenity">
                ${amenityIconSvg(a)}
                <span>${esc(a)}</span>
              </div>`).join('')}
          </div>
        </div>

        <div class="detail-section-box detail-reveal" style="transition-delay:600ms">
          <h3>House Rules</h3>
          <ul class="detail-rules-list">
            ${(p.houseRules || []).map((r) => `<li>${esc(r)}</li>`).join('')}
          </ul>
        </div>
      </div>
    </div>

    ${similar.length ? `
    <div class="detail-similar detail-reveal" style="transition-delay:670ms">
      <h2>Similar Places to Stay</h2>
      <div class="stays-grid" id="similarCardsGrid">
        ${similar.map(cardHtml).join('')}
      </div>
    </div>` : ''}
  </div>`;

  // Open overlay & lock page scroll
  detailOpen = true;
  overlay.scrollTop = 0;
  overlay.setAttribute('aria-hidden', 'false');
  overlay.classList.add('is-open');
  document.body.style.overflow = 'hidden';
  if (typeof window.updateNavSolid === 'function') window.updateNavSolid();

  // Shared-element flight animation
  const targetWrap = $('#detailMainWrap', overlay);
  const targetImg = $('#detailMainImg', overlay);
  if (srcRect && targetWrap && targetImg) {
    const destRect = targetWrap.getBoundingClientRect();
    const clone = document.createElement('img');
    clone.src = initialImgSrc || mainSrc;
    clone.className = 'flight-clone';
    clone.style.top = `${srcRect.top}px`;
    clone.style.left = `${srcRect.left}px`;
    clone.style.width = `${srcRect.width}px`;
    clone.style.height = `${srcRect.height}px`;
    clone.style.borderRadius = '12px';
    document.body.appendChild(clone);

    requestAnimationFrame(() => {
      clone.style.transition = 'top 900ms cubic-bezier(.65,0,.35,1), left 900ms cubic-bezier(.65,0,.35,1), width 900ms cubic-bezier(.65,0,.35,1), height 900ms cubic-bezier(.65,0,.35,1), border-radius 900ms cubic-bezier(.65,0,.35,1)';
      clone.style.top = `${destRect.top}px`;
      clone.style.left = `${destRect.left}px`;
      clone.style.width = `${destRect.width}px`;
      clone.style.height = `${destRect.height}px`;
      clone.style.borderRadius = '10px';
    });

    setTimeout(() => {
      if (targetImg) targetImg.classList.add('is-landed');
      clone.remove();
    }, 920);
  }

  requestAnimationFrame(() => {
    overlay.classList.add('is-revealed');
  });

  // Reveal similar cards inside detail view immediately
  $$('.stay-card', overlay).forEach((c) => c.classList.add('is-in'));

  // Init Leaflet mini-map
  setTimeout(() => {
    const mapEl = $('#detailMiniMap', overlay);
    if (mapEl && typeof L !== 'undefined') {
      if (detailMiniMap) {
        try { detailMiniMap.remove(); } catch {}
      }
      detailMiniMap = L.map(mapEl).setView([p.latitude, p.longitude], 15);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap contributors' }).addTo(detailMiniMap);
      L.marker([p.latitude, p.longitude]).addTo(detailMiniMap);
    }
  }, 150);

  // Wire breadcrumb Home close
  const homeBtn = $('#detailHomeBtn', overlay);
  if (homeBtn) homeBtn.addEventListener('click', window.closeDetailView);

  // Wire gallery thumbnail switcher
  $$('[data-gallery-src]', overlay).forEach((btn) => {
    btn.addEventListener('click', () => {
      if (targetImg) {
        targetImg.src = btn.dataset.gallerySrc;
        targetImg.classList.add('is-landed');
      }
    });
  });

  const applyForm = $('#detailApplyForm', overlay);

  const persistApplyDraft = () => {
    if (!applyForm) return;
    const prev = readStore(APPLY_DRAFT_KEY, {}) || {};
    const byProperty = { ...(prev.byProperty || {}) };
    const fullName = applyForm.elements.fullName?.value ?? '';
    const email = applyForm.elements.email?.value ?? '';
    const contactNumber = applyForm.elements.contactNumber?.value ?? '';
    const preferredRoomType = applyForm.elements.preferredRoomType?.value ?? p.propertyType;
    const expectedMoveInDate = applyForm.elements.expectedMoveInDate?.value ?? '';
    const occupants = applyForm.elements.occupants?.value ?? '1';
    const message = applyForm.elements.message?.value ?? '';
    byProperty[String(p.id)] = { preferredRoomType, expectedMoveInDate, occupants, message };
    writeStore(APPLY_DRAFT_KEY, {
      ...prev,
      fullName,
      email,
      contactNumber,
      message,
      byProperty,
    });
  };

  // Wire clicking an Available room row to set preferredRoomType
  $$('[data-room-type]', overlay).forEach((row) => {
    row.addEventListener('click', () => {
      const sel = $('#appRoomType', overlay);
      if (sel && row.dataset.roomType) {
        sel.value = row.dataset.roomType;
        persistApplyDraft();
      }
    });
  });

  // Wire +63 phone formatting & application submit
  const phoneInput = $('#appPhone', overlay);
  if (phoneInput) {
    phoneInput.addEventListener('input', () => {
      phoneInput.value = formatPhDigits(phoneInput.value);
      persistApplyDraft();
    });
  }

  if (applyForm) {
    applyForm.addEventListener('input', persistApplyDraft);
    applyForm.addEventListener('change', persistApplyDraft);
    applyForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = $('#detailSubmitBtn', overlay);
      const body = Object.fromEntries(new FormData(applyForm));
      const digits = String(body.contactNumber || '').replace(/\D/g, '');
      if (!/^9\d{9}$/.test(digits)) {
        return toast('Contact number must follow +63 9** *** **** format.', true);
      }
      const rawPhone = formatPhDigits(body.contactNumber);
      body.contactNumber = `+63 ${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6, 10)}`;
      body.propertyId = p.id;

      const origLabel = submitBtn ? submitBtn.textContent : 'Apply Now';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Submitting…';
      }

      try {
        const opts = { method: 'POST', body };
        if (me && typeof CUSTOMER_TOKEN_KEY === 'string') opts.tokenKey = CUSTOMER_TOKEN_KEY;
        const r = await api('/public/applications', opts);

        const prev = readStore(APPLY_DRAFT_KEY, {}) || {};
        const byProperty = { ...(prev.byProperty || {}) };
        delete byProperty[String(p.id)];
        writeStore(APPLY_DRAFT_KEY, {
          fullName: String(body.fullName || '').trim(),
          email: String(body.email || '').trim(),
          contactNumber: rawPhone,
          message: '',
          byProperty,
        });

        const sentNote = r.emailSent
          ? `A confirmation email was sent to <strong>${esc(r.email)}</strong>. Please click the verification link in your inbox.`
          : `Your application was saved for <strong>${esc(r.email)}</strong>. Automated email delivery is not configured on the server yet.`;

        const bookingCard = $('#bookingCard', overlay);
        if (bookingCard) {
          bookingCard.innerHTML = `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px">
              <strong style="font-size:18px;color:var(--ink)">Application Received</strong>
              <span class="badge b-ok">Booked ✓</span>
            </div>
            <p class="muted" style="margin:0 0 6px">Your reference number:</p>
            <div class="ref">${esc(r.referenceNumber)}</div>
            <p class="muted" style="margin:8px 0 14px">Status: <strong>${esc(r.status)}</strong> · ${sentNote}</p>
            <div style="display:flex;gap:10px;flex-wrap:wrap">
              <button class="btn ghost sm" type="button" id="resendConfirmBtn">Resend confirmation email</button>
              <button class="btn sm" type="button" id="doneDetailBtn">Back to listings</button>
            </div>`;

          const doneBtn = $('#doneDetailBtn', bookingCard);
          if (doneBtn) doneBtn.onclick = window.closeDetailView;

          const resendBtn = $('#resendConfirmBtn', bookingCard);
          if (resendBtn) {
            resendBtn.onclick = async () => {
              resendBtn.disabled = true;
              resendBtn.textContent = 'Sending…';
              try {
                const rr = await api('/public/applications/resend-confirmation', {
                  method: 'POST',
                  body: { referenceNumber: r.referenceNumber, email: r.email },
                  tokenKey: null,
                });
                if (rr.alreadyConfirmed) toast('Your application is already confirmed.');
                else if (rr.emailSent) toast('Confirmation email resent to ' + r.email + '.');
                else toast('Email delivery is not configured on the server yet.', true);
              } catch (err) {
                toast(err.message, true);
              } finally {
                if (resendBtn.isConnected) {
                  resendBtn.disabled = false;
                  resendBtn.textContent = 'Resend confirmation email';
                }
              }
            };
          }
        }
      } catch (err) {
        toast(err.message, true);
        if (submitBtn && submitBtn.isConnected) {
          submitBtn.disabled = false;
          submitBtn.textContent = origLabel;
        }
      }
    });
  }
}

// ---------------- Delegated Clicks & Keyboard ----------------
document.addEventListener('click', (e) => {
  const favBtn = e.target.closest('[data-fav]');
  if (favBtn) {
    e.preventDefault();
    e.stopPropagation();
    toggleFav(favBtn.dataset.fav, favBtn);
    return;
  }

  const card = e.target.closest('.stay-card[data-property-id]');
  if (card) {
    e.preventDefault();
    openDetails(card.dataset.propertyId, card).catch((x) => toast(x.message, true));
    return;
  }

  const d = e.target.closest('[data-details]');
  if (d) {
    e.preventDefault();
    openDetails(d.dataset.details).catch((x) => toast(x.message, true));
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && detailOpen) {
    window.closeDetailView();
    return;
  }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('stay-card')) {
    e.preventDefault();
    openDetails(e.target.dataset.propertyId, e.target).catch((x) => toast(x.message, true));
  }
});

// ---------------- Rentals Hero Mosaic 5-Photo Crossfade ----------------
function initRentalsMosaicFade() {
  const mosaic = $('.cb-sub-hero-mosaic');
  if (!mosaic) return;

  const configs = [
    {
      selector: '.cb-mosaic-frame--main',
      sources: ['/images/APT-04.png', '/images/APT-05.png', '/images/APT-01.png', '/images/APT-02.png', '/images/APT-03.png'],
      alts: [
        'Apartment exterior in Alangilan',
        'Residential rental building in Alangilan',
        'Urban apartment on Neptune St., Alangilan',
        'Student dormitory in Golden Country Homes',
        'Modern studio building along Alangilan Highway',
      ],
    },
    {
      selector: '.cb-mosaic-frame--inset',
      sources: ['/images/Room-04.png', '/images/Room-05.png', '/images/Room-01.png', '/images/Room-02.png', '/images/Room-03.png'],
      alts: [
        'Furnished rental interior',
        'Clean boarding room interior',
        'Neptune St. apartment interior',
        'Golden Country Homes dormitory room',
        'Alangilan studio unit interior',
      ],
    },
  ];

  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  configs.forEach(({ selector, sources, alts }) => {
    const frame = $(selector, mosaic);
    if (!frame) return;
    let activeImg = $('img', frame);
    if (!activeImg) return;

    sources.forEach((src) => {
      const pre = new Image();
      pre.src = src;
    });

    activeImg.style.zIndex = '2';

    let backImg = document.createElement('img');
    backImg.alt = alts[1];
    backImg.referrerPolicy = 'no-referrer';
    backImg.src = sources[1];
    backImg.className = 'is-entering';
    backImg.style.zIndex = '1';
    frame.appendChild(backImg);

    let idx = 0;
    let swapping = false;

    setInterval(async () => {
      if (swapping || document.hidden) return;
      idx = (idx + 1) % sources.length;
      const nextSrc = sources[idx];
      const nextAlt = alts[idx];

      if (reducedMotion) {
        activeImg.src = nextSrc;
        activeImg.alt = nextAlt;
        return;
      }

      swapping = true;
      backImg.style.transition = 'none';
      backImg.classList.remove('is-zoomed');
      backImg.classList.add('is-entering');
      backImg.style.zIndex = '3';
      backImg.src = nextSrc;
      backImg.alt = nextAlt;
      if (typeof backImg.decode === 'function') {
        try { await backImg.decode(); } catch {}
      }
      void backImg.offsetWidth;
      backImg.style.transition = '';

      requestAnimationFrame(() => {
        backImg.classList.remove('is-entering');
        backImg.classList.add('is-zoomed');
      });

      setTimeout(() => {
        backImg.style.zIndex = '2';
        activeImg.style.transition = 'none';
        activeImg.style.zIndex = '1';
        activeImg.classList.remove('is-zoomed');
        activeImg.classList.add('is-entering');
        void activeImg.offsetWidth;
        activeImg.style.transition = '';
        [activeImg, backImg] = [backImg, activeImg];
        swapping = false;
      }, 1250);
    }, 3000);
  });
}

// ---------------- Boot ----------------
(async function start() {
  generateVolumetricClouds();
  initHeroCinema();
  initHeroSearch();
  initRentalsMosaicFade();

  if ($('#map')) initMap();

  if ($('#featuredCards')) {
    await loadFeatured();
  }

  if ($('#filters')) {
    try {
      const allProps = await api('/public/properties');
      allPropertiesCache = allProps;
      populateAmenities(allProps);
    } catch (_) {}
    applyQueryParams();
    await loadProperties();

    let timer;
    $('#filters').addEventListener('input', () => {
      saveRentalsFilters();
      clearTimeout(timer);
      timer = setTimeout(loadProperties, 250);
    });
    if ($('#onlyAvailable')) $('#onlyAvailable').onchange = () => { saveRentalsFilters(); loadProperties(); };
    if ($('#amenity')) $('#amenity').onchange = () => { saveRentalsFilters(); loadProperties(); };
    if ($('#reset')) {
      $('#reset').onclick = () => {
        ['q', 'type', 'minPrice', 'maxPrice', 'occupants', 'amenity'].forEach((id) => {
          if ($('#' + id)) $('#' + id).value = '';
        });
        if ($('#onlyAvailable')) $('#onlyAvailable').checked = false;
        saveSearchState({
          q: '', type: '', onlyAvailable: false, moveInDate: '',
          minPrice: '', maxPrice: '', occupants: 1, occupantsSet: false, amenity: '',
        });
        writeStore(SEARCH_DRAFT_KEY, null);
        if (history.replaceState) history.replaceState(null, '', '/rentals.html');
        loadProperties();
      };
    }
  }

  const reopenedPropertyId = readSession(OPEN_PROPERTY_SESSION_KEY, null);
  if (reopenedPropertyId && $('#detailOverlay')) {
    openDetails(reopenedPropertyId).catch(() => writeSession(OPEN_PROPERTY_SESSION_KEY, null));
  }

  let lastPublicSync = Date.now();
  const syncPublicOnFocus = () => {
    if (document.visibilityState === 'hidden' || detailOpen) return;
    if (Date.now() - lastPublicSync < 5000) return;
    lastPublicSync = Date.now();
    if ($('#featuredCards')) loadFeatured();
    if ($('#cards')) loadProperties();
  };
  document.addEventListener('visibilitychange', syncPublicOnFocus);
  window.addEventListener('focus', syncPublicOnFocus);
})();
