import React from 'react';
import type { TrapTypeId } from '../../types/elements';

interface TrapIconProps {
  trapId: TrapTypeId;
  className?: string;
}

/**
 * Custom hand-crafted SVG emblems for every trap type so the management dock
 * matches the carved-stone & burnished-gold canvas aesthetic.
 */
export const TrapIcon: React.FC<TrapIconProps> = ({ trapId, className = 'h-7 w-7' }) => {
  switch (trapId) {
    case 'spike_pit':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <rect x="3" y="23" width="26" height="5" rx="1.5" fill="#334155" stroke="#94A3B8" strokeWidth="1.2" />
          <path d="M7 23L10 8L13 23H7Z" fill="#E2E8F0" />
          <path d="M13 23L16 5L19 23H13Z" fill="#F8FAFC" />
          <path d="M19 23L22 8L25 23H19Z" fill="#CBD5E1" />
        </svg>
      );
    case 'sawblade':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <line x1="16" y1="2" x2="16" y2="11" stroke="#94A3B8" strokeWidth="2" />
          <circle cx="16" cy="19" r="9" fill="#CBD5E1" stroke="#F87171" strokeWidth="1.8" strokeDasharray="3 2" />
          <circle cx="16" cy="19" r="4" fill="#B45309" stroke="#F5C768" strokeWidth="1.2" />
        </svg>
      );
    case 'frost_rune':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <path d="M16 4L24 16L16 28L8 16L16 4Z" fill="#0C4A6E" stroke="#7DD3FC" strokeWidth="1.8" />
          <path d="M16 9L20 16L16 23L12 16L16 9Z" fill="#BAE6FD" />
        </svg>
      );
    case 'flame_brazier':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <path d="M8 27L11 20H21L24 27H8Z" fill="#451A03" stroke="#D97706" strokeWidth="1.4" />
          <path d="M16 4C19.5 9 23 12 22 17C21.5 19.5 19 21 16 21C13 21 10.5 19.5 10 17C9 12 12.5 9 16 4Z" fill="#F97316" />
          <path d="M16 11C17.8 13.5 19 15.5 18.5 18C18.2 19.5 17.2 20 16 20C14.8 20 13.8 19.5 13.5 18C13 15.5 14.2 13.5 16 11Z" fill="#FEF08A" />
        </svg>
      );
    case 'lightning_coil':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <rect x="12" y="13" width="8" height="14" rx="1.5" fill="#4C1D95" stroke="#C084FC" strokeWidth="1.4" />
          <circle cx="16" cy="9" r="4.5" fill="#F3E8FF" stroke="#A855F7" strokeWidth="1.6" />
          <path d="M7 11L11 9M25 11L21 9M8 17L12 16M24 17L20 16" stroke="#E9D5FF" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'boulder_chute':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <rect x="5" y="4" width="22" height="5" rx="1" fill="#5C3A21" stroke="#A8A29E" strokeWidth="1.2" />
          <circle cx="16" cy="19" r="9" fill="#78716C" stroke="#D6D3D1" strokeWidth="1.5" />
          <path d="M16 14L20 19L16 24L12 19L16 14Z" stroke="#F5C768" strokeWidth="1.4" />
        </svg>
      );
  }
};
