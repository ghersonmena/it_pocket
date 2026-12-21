import type { ProjectTaskNode, TaskSystemFields } from '../types/glpi';

// Hito del proyecto visto en un calendario: del inicio al fin previstos (o lo real si no tiene previsto)
export interface CalendarItem {
  id: number;
  name: string;
  key?: string; // Clave de tarea
  start: number; // medianoche del primer día
  end: number; // medianoche del último día
  done: boolean;
  blocked: boolean;
  onlyReal: boolean; // sin fechas previstas: se ubica por sus fechas reales
}

export const toDay = (value?: string | null): number | null => {
  if (!value) return null;
  const d = new Date(value.replace(' ', 'T'));
  if (isNaN(d.getTime())) return null;
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

export const todayStart = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };

/** Hitos (tareas sin subtareas) con fechas, para los calendarios. */
export const buildCalendarItems = (nodes: ProjectTaskNode[], system: Record<number, TaskSystemFields> = {}): CalendarItem[] => {
  const items: CalendarItem[] = [];
  const today = todayStart();
  const walk = (list: ProjectTaskNode[]) => list.forEach(n => {
    if (n.children.length) { walk(n.children); return; }
    const done = n.percent_done >= 100;
    const ps = toDay(n.plan_start_date);
    const pe = toDay(n.plan_end_date) ?? ps;
    let start = ps, end = pe, onlyReal = false;
    if (start === null) {
      const rs = toDay(n.real_start_date);
      if (rs === null) return;
      start = rs;
      end = toDay(n.real_end_date) ?? (done ? rs : Math.max(rs, today));
      onlyReal = true;
    }
    items.push({
      id: n.id, name: n.name, key: system[n.id]?.key || undefined,
      start: Math.min(start, end!), end: Math.max(start, end!), done, blocked: !!system[n.id]?.blocked, onlyReal
    });
  });
  walk(nodes);
  return items.sort((a, b) => a.start - b.start || a.end - b.end);
};

/** Cuántos hitos no tienen ninguna fecha (no salen en el calendario). */
export const countUndated = (nodes: ProjectTaskNode[]): number => {
  let n = 0;
  const walk = (list: ProjectTaskNode[]) => list.forEach(t => {
    if (t.children.length) walk(t.children);
    else if (!t.plan_start_date && !t.real_start_date) n++;
  });
  walk(nodes);
  return n;
};

export const itemsOnDay = (items: CalendarItem[], t: number) => items.filter(i => t >= i.start && t <= i.end);

export const itemColor = (i: CalendarItem) => (i.blocked ? '#dc2626' : i.done ? '#059669' : 'var(--brand-amber)');

export const longDay = (t: number) => {
  const s = new Date(t).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export const shortRange = (i: CalendarItem) => {
  const f = (t: number) => new Date(t).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }).replace('.', '');
  return i.start === i.end ? f(i.start) : `${f(i.start)} → ${f(i.end)}`;
};
