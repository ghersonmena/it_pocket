import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { CalendarItem } from './calendarItems';
import { itemColor, itemsOnDay, todayStart } from './calendarItems';
import { DayTaskList } from './DayTaskList';

interface ProjectCalendarViewProps {
  items: CalendarItem[];
  undated: number; // hitos sin ninguna fecha (no salen)
  onOpenTask: (taskId: number) => void;
}

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const MAX_CHIPS = 3;

// Calendario del proyecto: cada hito en los días de su periodo previsto (o real si no tiene previsto)
export const ProjectCalendarView: React.FC<ProjectCalendarViewProps> = ({ items, undated, onOpenTask }) => {
  const [today] = useState(todayStart);
  const [month, setMonth] = useState(() => { const d = new Date(today); return { y: d.getFullYear(), m: d.getMonth() }; });
  const [selected, setSelected] = useState<number>(today);

  const { cells, title } = useMemo(() => {
    const start = new Date(month.y, month.m, 1);
    const daysInMonth = new Date(month.y, month.m + 1, 0).getDate();
    const offset = (start.getDay() + 6) % 7;
    const list: (number | null)[] = [
      ...Array.from({ length: offset }, () => null),
      ...Array.from({ length: daysInMonth }, (_, i) => new Date(month.y, month.m, i + 1).getTime())
    ];
    while (list.length % 7) list.push(null);
    const raw = start.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
    return { cells: list, title: raw.charAt(0).toUpperCase() + raw.slice(1) };
  }, [month]);

  const move = (delta: number) => setMonth(({ y, m }) => {
    const d = new Date(y, m + delta, 1);
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const goToday = () => { const d = new Date(today); setMonth({ y: d.getFullYear(), m: d.getMonth() }); setSelected(today); };

  const monthStart = new Date(month.y, month.m, 1).getTime();
  const monthEnd = new Date(month.y, month.m + 1, 0).getTime();
  const inMonth = items.filter(i => i.end >= monthStart && i.start <= monthEnd).length;

  const navBtn: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', padding: '6px', border: '1px solid var(--border-color)', borderRadius: '8px',
    background: 'var(--card-bg)', color: 'var(--text-muted)', cursor: 'pointer', fontFamily: 'inherit'
  };

  return (
    <div className="card" style={{ padding: '12px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '10px' }}>
        <button type="button" onClick={() => move(-1)} style={navBtn} aria-label="Mes anterior"><ChevronLeft size={16} /></button>
        <div style={{ flex: 1, textAlign: 'center', minWidth: 0 }}>
          <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-main)' }}>{title}</div>
          <div style={{ fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-muted)' }}>
            {inMonth} {inMonth === 1 ? 'tarea' : 'tareas'} este mes{undated ? ` · ${undated} sin fechas no aparecen` : ''}
          </div>
        </div>
        <button type="button" onClick={goToday} style={{ ...navBtn, padding: '6px 10px', fontSize: '0.74rem', fontWeight: 700 }}>Hoy</button>
        <button type="button" onClick={() => move(1)} style={navBtn} aria-label="Mes siguiente"><ChevronRight size={16} /></button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: '3px' }}>
        {WEEKDAYS.map(d => (
          <div key={d} style={{ textAlign: 'center', fontSize: '0.64rem', fontWeight: 800, color: 'var(--text-muted)', padding: '2px 0', textTransform: 'uppercase' }}>{d}</div>
        ))}
        {cells.map((t, idx) => {
          if (t === null) return <div key={`e${idx}`} />;
          const dayItems = itemsOnDay(items, t);
          const isToday = t === today;
          const isSelected = t === selected;
          const weekend = idx % 7 >= 5;
          return (
            <button
              key={t}
              type="button"
              onClick={() => setSelected(t)}
              aria-pressed={isSelected}
              aria-label={`${new Date(t).toLocaleDateString('es-MX', { day: 'numeric', month: 'long' })}: ${dayItems.length} ${dayItems.length === 1 ? 'tarea' : 'tareas'}`}
              className="project-cal-cell"
              style={{
                display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: '2px', minWidth: 0, padding: '3px', borderRadius: '8px',
                boxSizing: 'border-box', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left',
                border: isSelected ? '2px solid var(--primary)' : isToday ? '1.5px solid var(--brand-amber)' : '1px solid var(--border-color)',
                background: isSelected ? 'rgba(245, 165, 36, 0.10)' : weekend ? 'var(--bg-main)' : 'var(--card-bg)'
              }}
            >
              <span style={{ fontSize: '0.72rem', fontWeight: isToday ? 900 : 700, color: isToday ? 'var(--primary)' : 'var(--text-main)', textAlign: 'center' }}>
                {new Date(t).getDate()}
              </span>
              {/* En el teléfono: puntos; en pantallas anchas: nombres */}
              <span className="project-cal-dots" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '2px' }}>
                {dayItems.slice(0, 6).map(i => <span key={i.id} style={{ width: 6, height: 6, borderRadius: 3, background: itemColor(i) }} />)}
                {dayItems.length > 6 && <span style={{ fontSize: '0.5rem', fontWeight: 900, color: 'var(--text-muted)', lineHeight: '6px' }}>+</span>}
              </span>
              <span className="project-cal-chips" style={{ display: 'none', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
                {dayItems.slice(0, MAX_CHIPS).map(i => (
                  <span
                    key={i.id}
                    title={i.name}
                    style={{
                      display: 'block', minWidth: 0, padding: '1px 5px', borderRadius: '4px', fontSize: '0.62rem', fontWeight: 700, lineHeight: 1.35,
                      whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                      color: 'var(--text-main)', background: 'var(--bg-main)', borderLeft: `3px solid ${itemColor(i)}`
                    }}
                  >
                    {i.name}
                  </span>
                ))}
                {dayItems.length > MAX_CHIPS && (
                  <span style={{ fontSize: '0.6rem', fontWeight: 800, color: 'var(--text-muted)', paddingLeft: '4px' }}>+{dayItems.length - MAX_CHIPS} más</span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 12px', marginTop: '10px', fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-muted)' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}><span style={{ width: 8, height: 8, borderRadius: 4, background: 'var(--brand-amber)' }} />Pendiente / en curso</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}><span style={{ width: 8, height: 8, borderRadius: 4, background: '#059669' }} />Concluida</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}><span style={{ width: 8, height: 8, borderRadius: 4, background: '#dc2626' }} />Con bloqueo</span>
      </div>

      <DayTaskList day={selected} items={itemsOnDay(items, selected)} title="Tareas" onOpenTask={onOpenTask} />
    </div>
  );
};
