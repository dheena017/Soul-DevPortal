import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface ScrollRowProps {
  children: React.ReactNode;
  /** Classes for the scrolling box itself (background, border, padding). */
  className?: string;
  /** Space between the items. */
  gap?: string;
  /** Stretch the items across the full width when there is room. */
  fill?: boolean;
  role?: string;
  'aria-label'?: string;
}

function Arrow({ side, enabled, onClick }: { side: 'left' | 'right'; enabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!enabled}
      aria-label={`Scroll ${side}`}
      title={`Scroll ${side}`}
      className="neu-btn shrink-0 w-7 h-8 rounded-lg bg-[#16161c] border border-white/[0.1] text-zinc-200 hover:text-white hover:border-white/[0.22] disabled:opacity-35 disabled:cursor-default flex items-center justify-center transition-colors cursor-pointer"
    >
      <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={side === 'left' ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6'} />
      </svg>
    </button>
  );
}

/** Keeps its items on one line. When they do not fit, arrows on both sides scroll them. */
export default function ScrollRow({ children, className = '', gap = 'gap-1', fill = false, ...aria }: ScrollRowProps) {
  const outerRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const shownTab = useRef<Element | null>(null);
  const [overflows, setOverflows] = useState(false);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const measure = useCallback(() => {
    const outer = outerRef.current;
    const box = boxRef.current;
    if (!outer || !box) return;
    // Compare with the outer width, so showing the arrows cannot change the answer.
    setOverflows(box.scrollWidth + (box.offsetWidth - box.clientWidth) > outer.clientWidth + 1);
    setCanLeft(box.scrollLeft > 2);
    setCanRight(box.scrollLeft + box.clientWidth < box.scrollWidth - 2);
  }, []);

  useEffect(() => {
    const observer = new ResizeObserver(measure);
    for (const el of [outerRef.current, boxRef.current, innerRef.current]) if (el) observer.observe(el);
    return () => observer.disconnect();
  }, [measure]);

  // Keep the selected tab in view, moving only this row and never the page.
  useEffect(() => {
    const box = boxRef.current;
    const tab = box?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    if (!box || !tab || !overflows || tab === shownTab.current) return;
    const first = shownTab.current === null;
    shownTab.current = tab;
    const boxRect = box.getBoundingClientRect();
    const tabRect = tab.getBoundingClientRect();
    const room = 48;
    const behavior = first ? 'auto' : 'smooth';
    if (tabRect.left < boxRect.left + room) {
      box.scrollBy({ left: tabRect.left - boxRect.left - room, behavior });
    } else if (tabRect.right > boxRect.right - room) {
      box.scrollBy({ left: tabRect.right - boxRect.right + room, behavior });
    }
  });

  const scroll = (direction: 1 | -1) => {
    const box = boxRef.current;
    if (box) box.scrollBy({ left: direction * Math.max(120, box.clientWidth * 0.7), behavior: 'smooth' });
  };

  return (
    <div ref={outerRef} className={`flex items-center gap-1.5 min-w-0 max-w-full ${fill ? 'w-full' : ''}`}>
      {overflows && <Arrow side="left" enabled={canLeft} onClick={() => scroll(-1)} />}
      <div
        ref={boxRef}
        onScroll={measure}
        className={`min-w-0 overflow-x-auto scrollbar-none ${fill ? 'flex-1' : ''} ${className}`}
        {...aria}
      >
        <div ref={innerRef} role="presentation" className={`flex flex-nowrap items-center w-max whitespace-nowrap ${gap} ${fill ? 'min-w-full' : ''}`}>
          {children}
        </div>
      </div>
      {overflows && <Arrow side="right" enabled={canRight} onClick={() => scroll(1)} />}
    </div>
  );
}
