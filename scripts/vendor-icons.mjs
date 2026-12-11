#!/usr/bin/env node
// Builds two logo sets for data.json skills (skills[].items[].icon = "<source>:<name>"):
//   assets/keyboard/generated/<source>-<name>.svg  white glyphs for the 3D keycaps
//   assets/icons/<source>-<name>.svg               full-colour logos for the experience badges
// "ref:<name>" keycap logos are the 3d-portfolio originals committed in assets/keyboard/logos/ (MIT);
// their badges use the matching colour logo from REF_BADGE.
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const modules = resolve(root, 'node_modules');
const MAX_ORIGINAL_BYTES = 20_000; // devicon's linux original is a 190KB illustration; use its plain glyph instead

const REF_BADGE = {
  ts: 'devicon:typescript', nextjs: 'devicon:nextjs', nodejs: 'devicon:nodejs', postgres: 'devicon:postgresql',
  mongodb: 'devicon:mongodb', linux: 'devicon:linux', git: 'devicon:git', docker: 'devicon:docker',
  nginx: 'devicon:nginx', cloudflare: 'devicon:cloudflare', claude: 'si:claude',
};

const devicon = (n, variant) => resolve(modules, `devicon/icons/${n}/${n}-${variant}.svg`);
const siHex = Object.fromEntries(
  JSON.parse(readFileSync(resolve(modules, 'simple-icons/data/simple-icons.json'), 'utf8'))
    .map(i => [i.slug ?? i.title.toLowerCase().replace(/[^a-z0-9]/g, ''), i.hex]),
);

// Every logo gets a 128px intrinsic size: browsers rasterising an SVG for a WebGL texture decode a viewBox-only SVG to nothing.
const sized = svg => svg.replace(/<svg\b[^>]*>/, tag =>
  tag.replace(/\s(width|height)="[^"]*"/g, '').replace('<svg', '<svg width="128" height="128"'));

const whiten = svg => sized(svg
  .replace(/currentColor/g, '#ffffff')
  .replace(/(fill|stroke)="(?!none)[^"]*"/g, '$1="#ffffff"')
  .replace(/(fill|stroke):\s*(?!none)[^;"]+/g, '$1:#ffffff')
  .replace(/<svg\b(?![^>]*\sfill=)/, '<svg fill="#ffffff"'));

const read = file => {
  if (!existsSync(file)) { console.error(`no icon file ${file}`); process.exit(1); }
  return readFileSync(file, 'utf8');
};

// Plain devicon variants are one-colour glyphs with knocked-out letters, which keycaps print as silhouettes.
const glyphSource = (source, name) => ({
  devicon: () => read([devicon(name, 'plain'), devicon(name, 'original')].find(existsSync) ?? devicon(name, 'plain')),
  si: () => read(resolve(modules, `simple-icons/icons/${name}.svg`)),
  lucide: () => read(resolve(modules, `lucide-static/icons/${name}.svg`)),
}[source]);

const colourLogo = (source, name, color) => ({
  devicon: () => {
    const original = devicon(name, 'original');
    const useOriginal = existsSync(original) && statSync(original).size <= MAX_ORIGINAL_BYTES;
    return read(useOriginal ? original : devicon(name, 'plain'));
  },
  si: () => read(resolve(modules, `simple-icons/icons/${name}.svg`)).replace('<svg', `<svg fill="#${siHex[name] ?? '000000'}"`),
  lucide: () => read(resolve(modules, `lucide-static/icons/${name}.svg`)).replace(/currentColor/g, color),
}[source]);

const data = JSON.parse(readFileSync(resolve(root, 'data.json'), 'utf8'));
const skills = data.skills.flatMap(g => g.items).filter(i => i.icon);
const glyphDir = resolve(root, 'assets/keyboard/generated');
const badgeDir = resolve(root, 'assets/icons');
for (const dir of [glyphDir, badgeDir]) { rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true }); }

for (const { icon, color } of skills) {
  const [source, name] = icon.split(':');
  const fileName = `${source}-${name}.svg`;
  if (source === 'ref') {
    read(resolve(root, `assets/keyboard/logos/${name}.svg`));
    const badge = REF_BADGE[name];
    if (!badge) { console.error(`no badge logo mapped for "${icon}" in REF_BADGE`); process.exit(1); }
    const [badgeSource, badgeName] = badge.split(':');
    writeFileSync(resolve(badgeDir, fileName), sized(colourLogo(badgeSource, badgeName, color)()));
    continue;
  }
  const glyph = glyphSource(source, name);
  if (!glyph) { console.error(`unknown icon source in "${icon}" (use ref, devicon, si, lucide)`); process.exit(1); }
  writeFileSync(resolve(glyphDir, fileName), whiten(glyph()));
  writeFileSync(resolve(badgeDir, fileName), sized(colourLogo(source, name, color)()));
}
console.log(`logos: ${skills.length} keycaps (${skills.filter(s => s.icon.startsWith('ref:')).length} reference), ${skills.length} badges`);
