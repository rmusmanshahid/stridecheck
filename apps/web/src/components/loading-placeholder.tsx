import type { ReactNode } from "react";

// Placeholder outlines (skeletons) shown while something loads (U1.4). The
// outlines are decorative and hidden from screen readers; what they hear is
// the label, in a role="status" region as before. The pulse runs only when
// the user has not asked for reduced motion. Each shape roughly matches what
// replaces it, and none nests a card inside a card.

type Shape =
  | "page" // a heading and one card: a whole page, before the user is known
  | "card" // one card with a few rows: the check-in form
  | "table" // one card with a caption and rows
  | "charts" // three chart areas, inside a card that is already there
  | "lines"; // two short lines, inside a card that is already there

function Bar({ className }: { className: string }) {
  return <div className={`rounded bg-line/60 ${className}`} />;
}

const repeat = (count: number, render: (index: number) => ReactNode) =>
  Array.from({ length: count }, (_, index) => render(index));

const SHAPES: Record<Shape, ReactNode> = {
  page: (
    <div className="flex flex-col gap-6">
      <Bar className="h-8 w-56 max-w-full" />
      <div className="card flex flex-col gap-3">
        <Bar className="h-6 w-40 max-w-full" />
        <Bar className="h-4 w-full" />
        <Bar className="h-4 w-5/6" />
        <Bar className="h-4 w-2/3" />
      </div>
    </div>
  ),
  card: (
    <div className="card flex flex-col gap-4">
      <Bar className="h-6 w-48 max-w-full" />
      <Bar className="h-4 w-2/3" />
      {repeat(3, (index) => (
        <Bar key={index} className="h-11 w-full" />
      ))}
    </div>
  ),
  table: (
    <div className="card flex flex-col gap-3">
      <Bar className="h-5 w-2/3" />
      {repeat(5, (index) => (
        <Bar key={index} className="h-8 w-full" />
      ))}
    </div>
  ),
  charts: (
    <div className="grid gap-6 lg:grid-cols-3">
      {repeat(3, (index) => (
        <Bar key={index} className="h-48 w-full" />
      ))}
    </div>
  ),
  lines: (
    <div className="flex flex-col gap-2">
      <Bar className="h-5 w-1/2" />
      <Bar className="h-5 w-1/3" />
    </div>
  ),
};

export function LoadingPlaceholder({ label, shape }: { label: string; shape: Shape }) {
  return (
    <div role="status">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="motion-safe:animate-pulse">
        {SHAPES[shape]}
      </div>
    </div>
  );
}
