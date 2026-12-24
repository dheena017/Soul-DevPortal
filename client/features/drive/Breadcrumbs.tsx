import React from 'react';
import type { Crumb } from './driveTypes';
import { Icon } from './driveUi';

export default function Breadcrumbs({ crumbs, onOpen, disabled }: { crumbs: Crumb[]; onOpen: (id: string) => void; disabled?: boolean }) {
  return (
    <nav aria-label="Folder path" className="min-w-0">
      <ol className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-xs">
        {crumbs.length > 1 && (
          <li>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onOpen(crumbs[crumbs.length - 2].id)}
              title="Up one folder"
              aria-label="Up one folder"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/[0.06] cursor-pointer disabled:opacity-50"
            >
              <Icon name="up" className="w-3.5 h-3.5" />
            </button>
          </li>
        )}
        {crumbs.map((crumb, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li key={crumb.id} className="flex items-center gap-1 min-w-0 max-w-full">
              {i > 0 && <span className="text-zinc-600" aria-hidden="true">/</span>}
              <button
                type="button"
                disabled={disabled}
                onClick={() => onOpen(crumb.id)}
                aria-current={last ? 'page' : undefined}
                title={crumb.name || 'My files'}
                className={`px-1.5 py-1 rounded-md truncate max-w-48 cursor-pointer hover:bg-white/[0.06] hover:text-white ${last ? 'font-bold text-white' : 'text-zinc-400'}`}
              >
                {crumb.name || 'My files'}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
