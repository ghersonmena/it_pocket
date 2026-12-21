import React, { useState } from 'react';
import type { CalendarItem } from './calendarItems';
import { itemsOnDay } from './calendarItems';
import { DayTaskList } from './DayTaskList';
import { CalendarRange, ChevronLeft, ChevronRight, RefreshCw, Save, X } from 'lucide-react';

interface TaskCalendarProps {
  planStart?: string | null;
  planEnd?: string | null;
  realStart?: string | null;
  realEnd?: string | null;
  // En curso: lo real se pinta hasta hoy
  inProgress?: boolean;
  // Si se da, se pueden fijar las fechas previstas tocando los días (valores "YYYY-MM-DDTHH:MM")
  onSavePlan?: (start: string, end: string) => Promise<void>;
  // Los demás hitos del proyecto: se marca cuántos caen en cada día y al tocarlo se listan
  others?: CalendarItem[];
  onOpenTask?: (taskId: number) => void;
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
const pad = (n: number) => String(n).padStart(2, '0');
// "YYYY-MM-DD HH:MM:SS" de GLPI → "YYYY-MM-DDTHH:MM" (como un input datetime-local)
const toInput = (value?: string | null): string => (value ? value.replace(' ', 'T').slice(0, 16) : '');
const dayKey = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const timeOf = (value: string, fallback: string) => (value.length >= 16 ? value.slice(11, 16) : fallback);
const shortDay = (value: string) => {
  if (!value) return '—';
  const d = new Date(value);
  return isNaN(d.getTime()) ? '—' : d.toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
};
const within = (t: number, a: number | null, b: number | null) => a !== null && b !== null && t >= Math.min(a, b) && t <= Math.max(a, b);

// Calendario mensual de una tarea: marca el inicio y fin previstos (ámbar) y reales (verde), y
// sombrea los días entre uno y otro. Se abre en el mes de la primera fecha que tenga.
export const TaskCalendar: React.FC<TaskCalendarProps> = ({ planStart, planEnd, realStart, realEnd, inProgress, onSavePlan, others, onOpenTask }) => {
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  // Fijar fechas previstas tocando los días: primero el inicio, luego el fin
  const [picking, setPicking] = useState<boolean>(false);
  const [target, setTarget] = useState<'start' | 'end'>('start');
  const [draftStart, setDraftStart] = useState<string>('');
  const [draftEnd, setDraftEnd] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  const ps = toDay(picking ? draftStart : planStart);
  const pe = toDay(picking ? draftEnd : planEnd) ?? ps;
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

  const beginPicking = () => {
    const s = toInput(planStart);
    const e = toInput(planEnd && planEnd !== planStart ? planEnd : '');
    setDraftStart(s);
    setDraftEnd(e || s);
    setTarget(s ? 'end' : 'start');
    setError('');
    setPicking(true);
  };

  const pickDay = (t: number) => {
    setError('');
    if (target === 'start') {
      const next = `${dayKey(t)}T${timeOf(draftStart, '09:00')}`;
      setDraftStart(next);
      // Si el fin quedaba antes del nuevo inicio, se mueve al mismo día
      if (!draftEnd || draftEnd < next) setDraftEnd(`${dayKey(t)}T${timeOf(draftEnd, '18:00')}`);
      setTarget('end');
    } else {
      const next = `${dayKey(t)}T${timeOf(draftEnd, '18:00')}`;
      if (draftStart && next < draftStart) { setError('El fin previsto no puede ser antes del inicio. Toca primero "Inicio".'); return; }
      setDraftEnd(next);
    }
  };

  const savePlan = async () => {
    if (!onSavePlan) return;
    if (!draftStart) { setError('Elige el día de inicio previsto.'); return; }
    if (draftEnd && draftEnd < draftStart) { setError('El fin previsto no puede ser antes del inicio.'); return; }
    setSaving(true);
    setError('');
    try {
      await onSavePlan(draftStart, draftEnd);
      setPicking(false);
    } catch (err: any) {
      setError(err.message || 'No se pudieron guardar las fechas.');
    } finally {
      setSaving(false);
    }
  };

  const clickable = picking || !!others;
  const tapDay = (t: number) => {
    if (others) setSelectedDay(t);
    if (picking) pickDay(t);
  };

  const navBtn: React.CSSProperties = {
    display: 'inline-flex', padding: '6px', border: '1px solid var(--border-color)', borderRadius: '8px',
    background: 'var(--card-bg)', color: 'var(--text-muted)', cursor: 'pointer'
  };

  const chip = (key: 'start' | 'end', label: string, value: string) => (
    <button
      type="button"
      onClick={() => setTarget(key)}
      aria-pressed={target === key}
      style={{
        flex: 1, minWidth: 0, padding: '7px 8px', borderRadius: '10px', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit',
        border: `1.5px solid ${target === key ? PLAN : 'var(--border-color)'}`,
        background: target === key ? 'rgba(245, 165, 36, 0.12)' : 'var(--card-bg)'
      }}
    >
      <span style={{ display: 'block', fontSize: '0.66rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</span>
      <span style={{ display: 'block', fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{shortDay(value)}</span>
    </button>
  );
  const timeInput = (value: string, set: (v: string) => void, label: string) => (
    <input
      type="time"
      aria-label={label}
      value={value ? value.slice(11, 16) : ''}
      disabled={!value || saving}
      onChange={e => set(`${value.slice(0, 10)}T${e.target.value || '00:00'}`)}
      className="form-input"
      style={{ padding: '6px 8px', fontSize: '0.8rem', minWidth: 0 }}
    />
  );

  return (
    <div>
      {onSavePlan && !picking && (
        <button
          type="button"
          onClick={beginPicking}
          style={{
            width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px', marginBottom: '10px',
            padding: '8px 12px', borderRadius: '10px', border: `1px dashed ${PLAN}`, background: 'rgba(245, 165, 36, 0.08)',
            color: 'var(--delay-text)', fontWeight: 800, fontSize: '0.8rem', cursor: 'pointer', fontFamily: 'inherit'
          }}
        >
          <CalendarRange size={15} /> Fijar fechas previstas en el calendario
        </button>
      )}
      {picking && (
        <div style={{ marginBottom: '10px', padding: '10px', borderRadius: '12px', border: `1.5px solid ${PLAN}`, background: 'var(--bg-main)', display: 'grid', gap: '8px' }}>
          <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-main)' }}>
            Toca el día de <b>{target === 'start' ? 'inicio' : 'fin'}</b> previsto en el calendario.
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            {chip('start', 'Inicio previsto', draftStart)}
            {chip('end', 'Fin previsto', draftEnd)}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
            {timeInput(draftStart, setDraftStart, 'Hora de inicio previsto')}
            {timeInput(draftEnd, setDraftEnd, 'Hora de fin previsto')}
          </div>
          {error && <div style={{ fontSize: '0.74rem', fontWeight: 600, color: '#dc2626' }}>{error}</div>}
          <div style={{ display: 'flex', gap: '6px' }}>
            <button type="button" onClick={() => setPicking(false)} disabled={saving} style={{ ...navBtn, flex: 1, justifyContent: 'center', gap: '5px', fontWeight: 700, fontSize: '0.8rem', padding: '8px' }}>
              <X size={15} /> Cancelar
            </button>
            <button type="button" className="btn-primary" onClick={savePlan} disabled={saving || !draftStart} style={{ flex: 1, width: 'auto', padding: '8px', fontSize: '0.8rem' }}>
              {saving ? <RefreshCw size={15} className="spin" /> : <Save size={15} />} Guardar fechas
            </button>
          </div>
        </div>
      )}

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
          const busy = others ? itemsOnDay(others, t).length : 0;
          return (
            <div
              key={t}
              title={marks.map(m => m.title).join(' · ') || undefined}
              role={clickable ? 'button' : undefined}
              tabIndex={clickable ? 0 : undefined}
              aria-label={picking
                ? `Elegir ${new Date(t).toLocaleDateString('es-MX', { day: 'numeric', month: 'long' })} como ${target === 'start' ? 'inicio' : 'fin'} previsto`
                : clickable ? `Ver tareas del ${new Date(t).toLocaleDateString('es-MX', { day: 'numeric', month: 'long' })}` : undefined}
              onClick={clickable && !saving ? () => tapDay(t) : undefined}
              onKeyDown={clickable ? e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tapDay(t); } } : undefined}
              style={{
                cursor: clickable ? 'pointer' : undefined,
                outline: selectedDay === t ? '2px solid var(--text-main)' : undefined, outlineOffset: '-1px',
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
              {busy > 0 && (
                <span
                  title={`${busy} ${busy === 1 ? 'otra tarea' : 'otras tareas'} este día`}
                  style={{ position: 'absolute', top: 2, right: 2, minWidth: 13, height: 13, padding: '0 3px', boxSizing: 'border-box', borderRadius: 7, background: '#6366f1', color: '#fff', fontSize: '0.52rem', fontWeight: 900, lineHeight: '13px', textAlign: 'center' }}
                >
                  {busy}
                </span>
              )}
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
        {others && <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}><span style={{ width: 13, height: 13, borderRadius: 7, background: '#6366f1' }} />Otras tareas ese día (tócalo para verlas)</span>}
      </div>
      {others && selectedDay !== null && (
        <DayTaskList day={selectedDay} items={itemsOnDay(others, selectedDay)} title="Otras tareas" onOpenTask={onOpenTask} />
      )}
      {!hasDates && (
        <div style={{ marginTop: '8px', fontSize: '0.76rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
          Esta tarea aún no tiene fechas previstas ni se ha iniciado.
        </div>
      )}
    </div>
  );
};
