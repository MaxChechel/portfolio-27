/**
 * The floor: a hairline across the content column, fixed 36px above the
 * bottom of the viewport. The mascot reads its bounds from data-mascot-floor.
 */
export function Floor() {
  return (
    <div
      aria-hidden="true"
      data-mascot-floor=""
      className="pointer-events-none fixed inset-x-6 bottom-[calc(var(--floor)-1px)] mx-auto h-px max-w-(--content-width) bg-line"
    >
      <p className="absolute right-0 bottom-2.5 hidden font-mono text-mono whitespace-pre text-grey pointer-fine:block">
        {"← → move    space jump"}
      </p>
    </div>
  );
}
