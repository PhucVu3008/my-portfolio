// Adapted from 3d-portfolio's keyboard-scene.tsx (MIT, Naresh Khatri, see LICENSE-3d-portfolio).
// Kept: Chibi scene props, adaptive graphics, pointer and physical-key input, press glow, 3D labels, key sounds.
// Removed: the preloader, the socket-backed shared press counter and key wear, and URL hash syncing.
// Added: label ink follows this site's light/dark theme.
import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ChibiScene, type ChibiSceneApi, type ScenePointerEvent, type RuntimeEvent } from "@chibi3d/runtime";
import { createKeyboardScene, resolveKeyboardAsset, type KeyboardKey, type KeyboardSkill } from "./scene";
import { createKeyInput, isTypingTarget } from "./input";
import { createKeyboardMotion } from "./motion";
import { useKeyboardSounds } from "./use-keyboard-sounds";
import { useAdaptiveGraphics } from "./use-adaptive-graphics";
import { siteUrl } from "./site-url";

const SceneCanvas = memo(ChibiScene);
const SCENE_STYLE: CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%" };
const REVEAL_VISIBILITY = 0.35;
const resolveAsset = async (asset: Parameters<typeof resolveKeyboardAsset>[0]) => siteUrl(await resolveKeyboardAsset(asset));

interface KeyboardSceneProps {
  skills: KeyboardSkill[];
  host: HTMLElement;
  maxDpr: number;
  onFail: (error: Error) => void;
}

export default function KeyboardScene({ skills, host, maxDpr, onFail }: KeyboardSceneProps) {
  const api = useRef<ChibiSceneApi>(null);
  const failed = useRef(false);
  const motion = useRef<ReturnType<typeof createKeyboardMotion> | null>(null);
  const [loadVersion, setLoadVersion] = useState(0);
  const ready = loadVersion > 0;
  const playSound = useKeyboardSounds();
  const scene = useMemo(() => createKeyboardScene(skills), [skills]);
  const { settings: graphics, markActive } = useAdaptiveGraphics(ready);
  const { shadows, softShadows, ao, bloom, lighting } = graphics;
  const environment = useMemo(() => ({
    ...scene.document.environment,
    shadows, softShadows, ao, bloom,
    contactShadows: false,
    vignette: false,
    preset: lighting ? scene.document.environment.preset : null,
  }), [scene, shadows, softShadows, ao, bloom, lighting]);
  const dpr = useMemo<[number, number]>(() => [0.5, Math.min(graphics.dpr, maxDpr)], [maxDpr, graphics.dpr]);
  const visibleLabel = useRef<string | null>(null);
  const heldKeys = useRef<KeyboardKey[]>([]);
  const input = useMemo(() => createKeyInput(scene.keys, scene.columns), [scene]);

  useEffect(() => input.subscribe((key, pressed) => {
    markActive();
    api.current?.transitionNodeTo(key.nodeId, pressed ? key.pressedStateId : "base", { duration: 0.1, ease: "easeInOut" });
    api.current?.setMaterial(key.materialId, {
      emissive: scene.document.materials[key.materialId].color,
      emissiveIntensity: pressed ? 0.7 : 0,
    });
    heldKeys.current = heldKeys.current.filter((held) => held !== key);
    if (pressed) heldKeys.current.push(key);
    // latest still-held key wins; none held -> back to default prompt
    const shown = heldKeys.current.at(-1) ?? null;
    const labelId = shown?.labelId ?? scene.defaultLabelId;
    if (labelId !== (visibleLabel.current ?? scene.defaultLabelId)) {
      api.current?.setNodeVisible(visibleLabel.current ?? scene.defaultLabelId, false);
      api.current?.setNodeVisible(labelId, true);
    }
    visibleLabel.current = shown?.labelId ?? null;
    playSound(pressed);
  }), [input, scene, playSound, markActive]);

  const onPointerEvent = useCallback((event: ScenePointerEvent) => {
    const pointer = `pointer:${event.pointerId}`;
    switch (event.type) {
      case "hoverEnter":
        if (event.pointerType === "mouse") input.press("hover", event.nodeId);
        break;
      case "hoverExit": input.release("hover", event.nodeId); break;
      case "pointerDown": input.press(pointer, event.nodeId); break;
      case "pointerUp":
      case "pointerCancel": input.release(pointer); break;
    }
  }, [input]);
  const onLoad = useCallback(() => {
    if (failed.current) return;
    setLoadVersion((version) => version + 1);
  }, []);
  const onError = useCallback((error: Error) => {
    failed.current = true;
    console.warn("Keyboard scene unavailable, keeping the skills list.", error);
    onFail(error);
  }, [onFail]);
  const onEvent = useCallback((event: RuntimeEvent) => {
    if (event.type === "contextLost") onError(new Error("WebGL context lost"));
  }, [onError]);

  useEffect(() => {
    if (!ready || !api.current) return;
    const controller = createKeyboardMotion(api.current, scene, host, markActive);
    motion.current = controller;
    // The reveal plays when the keyboard is actually on screen, not when it finishes loading.
    const observer = new IntersectionObserver((entries) => {
      if (entries[entries.length - 1].isIntersecting) { controller.reveal(); observer.disconnect(); }
    }, { threshold: REVEAL_VISIBILITY });
    observer.observe(host);
    return () => { observer.disconnect(); controller.dispose(); motion.current = null; };
  }, [ready, loadVersion, scene, host, markActive]);

  // The original site is dark-only, so its white 3D labels vanish on this site's light theme; print them in the page ink.
  useEffect(() => {
    if (!ready) return;
    const labelMaterials = Object.values(scene.document.materials)
      .filter((material) => material.name === "Skill text" || material.name.startsWith("Description "))
      .map((material) => material.id);
    const applyInk = () => {
      const ink = getComputedStyle(document.documentElement).getPropertyValue("--color-ink").trim();
      labelMaterials.forEach((id) => api.current?.setMaterial(id, { color: ink }));
      markActive();
    };
    applyInk();
    const observer = new MutationObserver(applyInk);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, [ready, loadVersion, scene, markActive]);

  useEffect(() => {
    if (!ready) return;
    // Restore the selected label if the runtime remounts.
    const active = visibleLabel.current ?? scene.defaultLabelId;
    for (const id of [scene.defaultLabelId, ...scene.keys.map((key) => key.labelId)]) {
      api.current?.setNodeVisible(id, id === active);
    }
  }, [ready, loadVersion, scene]);

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event.target)) return;
      const key = input.shortcuts.get(event.code);
      if (key) input.press(`key:${event.code}`, key.nodeId);
    };
    const up = (event: KeyboardEvent) => input.release(`key:${event.code}`);
    const release = () => input.releaseAll();
    const visibility = () => { if (document.hidden) release(); };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", release);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", release);
      document.removeEventListener("visibilitychange", visibility);
      release();
    };
  }, [input]);

  return (
    <SceneCanvas
      document={scene.document}
      environment={environment}
      resolveAsset={resolveAsset}
      api={api}
      style={SCENE_STYLE}
      dpr={dpr}
      transparent
      orbit={false}
      orthographic
      pointerTargets={scene.pointerTargets}
      onPointerEvent={onPointerEvent}
      onLoad={onLoad}
      onError={onError}
      onEvent={onEvent}
    />
  );
}
