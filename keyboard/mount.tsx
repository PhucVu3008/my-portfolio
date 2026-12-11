// Entry for vendor/keyboard/mount.js: renders the 3d-portfolio keyboard scene into the skills section.
// Skills come from the static .skills-grid list (built from data.json), which stays in the DOM for screen readers.
import { createRoot } from "react-dom/client";
import KeyboardScene from "./keyboard-scene";
import type { KeyboardSkill } from "./scene";

const MAX_DPR = 2;
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

// "ref:<name>" is an original 3d-portfolio logo; anything else was whitened by scripts/vendor-icons.mjs.
const iconPath = (spec: string): string => {
  const [source, name] = spec.split(":");
  return source === "ref" ? `/assets/keyboard/logos/${name}.svg` : `/assets/keyboard/generated/${source}-${name}.svg`;
};
const slug = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function readSkills(grid: Element): KeyboardSkill[] {
  return [...grid.querySelectorAll<HTMLLIElement>("li[data-icon]")]
    .filter((li) => HEX_COLOR.test(li.dataset.color ?? ""))
    .map((li) => {
      const label = li.textContent?.trim() ?? "";
      const group = li.parentElement?.parentElement?.querySelector(".skills-group-label")?.textContent?.trim() ?? "";
      return { name: slug(label), label, shortDescription: group, color: li.dataset.color!, icon: iconPath(li.dataset.icon!) };
    });
}

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

export function mountSkillsKeyboard(section: HTMLElement): boolean {
  const grid = section.querySelector(".skills-grid");
  const skills = grid ? readSkills(grid) : [];
  if (!grid || !skills.length || !hasWebGL()) return false;

  const host = document.createElement("div");
  host.className = "skills-3d";
  host.setAttribute("aria-hidden", "true");
  grid.after(host);
  section.classList.add("skills--3d");

  const root = createRoot(host);
  const restoreList = () => {
    queueMicrotask(() => root.unmount());
    host.remove();
    section.classList.remove("skills--3d");
  };
  root.render(<KeyboardScene skills={skills} host={host} maxDpr={Math.min(devicePixelRatio, MAX_DPR)} onFail={restoreList} />);
  return true;
}
