"use client";

import { useEffect } from "react";

export function ViewportFit() {
  useEffect(() => {
    const root = document.documentElement;
    let lastHeight = window.visualViewport?.height ?? window.innerHeight;

    function sync(reveal: boolean) {
      const viewport = window.visualViewport;
      const top = viewport?.offsetTop ?? 0;
      const height = viewport?.height ?? window.innerHeight;
      const bottom = Math.max(0, window.innerHeight - top - height);
      root.style.setProperty("--vv-top", `${top}px`);
      root.style.setProperty("--vv-height", `${height}px`);
      root.style.setProperty("--vv-bottom", `${bottom}px`);
      root.style.setProperty("--kb", `${bottom}px`);
      applyKeyboard(bottom);
      if (reveal && Math.abs(height - lastHeight) > 40) revealField();
      lastHeight = height;
    }

    function fieldFocused() {
      const active = document.activeElement;
      return active instanceof HTMLElement && active.matches("input, textarea");
    }

    function applyKeyboard(bottom: number) {
      if (fieldFocused() || bottom > 24) root.dataset.keyboard = "open";
      else delete root.dataset.keyboard;
    }

    function onPointer(event: PointerEvent) {
      if (event.pointerType === "touch") root.dataset.modality = "touch";
    }

    function onKey(event: KeyboardEvent) {
      if (event.key === "Tab") root.dataset.modality = "keyboard";
    }

    function revealField() {
      const active = document.activeElement;
      if (!(active instanceof HTMLElement) || !active.matches("input, textarea")) return;
      const row = active.closest("[data-row]");
      (row instanceof HTMLElement ? row : active).scrollIntoView({ block: "nearest" });
    }

    function onFocusIn(event: FocusEvent) {
      const target = event.target;
      if (!(target instanceof HTMLElement) || !target.matches("input, textarea")) return;
      root.dataset.keyboard = "open";
      window.requestAnimationFrame(() => revealField());
    }

    function onFocusOut() {
      window.setTimeout(() => {
        const raw = root.style.getPropertyValue("--kb");
        applyKeyboard(Number.parseFloat(raw) || 0);
      }, 0);
    }

    function onResize() { sync(true); }
    function onScroll() { sync(false); }

    sync(false);
    window.visualViewport?.addEventListener("resize", onResize);
    window.visualViewport?.addEventListener("scroll", onScroll);
    window.addEventListener("resize", onResize);
    window.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("keydown", onKey, true);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      window.visualViewport?.removeEventListener("resize", onResize);
      window.visualViewport?.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("keydown", onKey, true);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      delete root.dataset.keyboard;
      root.style.removeProperty("--vv-top");
      root.style.removeProperty("--vv-height");
      root.style.removeProperty("--vv-bottom");
      root.style.removeProperty("--kb");
    };
  }, []);
  return null;
}
