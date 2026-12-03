/**
 * Updates CSS pointer coordinates (--mx, --my) on hoverable cards for mouse
 * spotlight effects, skipping touch/pen events to keep scrolling lightweight.
 */
export function onCardPointerMove(event: PointerEvent): void {
  if (event.pointerType !== "mouse") return;
  const el = event.currentTarget as HTMLElement | null;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  el.style.setProperty("--mx", `${event.clientX - rect.left}px`);
  el.style.setProperty("--my", `${event.clientY - rect.top}px`);
}
