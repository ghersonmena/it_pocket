import React from 'react';
import { ChevronRight } from 'lucide-react';
import type { CalendarItem } from './calendarItems';
import { itemColor, longDay, shortRange } from './calendarItems';

interface DayTaskListProps {
  day: number;
  items: CalendarItem[];
  title: string; // p. ej. "Tareas" u "Otras tareas"
  onOpenTask?: (taskId: number) => void;
}

// Lista de los hitos que caen en un día del calendario
export const DayTaskList: React.FC<DayTaskListProps> = ({ day, items, title, onOpenTask }) => (
  <div style={{ marginTop: '10px', padding: '10px', borderRadius: '12px', border: '1px solid var(--border-color)', background: 'var(--bg-main)' }}>
    <div style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-main)', marginBottom: items.length ? '6px' : 0 }}>
      {title} el {longDay(day)} ({items.length})
    </div>
    {!items.length && <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontStyle: 'italic', marginTop: '4px' }}>No hay tareas ese día.</div>}
    <div style={{ display: 'grid', gap: '4px' }}>
      {items.map(i => {
        const content = (
          <>
            <span style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, background: itemColor(i), flexShrink: 0 }} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-main)', lineHeight: 1.25 }}>
                {i.key && <b style={{ color: 'var(--primary)' }}>{i.key} </b>}{i.name}
              </span>
              <span style={{ display: 'block', fontSize: '0.66rem', fontWeight: 600, color: 'var(--text-muted)', marginTop: '1px' }}>
                {i.onlyReal ? 'Real' : 'Previsto'}: {shortRange(i)}{i.done ? ' · ✅ Concluida' : ''}{i.blocked ? ' · ⛔ Con bloqueo' : ''}
              </span>
            </span>
            {onOpenTask && <ChevronRight size={15} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />}
          </>
        );
        const style: React.CSSProperties = {
          display: 'flex', alignItems: 'center', gap: '8px', width: '100%', padding: '6px 8px', borderRadius: '8px',
          border: '1px solid var(--border-color)', background: 'var(--card-bg)', textAlign: 'left', fontFamily: 'inherit', boxSizing: 'border-box'
        };
        return onOpenTask
          ? <button key={i.id} type="button" onClick={() => onOpenTask(i.id)} style={{ ...style, cursor: 'pointer' }}>{content}</button>
          : <div key={i.id} style={style}>{content}</div>;
      })}
    </div>
  </div>
);
