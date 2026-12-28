/** Three bars in status colours that rise like the stairs, next to the name. The icon of the browser tab is the same, in app/icon.svg. */
export function Logo() {
  return (
    <span className="flex items-center gap-2 text-xl font-extrabold tracking-tight">
      <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden>
        <path className="fill-doing" d="M0 14h6v8H0z" />
        <path className="fill-waiting" d="M8 7h6v15H8z" />
        <path className="fill-done" d="M16 0h6v22h-6z" />
      </svg>
      DevTasks
    </span>
  );
}
