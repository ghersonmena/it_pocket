import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface TaskCalendarProps {
  planStart?: string | null;
  planEnd?: string | null;
  realStart?: string | null;
  realEnd?: string | null;
  // En curso: lo real se pinta hasta hoy
  inProgress?: boolean;
}

const PLAN = 'var(--brand-amber)';
const REAL = '#10b981';
const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

const toDay = (value?: string | null): number | null => {
  if (!value) return null;
  const d = new Date(value.replace(' ', 'T'));
  if (isNaN(d.getTime())) return null;
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

const sameDay = (a: number | null, b: number) => a !== null && a === b;
const within = (t: number, a: number | null, b: number | null) => a !== null && b !== null && t >= Math.min(a, b) && t <= Math.max(a, b);

// Calendario mensual de una tarea: marca el inicio y fin previstos (ámbar) y reales (verde), y
// sombrea los días entre uno y otro. Se abre en el mes de la primera fecha que tenga.
export const TaskCalendar: React.FC<TaskCalendarProps> = ({ planStart, planEnd, realStart, realEnd, inProgress }) => {
  const ps = toDay(planStart);
  const pe = toDay(planEnd) ?? ps;
  const rs = toDay(realStart);
  const [today] = useState<number>(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); });
  const re = toDay(realEnd) ?? (rs !== null && inProgress ? today : null);
  const first = [ps, rs, pe, re].find((t): t is number => t !== null) ?? today;

  const [month, setMonth] = useState<{ y: number; m: number }>(() => {
    const d = new Date(first);
    return { y: d.getFullYear(), m: d.getMonth() };
  });

  const start = new Date(month.y, month.m, 1);
  const daysInMonth = new Date(month.y, month.m + 1, 0).getDate();
  const offset = (start.getDay() + 6) % 7; // lunes primero
  const cells: (number | null)[] = [
    ...Array.from({ length: offset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(month.y, month.m, i + 1).getTime())
  ];
  while (cells.length % 7) cells.push(null);

  const move = (delta: number) => setMonth(({ y, m }) => {
    const d = new Date(y, m + delta, 1);
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const rawTitle = start.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
  const title = rawTitle.charAt(0).toUpperCase() + rawTitle.slice(1);
  const hasDates = ps !== null || rs !== null;

  const navBtn: React.CSSProperties = {
    display: 'inline-flex', padding: '6px', border: '1px solid var(--border-color)', borderRadius: '8px',
    background: 'var(--card-bg)', color: 'var(--text-muted)', cursor: 'pointer'
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
        <button type="button" onClick={() => move(-1)} style={navBtn} aria-label="Mes anterior"><ChevronLeft size={16} /></button>
        <span style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--text-main)' }}>{title}</span>
        <button type="button" onClick={() => move(1)} style={navBtn} aria-label="Mes siguiente"><ChevronRight size={16} /></button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: '3px' }}>
        {WEEKDAYS.map((d, i) => (
          <div key={`w${i}`} style={{ textAlign: 'center', fontSize: '0.66rem', fontWeight: 800, color: 'var(--text-muted)', padding: '2px 0' }}>{d}</div>
        ))}
        {cells.map((t, i) => {
          if (t === null) return <div key={`e${i}`} />;
          const inPlan = within(t, ps, pe);
          const inReal = within(t, rs, re);
          const marks = [
            sameDay(ps, t) && { label: 'IP', color: PLAN, filled: false, title: 'Inicio previsto' },
            sameDay(pe, t) && pe !== ps && { label: 'FP', color: PLAN, filled: false, title: 'Fin previsto' },
            sameDay(rs, t) && { label: 'IR', color: REAL, filled: true, title: 'Inicio real' },
            sameDay(toDay(realEnd), t) && { label: 'FR', color: REAL, filled: true, title: 'Fin real' }
          ].filter(Boolean) as { label: string; color: string; filled: boolean; title: string }[];
          const isToday = t === today;
          return (
            <div
              key={t}
              title={marks.map(m => m.title).join(' · ') || undefined}
              style={{
                position: 'relative', minHeight: '44px', padding: '3px 2px', borderRadius: '8px', boxSizing: 'border-box',
                border: isToday ? '1.5px solid var(--primary)' : '1px solid var(--border-color)',
                background: inPlan && inReal
                  ? 'linear-gradient(180deg, rgba(245,165,36,0.18) 50%, rgba(16,185,129,0.18) 50%)'
                  : inPlan ? 'rgba(245, 165, 36, 0.16)' : inReal ? 'rgba(16, 185, 129, 0.16)' : 'var(--card-bg)'
              }}
            >
              <div style={{ textAlign: 'center', fontSize: '0.74rem', fontWeight: isToday ? 900 : 700, color: isToday ? 'var(--primary)' : 'var(--text-main)' }}>
                {new Date(t).getDate()}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '2px', marginTop: '2px' }}>
                {marks.map(m => (
                  <span
                    key={m.label}
                    style={{
                      fontSize: '0.54rem', fontWeight: 900, lineHeight: 1, padding: '2px 3px', borderRadius: '4px',
                      border: `1.5px solid ${m.color}`, background: m.filled ? m.color : 'transparent',
                      color: m.filled ? '#fff' : 'var(--delay-text)'
                    }}
                  >
                    {m.label}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Leyenda */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 12px', marginTop: '10px', fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-muted)' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}><span style={{ width: 14, height: 10, borderRadius: 3, background: 'rgba(245, 165, 36, 0.3)' }} />Previsto (IP inicio · FP fin)</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}><span style={{ width: 14, height: 10, borderRadius: 3, background: 'rgba(16, 185, 129, 0.3)' }} />Real (IR inicio · FR fin)</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}><span style={{ width: 12, height: 12, borderRadius: 3, border: '1.5px solid var(--primary)' }} />Hoy</span>
      </div>
      {!hasDates && (
        <div style={{ marginTop: '8px', fontSize: '0.76rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
          Esta tarea aún no tiene fechas previstas ni se ha iniciado.
        </div>
      )}
    </div>
  );
};
