// ── Dark Mode ─────────────────────────────────────────────────
// FOUC handled inline in <head>; here just wire toggle + respect system pref fallback
const themeToggle = document.getElementById('theme-toggle');
const savedTheme  = localStorage.getItem('theme');
if (savedTheme) {
  document.documentElement.setAttribute('data-theme', savedTheme);
  if (themeToggle) themeToggle.textContent = savedTheme === 'dark' ? '[light]' : '[dark]';
}
if (themeToggle) {
  themeToggle.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    const next    = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('theme', next);
    themeToggle.textContent = next === 'dark' ? '[light]' : '[dark]';
  });
}


// Respect reduced motion — skip heavy animations
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ── Scroll progress + constellation ──────────────────────────
(function initScrollFx() {
  const bar = document.getElementById('scroll-progress');
  let ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const p = max > 0 ? window.scrollY / max : 0;
      if (bar) bar.style.setProperty('--scroll', String(p));
      ticking = false;
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
})();

// ── Constellation canvas (tech vibe) ──────────────────────────
(function initConstellation() {
  const canvas = document.getElementById('bg-canvas');
  if (!canvas || prefersReducedMotion) return;
  // Reduce on mobile / low-power
  const isMobile = window.matchMedia('(max-width: 768px)').matches;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.8);
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  let w, h, particles = [];
  let mouse = { x: -9999, y: -9999 };
  let rafId = 0;

  const COUNT = isMobile ? 55 : 110;
  const LINK_DIST = isMobile ? 110 : 140;
  const MOUSE_DIST = 160;

  function resize() {
    const docH = document.documentElement.scrollHeight;
    w = window.innerWidth;
    h = docH;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed();
  }

  function seed() {
    particles = [];
    for (let i = 0; i < COUNT; i++) {
      particles.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.45,
        vy: (Math.random() - 0.5) * 0.45,
        r: Math.random() * 1.2 + 0.7,
        pulse: Math.random() * Math.PI * 2,
      });
    }
  }

  // Mouse: convert to document coordinates (canvas is absolute, full page)
  window.addEventListener('mousemove', e => { mouse.x = e.clientX + window.scrollX; mouse.y = e.clientY + window.scrollY; }, { passive: true });
  window.addEventListener('mouseleave', () => { mouse.x = -9999; mouse.y = -9999; });

  // Pause when tab hidden
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelAnimationFrame(rafId);
    else rafId = requestAnimationFrame(frame);
  });

  function inViewport(p) {
    const top = window.scrollY - 160;
    const bottom = window.scrollY + window.innerHeight + 160;
    return p.y >= top && p.y <= bottom;
  }

  function frame(t) {
    rafId = requestAnimationFrame(frame);
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const dotColor = isDark ? '245, 240, 235' : '32, 29, 29';
    const lineColor = isDark ? '120, 130, 150' : '70, 80, 110';
    ctx.clearRect(0, 0, w, h);

    // Update positions
    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.pulse += 0.025;
      // Bounce
      if (p.x < 0 || p.x > w) p.vx *= -1;
      if (p.y < 0 || p.y > h) p.vy *= -1;
      p.x = Math.max(0, Math.min(w, p.x));
      p.y = Math.max(0, Math.min(h, p.y));
    }

    // Lines between close particles — only if at least one is near viewport (perf)
    for (let i = 0; i < particles.length; i++) {
      if (!inViewport(particles[i])) continue;
      for (let j = i + 1; j < particles.length; j++) {
        if (!inViewport(particles[j])) continue;
        const dx = particles[i].x - particles[j].x;
        const dy = particles[i].y - particles[j].y;
        const d = Math.hypot(dx, dy);
        if (d < LINK_DIST) {
          const a = (1 - d / LINK_DIST) * 0.22;
          ctx.strokeStyle = `rgba(${lineColor}, ${a.toFixed(3)})`;
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          ctx.moveTo(particles[i].x, particles[i].y);
          ctx.lineTo(particles[j].x, particles[j].y);
          ctx.stroke();
        }
      }
    }

    // Mouse connections
    for (const p of particles) {
      const d = Math.hypot(p.x - mouse.x, p.y - mouse.y);
      if (d < MOUSE_DIST) {
        const a = (1 - d / MOUSE_DIST) * 0.30;
        ctx.strokeStyle = `rgba(${lineColor}, ${a.toFixed(3)})`;
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(mouse.x, mouse.y);
        ctx.stroke();
      }
    }

    // Dots + glow on hover — only draw if in/near viewport
    for (const p of particles) {
      if (!inViewport(p)) continue;
      const d = Math.hypot(p.x - mouse.x, p.y - mouse.y);
      const hover = d < 80 ? 1 : 0;
      const glow = (Math.sin(p.pulse) * 0.15 + 0.85);
      const r = p.r * (hover ? 1.7 : 1) * glow;
      const alpha = 0.55 + glow * 0.18 + hover * 0.22;

      // Outer glow
      if (hover) {
        ctx.fillStyle = `rgba(${dotColor}, 0.20)`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = `rgba(${dotColor}, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();

      // Tiny "data packet" spark traveling along mouse line occasionally
      if (hover && Math.random() < 0.012) {
        ctx.fillStyle = `rgba(${dotColor}, 0.95)`;
        ctx.beginPath();
        ctx.arc(p.x + (mouse.x - p.x) * 0.35, p.y + (mouse.y - p.y) * 0.35, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

  }

  resize();
  window.addEventListener('resize', resize);
  rafId = requestAnimationFrame(frame);
})();

// ── Back to Top ───────────────────────────────────────────────
const backToTop = document.getElementById('back-to-top');
if (backToTop) {
  window.addEventListener('scroll', () => {
    backToTop.classList.toggle('visible', window.scrollY > 400);
  }, { passive: true });
  backToTop.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

// ── Nav: scroll class + mobile toggle + active links ──────────
const nav       = document.querySelector('.nav');
const navToggle = document.getElementById('nav-toggle');
const navLinks  = document.getElementById('nav-links');

window.addEventListener('scroll', () => {
  nav.classList.toggle('scrolled', window.scrollY > 40);
}, { passive: true });

if (navToggle && navLinks) {
  navToggle.addEventListener('click', () => {
    const isOpen = navLinks.classList.toggle('open');
    navToggle.setAttribute('aria-expanded', String(isOpen));
    navToggle.textContent = isOpen ? '[close]' : '[menu]';
  });
  navLinks.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', () => {
      navLinks.classList.remove('open');
      navToggle.setAttribute('aria-expanded', 'false');
      navToggle.textContent = '[menu]';
    });
  });
}

const sections    = document.querySelectorAll('section[id]');
const allNavLinks = document.querySelectorAll('.nav-links a');
function updateActiveLink() {
  let current = '';
  // If at bottom of page, force last section active
  const atBottom = window.innerHeight + window.scrollY >= document.body.offsetHeight - 8;
  if (atBottom && sections.length) {
    current = sections[sections.length - 1].id;
  } else {
    sections.forEach(s => {
      if (s.getBoundingClientRect().top <= 80) current = s.id;
    });
  }
  allNavLinks.forEach(a => {
    a.classList.toggle('active', a.getAttribute('href') === `#${current}`);
  });
}
window.addEventListener('scroll', updateActiveLink, { passive: true });
updateActiveLink();


// ── Typewriter reveal ─────────────────────────────────────────
// Strategy: pre-render full HTML (so layout is locked), then wrap
// every non-space char in .tw-ch span and reveal via rAF — zero jitter.
function typewriterReveal(el) {
  // 1. Make element visible but hidden so we can measure it
  el.style.cssText += ';opacity:1!important;transform:none!important;transition:none!important;visibility:hidden';
  el.classList.add('tw-active');

  // 2. Lock height so layout never shifts during reveal
  const h = el.offsetHeight;
  if (h > 0) el.style.minHeight = h + 'px';

  // 3. Walk DOM and wrap every non-whitespace char in a .tw-ch span
  function wrapNode(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      // Skip pure-whitespace nodes — they are structural (grid/flex gaps)
      // and must NOT become extra grid/flex items
      if (!node.textContent.trim()) return;
      const parent = node.parentNode;
      // Outer wrapper = one flex/grid item; chars live inside it → no gap between chars
      const outer = document.createElement('span');
      outer.style.cssText = 'display:inline;padding:0;margin:0;font:inherit;';
      [...node.textContent].forEach(ch => {
        if (/\s/.test(ch)) {
          outer.appendChild(document.createTextNode(ch));
        } else {
          const s = document.createElement('span');
          s.className = 'tw-ch';
          s.textContent = ch;
          outer.appendChild(s);
        }
      });
      parent.replaceChild(outer, node);
    } else if (node.nodeType === Node.ELEMENT_NODE &&
               node.nodeName !== 'SCRIPT' && node.nodeName !== 'STYLE') {
      [...node.childNodes].forEach(wrapNode);
    }
  }
  wrapNode(el);

  // 4. Now show element — chars invisible via .tw-ch { opacity:0 }
  el.style.visibility = 'visible';

  const spans = Array.from(el.querySelectorAll('.tw-ch'));
  if (!spans.length) return;

  // 5. Reveal all chars over ~450ms using rAF
  const DURATION = 450;
  const start = performance.now();
  let revealed = 0;

  function frame(now) {
    const progress = Math.min(1, (now - start) / DURATION);
    // Ease-out: reveal faster at start, slow at end
    const eased = 1 - Math.pow(1 - progress, 2);
    const target = Math.floor(eased * spans.length);
    while (revealed < target) {
      spans[revealed].classList.add('on');
      revealed++;
    }
    if (revealed < spans.length) {
      requestAnimationFrame(frame);
    } else {
      el.style.minHeight = '';
    }
  }
  requestAnimationFrame(frame);
}

// ── Reveal on scroll — all elements start simultaneously ──────
const revealObserver = new IntersectionObserver(entries => {
  entries.forEach(e => {
    if (e.isIntersecting) {
      const el = e.target;
      revealObserver.unobserve(el);
      typewriterReveal(el);
    }
  });
}, { threshold: 0.08 });
if (prefersReducedMotion) { document.querySelectorAll('.reveal').forEach(el => { el.style.opacity='1'; el.style.transform='none'; }); } else { document.querySelectorAll('.reveal').forEach(el => revealObserver.observe(el)); }

// ── Contact: copy email (button stays hidden without JS or a clipboard) ──
(function initCopyEmail() {
  const button = document.getElementById('contact-copy');
  const status = document.getElementById('contact-copy-status');
  if (!button || !navigator.clipboard) return;
  button.hidden = false;
  let resetTimer;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.email);
      status.textContent = 'copied to clipboard';
    } catch {
      status.textContent = 'copy failed, select the address above';
    }
    clearTimeout(resetTimer);
    resetTimer = setTimeout(() => { status.textContent = ''; }, 2500);
  });
})();

// ── Experience cards: fade up once, staggered (timings from 3d-portfolio) ──
(function initExperienceReveal() {
  const list = document.getElementById('experience-root');
  if (!list || prefersReducedMotion) return;
  const cards = [...list.querySelectorAll('.exp-card')];
  cards.forEach((card, i) => card.style.setProperty('--reveal-delay', `${i * 0.1}s`));
  list.classList.add('exp-list--armed');
  const io = new IntersectionObserver(entries => entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    entry.target.classList.add('is-in');
    io.unobserve(entry.target);
  }), { rootMargin: '-50px' });
  cards.forEach(card => io.observe(card));
})();


// ── ASCII Art: per-character interactive animation ────────────
function initAsciiArt() {
  const pre = document.querySelector('.hero-ascii-art');
  if (!pre) return;

  // Split text into per-char spans preserving whitespace
  const rawText = pre.textContent;
  pre.textContent = '';

  const lines = rawText.split('\n');
  lines.forEach(line => {
    const lineDiv = document.createElement('div');
    lineDiv.style.cssText = 'white-space:pre; line-height:inherit;';
    [...line].forEach(ch => {
      const span = document.createElement('span');
      span.textContent = ch;
      // Only animate non-space chars
      if (ch.trim() !== '') {
        span.className = 'ascii-char';
      }
      lineDiv.appendChild(span);
    });
    pre.appendChild(lineDiv);
  });

  const chars = Array.from(pre.querySelectorAll('.ascii-char'));
  if (!chars.length) return;

  let isMouseOver = false;
  let idleTimer   = null;
  let idleTimeouts = [];

  // ── Mouse interaction ──────────────────────────────────────
  const MAX_DIST   = 90;   // px radius of influence
  const MAX_SCALE  = 2.2;  // char under cursor
  const MIN_SCALE  = 0.75; // chars far away

  function applyMouseEffect(mx, my) {
    chars.forEach(span => {
      const r  = span.getBoundingClientRect();
      const cx = r.left + r.width  / 2;
      const cy = r.top  + r.height / 2;
      const d  = Math.sqrt((mx - cx) ** 2 + (my - cy) ** 2);
      const t  = Math.max(0, 1 - d / MAX_DIST);          // 0→1, 1 = closest
      const scale   = MIN_SCALE + (MAX_SCALE - MIN_SCALE) * t;
      const opacity = 0.25 + 0.75 * t;
      const glow    = t > 0.15
        ? `0 0 ${t * 18}px rgba(253,252,252,${(t * 0.9).toFixed(2)})`
        : 'none';

      span.style.transform   = `scale(${scale.toFixed(3)})`;
      span.style.opacity     = opacity.toFixed(3);
      span.style.textShadow  = glow;
      span.style.color       = t > 0.4
        ? '#ffffff'
        : `rgba(253,252,252,${(0.5 + t * 0.5).toFixed(2)})`;
    });
  }

  function resetChars() {
    chars.forEach(span => {
      span.style.transform  = '';
      span.style.opacity    = '';
      span.style.textShadow = '';
      span.style.color      = '';
    });
  }

  pre.addEventListener('mousemove', e => {
    isMouseOver = true;
    stopIdle();
    applyMouseEffect(e.clientX, e.clientY);
  });

  pre.addEventListener('mouseleave', () => {
    isMouseOver = false;
    resetChars();
    startIdle();
  });

  // ── Idle random pulse ──────────────────────────────────────
  function pulseChar(span) {
    const scale = 1.25 + Math.random() * 0.95;   // 1.25 → 2.2
    span.style.transform  = `scale(${scale.toFixed(2)})`;
    span.style.textShadow = `0 0 12px rgba(253,252,252,0.65)`;
    span.style.color      = '#ffffff';

    const tid = setTimeout(() => {
      if (!isMouseOver) {
        span.style.transform  = '';
        span.style.textShadow = '';
        span.style.color      = '';
      }
    }, 350 + Math.random() * 350);
    idleTimeouts.push(tid);
  }

  function idleTick() {
    if (isMouseOver) return;
    // Pulse 2-4 random chars per tick
    const count = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i++) {
      const delay = i * 90;
      const tid = setTimeout(() => {
        if (!isMouseOver) {
          pulseChar(chars[Math.floor(Math.random() * chars.length)]);
        }
      }, delay);
      idleTimeouts.push(tid);
    }
  }

  function startIdle() {
    stopIdle();
    idleTick(); // fire immediately
    idleTimer = setInterval(idleTick, 380);
  }

  function stopIdle() {
    clearInterval(idleTimer);
    idleTimeouts.forEach(clearTimeout);
    idleTimeouts = [];
  }

  // Start idle after hero entrance animation settles
  setTimeout(startIdle, 1200);
}

if (!prefersReducedMotion) initAsciiArt();


// ── Typed terminal command ─────────────────────────────────────
const commands = [
  '// "Any fool can write code that a computer can understand."',
  '// "First, solve the problem. Then, write the code." — John Johnson',
  '// "Talk is cheap. Show me the code." — Linus Torvalds',
  '// "Programs must be written for people to read." — Abelson & Sussman',
  '// "Make it work, make it right, make it fast." — Kent Beck',
  '// "Simplicity is the soul of efficiency." — Austin Freeman',
  '// "The best error message is the one that never shows up."',
];
let cmdIndex   = 0;
let charIndex  = 0;
let isDeleting = false;
let typePaused = false;
const cmdEl    = document.getElementById('typed-cmd');

function type() {
  if (!cmdEl) return;
  const current = commands[cmdIndex];
  if (!isDeleting) {
    cmdEl.textContent = current.slice(0, ++charIndex);
    if (charIndex === current.length) {
      typePaused = true;
      setTimeout(() => { typePaused = false; isDeleting = true; scheduleType(); }, 2200);
      return;
    }
  } else {
    cmdEl.textContent = current.slice(0, --charIndex);
    if (charIndex === 0) {
      isDeleting = false;
      cmdIndex   = (cmdIndex + 1) % commands.length;
    }
  }
  scheduleType();
}
function scheduleType() {
  if (!typePaused) setTimeout(type, isDeleting ? 28 : 62);
}
setTimeout(type, 1800);


// ── Skills keyboard (3D, lazy) ────────────────────────────────
// Loads three.js only when the section is near; small screens and reduced motion keep the list.
(function initSkillsKeyboard() {
  const section = document.getElementById('skills');
  if (!section || prefersReducedMotion || !matchMedia('(min-width: 769px) and (pointer: fine)').matches) return;
  const io = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    io.disconnect();
    import('./vendor/keyboard/mount.js')
      .then(m => m.mountSkillsKeyboard(section))
      .catch(err => console.warn('3D keyboard failed to load, keeping the skills list.', err));
  }, { rootMargin: '400px 0px' });
  io.observe(section);
})();


// ── GitHub Activity ───────────────────────────────────────────
// Reads data/github-activity.json (regenerated weekly in CI) and
// renders the activity section. Fails silently to keep the page clean.
(function initGitHubActivity() {
  const root = document.getElementById('activity-root');
  if (!root) return;

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function timeAgo(iso) {
    if (!iso) return '';
    const then = new Date(iso).getTime();
    if (Number.isNaN(then)) return '';
    const s = Math.max(0, Math.floor((Date.now() - then) / 1000));
    const units = [[31536000, 'y'], [2592000, 'mo'], [604800, 'w'], [86400, 'd'], [3600, 'h'], [60, 'm']];
    for (const [secs, label] of units) {
      if (s >= secs) return `${Math.floor(s / secs)}${label} ago`;
    }
    return 'just now';
  }

  const fmt = n => Number(n || 0).toLocaleString('en-US');

  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

  // GitHub-style heatmap: 7 rows (Sun→Sat) × N week columns, levels by quartile of the non-zero days
  // so one 80-contribution day doesn't wash every other day out to the palest green.
  function heatmapHtml(cal) {
    if (!cal || !cal.days || !cal.days.length) return '';
    const sorted = cal.days.map(x => x.c).filter(Boolean).sort((a, b) => a - b);
    const q = f => sorted[Math.floor((sorted.length - 1) * f)] ?? 1;
    const cuts = [q(0.25), q(0.5), q(0.75)];
    const level = c => c === 0 ? 0 : 1 + cuts.filter(cut => c > cut).length;

    const first = new Date(cal.days[0].d + 'T00:00:00Z');
    const pad = first.getUTCDay(); // blank cells before the first day so rows line up by weekday
    const cells = [...Array(pad).fill(null), ...cal.days];
    const weeks = Math.ceil(cells.length / 7);

    const labels = [];
    let lastMonth = -1;
    for (let w = 0; w < weeks; w++) {
      const day = cells[w * 7] ?? cells[pad]; // only week 0 starts with padding
      const m = new Date(day.d + 'T00:00:00Z').getUTCMonth();
      if (m === lastMonth) continue;
      lastMonth = m;
      if (w > 0 && weeks - w > 2 && (labels.length === 0 || w - labels.at(-1).w >= 3)) labels.push({ w, name: MONTHS[m] });
    }

    return `
      <div class="activity-block">
        <h3 class="activity-block-title">// contribution calendar</h3>
        <div class="activity-heatmap-wrap" style="--weeks:${weeks}">
          <div class="hm-months" aria-hidden="true">${labels.map(l => `<span style="grid-column:${l.w + 1}">${l.name}</span>`).join('')}</div>
          <div class="activity-heatmap" role="img" aria-label="${esc(cal.total)} contributions in the last year">
            ${cells.map(x => x ? `<span class="hm-cell" data-lvl="${level(x.c)}" title="${esc(x.c)} on ${esc(x.d)}"></span>` : '<span class="hm-cell hm-empty"></span>').join('')}
          </div>
        </div>
        <div class="hm-legend" aria-hidden="true">
          less ${[0, 1, 2, 3, 4].map(l => `<span class="hm-cell" data-lvl="${l}"></span>`).join('')} more
        </div>
      </div>`;
  }

  // Counts from the public calendar, which includes private-repo work; the API's commit and PR totals only see public repos.
  function calendarStats(cal) {
    const days = cal?.days ?? [];
    let run = 0, longest = 0;
    for (const x of days) { run = x.c ? run + 1 : 0; longest = Math.max(longest, run); }
    return [
      { label: 'contributions', value: fmt(cal?.total ?? 0) },
      { label: 'active days', value: String(days.filter(x => x.c).length) },
      { label: 'longest streak', value: `${longest}d` },
    ];
  }

  function render(d) {
    const statsHtml = `
      <div class="activity-stats">
        ${calendarStats(d.calendar).map(x => `
          <div class="activity-stat">
            <span class="activity-stat-value">${esc(x.value)}</span>
            <span class="activity-stat-label">${esc(x.label)}</span>
            <span class="activity-stat-sub">last 12 mo</span>
          </div>`).join('')}
      </div>`;

    const langs = d.languages || [];
    const langHtml = langs.length ? `
      <div class="activity-block">
        <h3 class="activity-block-title">// top languages</h3>
        <div class="activity-langbar" role="img" aria-label="Language distribution">
          ${langs.map(l => `<span style="width:${l.pct}%;background:${esc(l.color)}" title="${esc(l.name)} ${l.pct}%"></span>`).join('')}
        </div>
        <div class="activity-langs">
          ${langs.map(l => `
            <span class="activity-lang">
              <span class="activity-lang-dot" style="background:${esc(l.color)}"></span>
              ${esc(l.name)} <span class="activity-lang-pct">${l.pct}%</span>
            </span>`).join('')}
        </div>
      </div>` : '';

    const lastPush = d.feed?.find(f => f.type === 'push' && f.repo && timeAgo(f.when));
    const profile = `<a href="${esc(d.profileUrl)}" target="_blank" rel="noopener">@${esc(d.username)}</a>`;
    const stamp = [
      lastPush && `last push ${esc(timeAgo(lastPush.when))} to <a href="https://github.com/${esc(lastPush.repo)}" target="_blank" rel="noopener">${esc(lastPush.repo.split('/').pop())}</a>`,
      d.generatedAt && `synced ${esc(timeAgo(d.generatedAt))}`,
      profile,
    ].filter(Boolean).join(' · ');

    root.innerHTML = statsHtml + heatmapHtml(d.calendar) + langHtml + `<p class="activity-stamp">${stamp}</p>`;
    root.dataset.state = 'ready';
    // Narrow screens scroll the heatmap; start at the most recent weeks.
    const wrap = root.querySelector('.activity-heatmap-wrap');
    if (wrap) wrap.scrollLeft = wrap.scrollWidth;
  }

  fetch('data/github-activity.json', { cache: 'no-cache' })
    .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(d => {
      if (!d.generatedAt && !(d.stats && d.stats.publicRepos)) {
        root.innerHTML = '<p class="activity-loading" style="color:var(--color-mute)">no activity data yet — check back after the next deploy.</p>';
        root.dataset.state = 'empty';
        root.setAttribute('aria-busy', 'false');
        return;
      }
      render(d);
      root.setAttribute('aria-busy', 'false');
    })
    .catch(() => {
      root.innerHTML = '<p class="activity-loading" style="color:var(--color-mute)">could not load activity — <a href="https://github.com/PhucVu3008" target="_blank" rel="noopener">view on GitHub →</a></p>';
      root.dataset.state = 'error';
      root.setAttribute('aria-busy', 'false');
    });
})();
