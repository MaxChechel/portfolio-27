import type { MascotEngine } from "./engine";

/** Elements that own Space and Enter when focused. */
const CONTROL = 'a[href], button, summary, select, textarea, input, [role="button"], [role="link"], [contenteditable=""], [contenteditable="true"]';
/** Clicks on these never walk the mascot. */
const NOT_FLOOR = `${CONTROL}, label, [data-mascot-target], [data-mascot-ignore]`;

function isTextField(element: Element | null) {
  if (!(element instanceof HTMLElement)) return false;
  return element.isContentEditable || element.matches("input, textarea, select");
}

/**
 * Keyboard and pointer input for the mascot. Keys are ignored while focus is
 * in a text field or a modifier is held. Tab is never captured.
 */
export function bindInput(engine: MascotEngine) {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const active = document.activeElement;
    if (isTextField(active)) return;
    const onControl = active instanceof Element && active !== document.body && active.matches(CONTROL);

    switch (event.key) {
      case "ArrowLeft":
      case "ArrowRight":
        event.preventDefault();
        engine.press(event.key === "ArrowLeft" ? -1 : 1, event.repeat);
        break;
      case " ":
        if (onControl) return;
        event.preventDefault();
        if (!event.repeat) engine.jump();
        break;
      case "Enter":
        // Step 1 has no targets yet: Enter previews a run.
        if (onControl || event.repeat) return;
        engine.run();
        break;
      case "f":
      case "F":
        // Step 1 only: switch the form for review.
        if (!event.repeat) engine.toggleForm();
        break;
    }
  };

  const onKeyUp = (event: KeyboardEvent) => {
    if (event.key === "ArrowLeft") engine.release(-1);
    if (event.key === "ArrowRight") engine.release(1);
  };

  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType === "touch") return;
    engine.pointerAt(event.clientX, event.clientY);
  };

  const onPointerLeave = () => engine.pointerLeft();

  const onClick = (event: MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.target instanceof Element && event.target.closest(NOT_FLOOR)) return;
    if (window.getSelection()?.toString()) return;
    engine.walkTo(event.clientX);
  };

  const onBlur = () => engine.releaseAll();
  const onVisibility = () => {
    if (document.hidden) engine.releaseAll();
  };
  const onResize = () => engine.measure();

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  document.documentElement.addEventListener("pointerleave", onPointerLeave);
  document.addEventListener("click", onClick);
  window.addEventListener("blur", onBlur);
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("resize", onResize);

  return () => {
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("pointermove", onPointerMove);
    document.documentElement.removeEventListener("pointerleave", onPointerLeave);
    document.removeEventListener("click", onClick);
    window.removeEventListener("blur", onBlur);
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("resize", onResize);
  };
}
