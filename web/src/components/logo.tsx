/** Three board columns in status colours, next to the name. */
export function Logo() {
  return (
    <span className="flex items-center gap-2 text-xl font-extrabold tracking-tight">
      <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden>
        <path className="fill-doing" d="M0 0h6v22H0z" />
        <path className="fill-waiting" d="M8 0h6v15H8z" />
        <path className="fill-done" d="M16 0h6v8h-6z" />
      </svg>
      DevTasks
    </span>
  );
}
