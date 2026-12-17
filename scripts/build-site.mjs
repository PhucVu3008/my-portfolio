#!/usr/bin/env node
// Renders data.json into the <!-- build:x --> regions of index.html so content ships as static HTML.
// Usage: node scripts/build-site.mjs [--check]   (--check exits 1 when index.html is stale)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const indexPath = resolve(root, 'index.html');
const data = JSON.parse(readFileSync(resolve(root, 'data.json'), 'utf8'));

const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const delay = i => `reveal-delay-${(i % 5) + 1}`;
const SOCIAL_LINKS = ['linkedin', 'github', 'kaggle'];

const allSkills = data.skills.flatMap(g => g.items);
const skillsByName = new Map(allSkills.map(s => [s.name, s]));
// "Next.js 14", "Docker / Compose", "PyTorch (basic)" -> the bare tool name, so project tags find their skill logo.
const baseName = name => name.split(/ (?:\/|\(|\d)/)[0];
const skillsByBase = new Map(allSkills.map(s => [baseName(s.name), s]));
const logoFor = name => {
  const skill = skillsByName.get(name) ?? skillsByBase.get(baseName(name));
  if (!skill) return '';
  const [source, icon] = skill.icon.split(':');
  return `<img src="assets/icons/${esc(source)}-${esc(icon)}.svg" alt="" width="14" height="14" loading="lazy" />`;
};

// Fields named desc/bullets/highlights/about/outcome hold trusted HTML from data.json; everything else is escaped.
const renderers = {
  // Non-breaking spaces stop a wrapped headline from starting a line with "·" or splitting "AI & ERP".
  hero: ({ person: p }) => `
        <span class="hero-badge">[*]  ${esc(p.badge)}</span>
        <p class="hero-name">${esc(p.name)} <span class="hero-name-alias">— ${esc(p.alias)}</span></p>
        <h1 class="hero-headline">${esc(p.headline).replace(/ · /g, '&nbsp;· ').replace(/ &amp; /g, '&nbsp;&amp;&nbsp;')}</h1>
        <p class="hero-tagline">${esc(p.tagline)}</p>`,

  about: d => `
      <div class="about-grid">
        <p class="about-text reveal reveal-delay-1">${d.about}</p>
        <aside class="about-card reveal reveal-delay-2" aria-label="Quick facts">
          <p class="about-card-cmd" aria-hidden="true"><span>$</span> cat whoami.yml</p>
          <dl class="about-facts">
            ${d.aboutFacts.map(f => {
              const value = f.href ? `<a href="${esc(f.href)}" target="_blank" rel="noopener">${esc(f.value)}</a>` : esc(f.value);
              return `<div${f.live ? ' class="about-fact--live"' : ''}><dt>${esc(f.label)}</dt><dd>${f.live ? '<span class="exp-dot" aria-hidden="true"></span>' : ''}${value}</dd></div>`;
            }).join('\n            ')}
          </dl>
        </aside>
      </div>`,

  skills: d => d.skills.map(g => `
        <div>
          <p class="skills-group-label">${esc(g.group)}</p>
          <ul class="skills-list">
            ${g.items.map(s => `<li${s.icon ? ` data-icon="${esc(s.icon)}" data-color="${esc(s.color)}"` : ''}>${esc(s.name)}</li>`).join('\n            ')}
          </ul>
        </div>`).join(''),

  // Card layout adapted from 3d-portfolio's experience section (MIT): role, company, period timeline, skill badges.
  experience: d => {
    return d.experience.map(e => {
      const [start, end] = e.period.split(' — ');
      const badges = e.skills.map(name => {
        if (!skillsByName.has(name)) throw new Error(`experience "${e.company}" lists unknown skill "${name}"; use a name from data.json skills`);
        return `<span class="exp-badge">${logoFor(name)}${esc(name)}</span>`;
      });
      return `
        <article class="exp-card">
          <header class="exp-card-head">
            <div>
              <h3 class="exp-role">${esc(e.role)}</h3>
              <p class="exp-company">${esc(e.company)}</p>
            </div>
            <ol class="exp-periods">
              <li class="exp-period${end === 'Present' ? ' exp-period--active' : ''}"><span class="exp-dot" aria-hidden="true"></span>${esc(start)} - ${esc(end)}</li>
            </ol>
          </header>
          <ul class="exp-bullets">
            ${e.bullets.map(b => `<li>${b}</li>`).join('\n            ')}
          </ul>
          ${badges.length ? `<div class="exp-badges">${badges.join('')}</div>` : ''}
        </article>`;
    }).join('');
  },

  projects: d => d.projects.map((p, i) => `
        <article class="project-item reveal ${delay(i)}">
          <div class="project-meta">
            <p>${esc(p.period)}</p>
            <p>${esc(p.category)}</p>
          </div>
          <div class="project-body">
            <h3 class="project-name">${esc(p.name)}${p.contributor ? ' <span class="project-contributor">[contributor]</span>' : ''}</h3>
            ${p.image ? `<img class="project-image" src="${esc(p.image)}" alt="${esc(p.imageAlt || p.name)}" loading="lazy" />` : ''}
            <p class="project-desc">${p.desc}</p>
            ${p.highlights?.length ? `<ul class="project-highlights" role="list">
              ${p.highlights.map(h => `<li>${h}</li>`).join('\n              ')}
            </ul>` : ''}
            ${p.outcome ? `<p class="project-outcome">[=] ${p.outcome}</p>` : ''}
            <div class="project-tags">
              ${p.tags.map(t => `<span class="project-tag">${logoFor(t)}${esc(t)}</span>`).join('')}
            </div>
            ${p.links?.length ? `<div class="project-links">
              ${p.links.map(l => `<a href="${esc(l.href)}" target="_blank" rel="noopener">→ ${esc(l.label)}</a>`).join('')}
            </div>` : ''}
          </div>
        </article>`).join(''),

  education: d => d.education.map((e, i) => {
    const [start, end] = e.period.split(' — ');
    return `
      <article class="exp-card reveal ${delay(i)}">
        <header class="exp-card-head">
          <div>
            <h3 class="exp-role">${esc(e.degree)}</h3>
            <p class="exp-company">${esc(e.school)} · ${esc(e.location)}</p>
          </div>
          <ol class="exp-periods">
            <li class="exp-period"><span class="exp-dot" aria-hidden="true"></span>${esc(start)} - ${esc(end)}</li>
          </ol>
        </header>
        <div class="edu-coursework">
          <h4 class="edu-coursework-label">coursework</h4>
          <ul class="exp-badges" role="list">${e.coursework.map(c => `<li class="exp-badge">${esc(c)}</li>`).join('')}</ul>
        </div>
      </article>`;
  }).join(''),

  certifications: d => d.certifications.map((c, i) => `
        <article class="exp-card cert-card reveal ${delay(i)}">
          <p class="cert-top"><span class="exp-badge">${esc(c.category)}</span><span>${esc(c.year)}</span></p>
          <h3 class="cert-name">${esc(c.name)}</h3>
          <p class="cert-issuer">${esc(c.issuer)}</p>
          <p class="cert-desc">${esc(c.desc)}</p>
          ${c.link ? `<a href="${esc(c.link)}" target="_blank" rel="noopener" class="cert-link">view certificate<span aria-hidden="true"> ↗</span></a>` : ''}
        </article>`).join(''),

  contact: ({ contact: c, person: p }) => `
      <div class="contact-grid">
        <div class="contact-intro">
          <h3 class="contact-headline reveal reveal-delay-1">${esc(c.headline).replace(/ (?=\S+$)/, '<br />')}</h3>
          <p class="contact-sub reveal reveal-delay-2">${esc(c.sub)}</p>
        </div>
        <div class="exp-card contact-email reveal reveal-delay-2">
          <p class="contact-card-label">email</p>
          <p class="contact-email-address">${esc(p.email)}</p>
          <div class="contact-email-actions">
            <a href="mailto:${esc(p.email)}" class="btn-primary">send email →</a>
            <button type="button" class="btn-secondary" id="contact-copy" data-email="${esc(p.email)}" hidden>copy</button>
            <span class="contact-copy-status" id="contact-copy-status" role="status"></span>
          </div>
        </div>
        <ul class="contact-links" role="list">
          ${SOCIAL_LINKS.map((key, i) => `<li class="reveal ${delay(i + 2)}">
            <a href="${esc(p[key])}" target="_blank" rel="noopener" class="exp-card contact-link">
              <span class="contact-card-label">${key}</span>
              <span class="contact-link-handle">${esc(p[key].replace(/^https:\/\/(www\.)?/, ''))}</span>
              <span class="contact-link-arrow" aria-hidden="true">↗</span>
            </a>
          </li>`).join('\n          ')}
        </ul>
      </div>`,

  footer: ({ person: p }) => `
          ${SOCIAL_LINKS.map(key => `<li><a href="${esc(p[key])}" target="_blank" rel="noopener">${key}</a></li>`).join('\n          ')}
          <li><a href="mailto:${esc(p.email)}">email</a></li>
          <li><a href="VuMinhPhuc-Resume.pdf" download>resume</a></li>`,
};

// The 3D keyboard keys skills by slug and needs an icon and a hex colour for each; reject bad data here, not in the browser.
const slugOf = name => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const seenSlugs = new Map();
for (const { name, icon, color } of allSkills) {
  if (!/^[a-z]+:[\w-]+$/.test(icon ?? '')) throw new Error(`skill "${name}" needs icon "<source>:<name>"`);
  if (!/^#[0-9a-f]{6}$/i.test(color ?? '')) throw new Error(`skill "${name}" needs a 6-digit hex color`);
  const slug = slugOf(name);
  if (seenSlugs.has(slug)) throw new Error(`skills "${seenSlugs.get(slug)}" and "${name}" share the slug "${slug}"; rename one`);
  seenSlugs.set(slug, name);
}

if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.person.email ?? '')) throw new Error('person.email must be an email address');
for (const key of SOCIAL_LINKS) if (!/^https:\/\//.test(data.person[key] ?? '')) throw new Error(`person.${key} must be an https URL`);
if (!Array.isArray(data.aboutFacts)) throw new Error('data.json needs an "aboutFacts" array');
for (const e of data.education) if (!Array.isArray(e.coursework)) throw new Error(`education "${e.school}" needs a coursework array`);
for (const p of data.projects) if (p.highlights && !Array.isArray(p.highlights)) throw new Error(`project "${p.name}" highlights must be an array`);
for (const f of data.aboutFacts) {
  if (!f.label || !f.value) throw new Error(`aboutFacts entry ${JSON.stringify(f)} needs a label and a value`);
  if (f.href && !/^https:\/\//.test(f.href)) throw new Error(`aboutFacts "${f.label}" href must be https`);
}

const before = readFileSync(indexPath, 'utf8');
let after = before;
for (const [name, render] of Object.entries(renderers)) {
  const re = new RegExp(`(<!-- build:${name} -->)[\\s\\S]*?(\\n\\s*<!-- /build:${name} -->)`);
  if (!re.test(after)) { console.error(`index.html is missing <!-- build:${name} --> markers`); process.exit(1); }
  after = after.replace(re, (_, open, close) => open + render(data) + close);
}

if (process.argv.includes('--check')) {
  if (after !== before) { console.error('index.html is stale. Run: npm run site:build'); process.exit(1); }
  console.log('index.html is up to date with data.json');
} else {
  writeFileSync(indexPath, after);
  console.log('index.html rendered from data.json');
}
