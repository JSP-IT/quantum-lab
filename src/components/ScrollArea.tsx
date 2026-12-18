import type { ReactNode } from 'react';

/** A table that may scroll sideways on a narrow screen. It is focusable, so it can be scrolled with the keyboard. */
export function ScrollArea({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="table-scroll" role="region" aria-label={label} tabIndex={0}>
      {children}
    </div>
  );
}
