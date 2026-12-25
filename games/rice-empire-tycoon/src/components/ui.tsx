import type { ReactNode } from 'react';
import { Icon } from './Art';
import { game } from '../store';

export function Bar({ value, color = '#5bd13f', text }: { value: number; color?: string; text?: string }) {
  return <div className="bar"><i style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: color }} />{text && <b>{text}</b>}</div>;
}
export function Buy({ can, onClick, icon = 'cash', children, tone = 'green' }: { can: boolean; onClick: () => void; icon?: string; children: ReactNode; tone?: string }) {
  return <button className={`btn ${tone}${can ? '' : ' off'}`} onClick={onClick} aria-disabled={!can}>{icon && <Icon name={icon} size={1.5} />}<span>{children}</span></button>;
}
export function Frame({ title, look = 'wood', onClose, top, children, wide = false }: { title: string; look?: string; onClose: () => void; top?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <div className="shade" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className={`frame ${look}${wide ? ' wide' : ''}`} role="dialog" aria-label={title}>
        <h2><Icon name="grain" size={2.4} /><span>{title}</span><Icon name="grain" size={2.4} /></h2>
        <button className="close" aria-label="Close" onClick={() => { game.emit({ type: 'tap' }); onClose(); }}>×</button>
        {top && <div className="frame-top">{top}</div>}
        <div className="frame-body">{children}</div>
      </section>
    </div>
  );
}
export const Purse = ({ icon, children }: { icon: string; children: ReactNode }) => <span className="purse"><Icon name={icon} size={1.9} />{children}</span>;
