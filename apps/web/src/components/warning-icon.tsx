// The warning triangle. By default it is an image named "Warning", shown
// beside the word "Alert" on the clinician pages. Where the text beside it
// already says everything (the emergency banner, U1.4; "Alert" in the record's
// check-ins, U4.2) it is decorative:
// hidden from screen readers, and with no <title>, so it adds no text to the
// page.
export function WarningIcon({ decorative = false }: { decorative?: boolean }) {
  return (
    <svg
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : "Warning"}
      aria-hidden={decorative ? true : undefined}
      viewBox="0 0 20 20"
      className="h-5 w-5 shrink-0 fill-current"
    >
      <path d="M10 1.5 19 18H1L10 1.5Zm-1 6v5h2v-5H9Zm0 6.5v2h2v-2H9Z" />
    </svg>
  );
}
