// Adapted from 3d-portfolio's motion.ts (MIT, Naresh Khatri, see LICENSE-3d-portfolio).
// The original floats a fixed full-page keyboard through hero/skills/projects/contact poses.
// Here the keyboard lives inside the skills section, so only the "skills" pose and the reveal remain.
// Pose maths, rotations, and reveal timings are unchanged from the original.
import gsap from "gsap";
import { Euler, Quaternion } from "three";
import type { ChibiSceneApi, Vec3 } from "@chibi3d/runtime";
import type { KeyboardScene } from "./scene";

const MOBILE_WIDTH = 768;

function skillsRotation(mobile: boolean): Vec3 {
  const skills = new Quaternion().setFromEuler(new Euler(0.119863065, 0.007200782, 0.119863065));
  const reference = new Quaternion().setFromEuler(new Euler(0, mobile ? -Math.PI / 6 : -Math.PI / 12, 0));
  const legacy = new Quaternion().setFromEuler(new Euler(0, mobile ? Math.PI / 6 : Math.PI / 12, 0));
  const euler = new Euler().setFromQuaternion(skills.multiply(reference).multiply(legacy));
  return [euler.x, euler.y, euler.z];
}

export function createKeyboardMotion(api: ChibiSceneApi, scene: KeyboardScene, host: HTMLElement, onActivity?: () => void) {
  const setTransform: ChibiSceneApi["setNodeTransform"] = (id, patch) => {
    onActivity?.();
    return api.setNodeTransform(id, patch);
  };
  let disposed = false;
  let revealed = false;
  const revealScale = { value: 0.001 };
  const keyRevealOffsets = scene.keys.map(() => ({ y: 0 }));
  const tweens: gsap.core.Tween[] = [];
  const applyKey = (index: number) => {
    setTransform(scene.keys[index].motionId, { position: [0, keyRevealOffsets[index].y, 0] });
  };
  // The original sizes against the viewport; the host is viewport-sized, so the result matches.
  const applyPose = () => {
    const mobile = host.clientWidth < MOBILE_WIDTH;
    const fit = Math.min(1, (host.clientWidth / host.clientHeight) * 1.05);
    const size = fit * (mobile ? 0.88 : 1.05);
    setTransform(scene.boardId, {
      position: [...scene.document.camera.target] as Vec3,
      scale: [size, size, size],
      rotation: skillsRotation(mobile),
    });
  };
  const onVisibility = () => {
    const hidden = document.hidden;
    api.setPaused(hidden);
    tweens.forEach((t) => t.paused(hidden));
  };
  window.addEventListener("resize", applyPose);
  document.addEventListener("visibilitychange", onVisibility);
  api.setNodeVisible(scene.boardId, false);
  return {
    reveal() {
      if (revealed || disposed) return;
      revealed = true;
      api.setNodeVisible(scene.boardId, true);
      api.setNodeVisible(scene.labelsId, true);
      applyPose();
      revealScale.value = 0.001;
      setTransform(scene.revealId, { scale: [0.001, 0.001, 0.001] });
      tweens.push(gsap.to(revealScale, { value: 1, duration: 1.5, ease: "elastic.out(1,0.6)",
        onUpdate: () => { setTransform(scene.revealId, { scale: [revealScale.value, revealScale.value, revealScale.value] }); },
      }));
      scene.keys.forEach((key, index) => {
        const offset = keyRevealOffsets[index];
        // Original reveal: 900ms wait, 70ms per key, then a 100ms hold before dropping.
        offset.y = (200 - 50) / 296.741333;
        api.setNodeVisible(key.motionId, false);
        applyKey(index);
        tweens.push(gsap.delayedCall(0.9 + index * 0.07, () => {
          api.setNodeVisible(key.motionId, true);
        }));
        tweens.push(gsap.to(offset, { y: 0, delay: 1 + index * 0.07,
          duration: 0.5, ease: "bounce.out", onUpdate: () => { applyKey(index); } }));
      });
      onVisibility();
    },
    dispose() {
      disposed = true;
      tweens.splice(0).forEach((t) => t.kill());
      window.removeEventListener("resize", applyPose);
      document.removeEventListener("visibilitychange", onVisibility);
      [scene.boardId, scene.revealId, ...scene.keys.map((key) => key.motionId), scene.labelsId].forEach((id) => api.clearNodeOverrides(id));
    },
  };
}
