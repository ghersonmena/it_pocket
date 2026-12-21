import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ProjectTaskNode } from '../types/glpi';
import { ChevronRight, ChevronDown, Pencil, RefreshCw, Save, Undo2, X } from 'lucide-react';

interface GanttViewProps {
  nodes: ProjectTaskNode[];
  onOpenTask: (taskId: number) => void;
  // Fila del proyecto arriba de todo (con todas sus tareas, aunque el árbol esté filtrado)
  project?: { name: string; percent: number; nodes: ProjectTaskNode[] };
  // Si se da, hay modo edición: fechas previstas de los hitos arrastrando sus barras (valores "YYYY-MM-DDTHH:MM")
  onSavePlans?: (changes: PlanChange[]) => Promise<void>;
}

export interface PlanChange { task: ProjectTaskNode; start: string; end: string }
interface Draft { s: number; e: number }

const HOUR_MS = 3_600_000;
const pad2 = (n: number) => String(n).padStart(2, '0');
// Milisegundos → "YYYY-MM-DDTHH:MM" (hora local)
const toInputValue = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};
const toGlpiValue = (t: number) => `${toInputValue(t).replace('T', ' ')}:00`;

const PROJECT_ROW_ID = -1;
const PLAN_END_COLOR = 'var(--brand-amber)';
const REAL_END_COLOR = '#10b981';

type Zoom = 'day' | 'week' | 'month' | 'year';

// Día: escala de horas (26 px por hora). Semana: de días. Mes: de semanas. Año: de meses.
const PX_PER_DAY: Record<Zoom, number> = { day: 26 * 24, week: 44, month: 9, year: 2.2 };
const WORK_START = 8;   // horario laboral (las demás horas se sombrean en el zoom día)
const WORK_END = 19;
const ZOOM_LABEL: Record<Zoom, string> = { day: 'Día', week: 'Semana', month: 'Mes', year: 'Año' };
const DAY_MS = 86_400_000;
// Retraso de un hito: de la fecha prevista a hoy (pendiente) o a la fecha en que se concluyó
const DELAY_COLOR = '#eab308';
const formatDelay = (ms: number): string => {
  const hours = ms / 3_600_000;
  if (hours < 1) return `${Math.max(1, Math.round(ms / 60_000))} min`;
  if (hours < 24) return `${Math.round(hours)} h`;
  const days = Math.floor(hours / 24);
  const rest = Math.round(hours % 24);
  return rest && days < 3 ? `${days} d ${rest} h` : `${days} d`;
};
const NAME_W = 132;
const ROW_H = 40;
const HEADER_H = 46;
// Espacio a la derecha de la última fecha para que quepan sus etiquetas (fin previsto, real, retraso)
const LABEL_PAD = 260;

const toTime = (value?: string | null): number | null => {
  if (!value) return null;
  const t = new Date(value.replace(' ', 'T')).getTime();
  return isNaN(t) ? null : t;
};

const startOfDay = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

const capitalize = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

/** Semana del mes (S1–S5) según su lunes: la semana que empieza el primer lunes del mes es la S1. */
const weekOfMonth = (monday: Date) => Math.ceil(monday.getDate() / 7);

interface Cell { label: string; left: number; width: number; muted?: boolean }

interface Row {
  node: ProjectTaskNode;
  level: number;
}

// Diagrama de Gantt del proyecto pensado para el teléfono: nombres fijos a la izquierda y la línea
// de tiempo deslizable. Las tareas con subtareas se dibujan como barra (previsto) con su avance y
// una línea de lo real; los hitos, como rombos en su inicio previsto.
export const GanttView: React.FC<GanttViewProps> = ({ nodes, onOpenTask, project, onSavePlans }) => {
  const [zoom, setZoom] = useState<Zoom>('week');
  const [collapsed, setCollapsed] = useState<Record<number, boolean>>({});
  const scrollRef = useRef<HTMLDivElement>(null);
  const [now] = useState<number>(() => Date.now());

  // Nombre completo flotante: al pasar el mouse (compu) o al dejar el dedo presionado (teléfono)
  const [tip, setTip] = useState<{ node: ProjectTaskNode; x: number; y: number; below: boolean } | null>(null);
  const pressTimer = useRef<number | undefined>(undefined);
  const longPressed = useRef<boolean>(false);
  const showTip = (node: ProjectTaskNode, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const below = r.bottom < window.innerHeight - 140; // si no cabe abajo, va arriba del nombre
    setTip({ node, x: r.left, y: below ? r.bottom + 6 : r.top - 6, below });
  };
  const hideTip = () => setTip(null);
  const tipHandlers = (node: ProjectTaskNode) => ({
    onMouseEnter: (e: React.MouseEvent<HTMLElement>) => showTip(node, e.currentTarget),
    onMouseLeave: hideTip,
    onFocus: (e: React.FocusEvent<HTMLElement>) => showTip(node, e.currentTarget),
    onBlur: hideTip,
    onTouchStart: (e: React.TouchEvent<HTMLElement>) => {
      const el = e.currentTarget;
      longPressed.current = false;
      window.clearTimeout(pressTimer.current);
      pressTimer.current = window.setTimeout(() => { longPressed.current = true; showTip(node, el); }, 450);
    },
    onTouchMove: () => window.clearTimeout(pressTimer.current),
    onTouchEnd: () => {
      window.clearTimeout(pressTimer.current);
      if (longPressed.current) window.setTimeout(hideTip, 2500);
    },
    onContextMenu: (e: React.MouseEvent) => { if (longPressed.current) e.preventDefault(); }
  });
  // Tras dejar presionado no se abre la tarea al soltar
  const openUnlessLongPress = (id: number) => {
    if (longPressed.current) { longPressed.current = false; return; }
    onOpenTask(id);
  };
  useEffect(() => () => window.clearTimeout(pressTimer.current), []);

  // Modo edición: solo ahí se arrastran las fechas previstas de los hitos; nada se guarda hasta confirmar
  const [editing, setEditing] = useState<boolean>(false);
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [lastEdited, setLastEdited] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<'save' | 'discard' | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string>('');
  const drag = useRef<{ id: number; mode: 'move' | 'start' | 'end'; x0: number; s0: number; e0: number; orig: Draft | null } | null>(null);

  // El proyecto como una tarea más: previsto = de la primera tarea a la última; real = desde que
  // empezó y, si todo está concluido, hasta la última fecha real
  const projectNode = useMemo<ProjectTaskNode | null>(() => {
    if (!project || !project.nodes.length) return null;
    const pick = (field: 'plan_start_date' | 'plan_end_date' | 'real_start_date' | 'real_end_date', fn: (...v: number[]) => number) => {
      const times = project.nodes.map(n => toTime(field === 'plan_end_date' ? n.plan_end_date || n.plan_start_date : n[field])).filter((t): t is number => t !== null);
      return times.length ? new Date(fn(...times)).toISOString() : '';
    };
    const allDone = project.nodes.every(n => n.percent_done >= 100);
    return {
      ...project.nodes[0],
      id: PROJECT_ROW_ID,
      name: project.name,
      percent_done: project.percent,
      children: project.nodes,
      plan_start_date: pick('plan_start_date', Math.min),
      plan_end_date: pick('plan_end_date', Math.max),
      real_start_date: pick('real_start_date', Math.min),
      real_end_date: allDone ? pick('real_end_date', Math.max) : '',
      level: 0
    } as ProjectTaskNode;
  }, [project]);

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    const walk = (list: ProjectTaskNode[], level: number) => list.forEach(node => {
      out.push({ node, level });
      if (node.children.length && !collapsed[node.id]) walk(node.children, level + 1);
    });
    walk(nodes, 0);
    return out;
  }, [nodes, collapsed]);

  // Rango de fechas: de lo más temprano a lo más tardío (incluye hoy), con un margen
  const range = useMemo(() => {
    const times: number[] = [now];
    const collect = (list: ProjectTaskNode[]) => list.forEach(n => {
      [n.plan_start_date, n.plan_end_date, n.real_start_date, n.real_end_date].forEach(v => { const t = toTime(v); if (t) times.push(t); });
      collect(n.children);
    });
    collect(nodes);
    if (projectNode) collect([projectNode]);
    // Zoom año: los años completos (de enero a diciembre) para ver el proyecto en contexto
    const start = zoom === 'year'
      ? new Date(new Date(Math.min(...times)).getFullYear(), 0, 1).getTime()
      : startOfDay(Math.min(...times)) - 2 * DAY_MS;
    const end = zoom === 'year'
      ? new Date(new Date(Math.max(...times)).getFullYear() + 1, 0, 1).getTime()
      : startOfDay(Math.max(...times)) + 4 * DAY_MS;
    return { start, end, days: Math.round((end - start) / DAY_MS) };
  }, [nodes, now, zoom, projectNode]);

  const px = PX_PER_DAY[zoom];
  const width = range.days * px + LABEL_PAD;
  const x = (t: number) => ((t - range.start) / DAY_MS) * px;
  const todayX = x(now);
  // Fecha corta para las etiquetas; en zoom día también la hora
  const fmt = (t: number) => {
    const d = new Date(t);
    const date = d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', ...(zoom === 'year' ? { year: '2-digit' } : {}) }).replace(/\./g, '');
    return zoom === 'day' ? `${date} ${d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}` : date;
  };
  const fullDate = (t: number) => new Date(t).toLocaleString('es-MX', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  // Etiqueta "HOY": en semana ocupa la casilla de hoy, en año la del mes actual; en día y mes, la hora exacta
  const today = new Date(now);
  const badgeX = zoom === 'week'
    ? x(startOfDay(now)) + px / 2
    : zoom === 'year'
      ? (x(new Date(today.getFullYear(), today.getMonth(), 1).getTime()) + x(new Date(today.getFullYear(), today.getMonth() + 1, 1).getTime())) / 2
      : todayX;

  // Al abrir y al cambiar el zoom, se muestra el día de hoy
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = Math.max(0, todayX - (el.clientWidth - NAME_W) / 3);
  }, [zoom, todayX]);

  // Encabezado y fondo según el zoom:
  //   Día    → arriba el día, abajo las horas; se sombrea fuera del horario laboral y los fines de semana
  //   Semana → arriba el mes, abajo los días (19, 20, 21…); se sombrean los fines de semana
  //   Mes    → arriba el mes, abajo las semanas del mes (S1, S2…)
  //   Año    → arriba el año, abajo los meses (Ene, Feb…)
  const header = useMemo(() => {
    const top: Cell[] = [];
    const ticks: Cell[] = [];
    const shades: { left: number; width: number }[] = [];
    const lines: number[] = [];
    // La etiqueta que quedaría debajo de "HOY" se omite
    const clearOfToday = (cell: Cell) => (zoom === 'week' || zoom === 'year'
      ? Math.abs(cell.left + cell.width / 2 - badgeX) > 1
      : cell.left + cell.width < badgeX - 17 || cell.left > badgeX + 17);
    for (let i = 0; i < range.days; i++) {
      const day = new Date(range.start + i * DAY_MS);
      const left = i * px;
      const weekend = day.getDay() === 0 || day.getDay() === 6;
      if (zoom === 'day') {
        top.push({ label: capitalize(day.toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '')), left, width: px });
        lines.push(left);
        const hourW = px / 24;
        for (let h = 0; h < 24; h++) {
          const cell = { label: String(h), left: left + h * hourW, width: hourW, muted: weekend || h < WORK_START || h >= WORK_END };
          if (clearOfToday(cell)) ticks.push(cell);
        }
        if (weekend) shades.push({ left, width: px });
        else {
          shades.push({ left, width: WORK_START * hourW });
          shades.push({ left: left + WORK_END * hourW, width: (24 - WORK_END) * hourW });
        }
        continue;
      }
      if (zoom === 'year') {
        if (i === 0 || (day.getMonth() === 0 && day.getDate() === 1)) top.push({ label: String(day.getFullYear()), left, width: 0 });
        if (day.getDate() === 1) {
          const monthDays = new Date(day.getFullYear(), day.getMonth() + 1, 0).getDate();
          const cell = { label: capitalize(day.toLocaleDateString('es-MX', { month: 'short' }).replace('.', '')), left, width: monthDays * px };
          if (clearOfToday(cell)) ticks.push(cell);
          lines.push(left);
        }
        continue;
      }
      if (i === 0 || day.getDate() === 1) {
        const name = day.toLocaleDateString('es-MX', { month: zoom === 'month' ? 'short' : 'long' }).replace('.', '');
        top.push({ label: `${capitalize(name)} ${day.getFullYear()}`, left, width: 0 });
      }
      if (zoom === 'week') {
        const cell = { label: String(day.getDate()), left, width: px, muted: weekend };
        if (clearOfToday(cell)) ticks.push(cell);
        if (weekend) shades.push({ left, width: px });
      } else if (day.getDay() === 1 || i === 0) {
        // Si el rango no empieza en lunes, la primera semana se nombra por su lunes y es más corta
        const daysToMonday = (8 - day.getDay()) % 7 || 7;
        const monday = new Date(day.getTime() - ((day.getDay() + 6) % 7) * DAY_MS);
        const cell = { label: `S${weekOfMonth(monday)}`, left, width: (day.getDay() === 1 ? 7 : daysToMonday) * px };
        if (clearOfToday(cell)) ticks.push(cell);
        lines.push(left);
      }
    }
    if (zoom !== 'day') top.forEach((m, i) => { m.width = (top[i + 1]?.left ?? width) - m.left; });
    return { top, ticks, shades, lines };
  }, [range, px, zoom, width, badgeX]);

  const toggle = (id: number) => setCollapsed(prev => ({ ...prev, [id]: !prev[id] }));

  // Colapsar: solo las tareas principales; expandir: todos los niveles
  const collapseAll = () => {
    const next: Record<number, boolean> = {};
    const walk = (list: ProjectTaskNode[]) => list.forEach(n => { if (n.children.length) { next[n.id] = true; walk(n.children); } });
    walk(nodes);
    setCollapsed(next);
  };
  const planOf = (n: ProjectTaskNode): Draft | null => {
    if (drafts[n.id]) return drafts[n.id];
    const st = toTime(n.plan_start_date);
    if (st === null) return null;
    return { s: st, e: toTime(n.plan_end_date) ?? st };
  };
  const withDraft = (n: ProjectTaskNode): ProjectTaskNode =>
    drafts[n.id] ? { ...n, plan_start_date: toGlpiValue(drafts[n.id].s), plan_end_date: toGlpiValue(drafts[n.id].e) } : n;
  const nodeById = useMemo(() => {
    const map: Record<number, ProjectTaskNode> = {};
    const walk = (list: ProjectTaskNode[]) => list.forEach(n => { map[n.id] = n; walk(n.children); });
    walk(nodes);
    return map;
  }, [nodes]);
  const pending = Object.keys(drafts).map(Number).filter(id => nodeById[id]);

  // Paso al arrastrar: media hora en el zoom día, un día en los demás (se conserva la hora)
  const step = zoom === 'day' ? HOUR_MS / 2 : DAY_MS;
  const setDraft = (n: ProjectTaskNode, next: Draft) => {
    const st = toTime(n.plan_start_date);
    const en = toTime(n.plan_end_date) ?? st;
    setDrafts(prev => {
      const copy = { ...prev };
      if (st !== null && next.s === st && next.e === en) delete copy[n.id]; // quedó como estaba
      else copy[n.id] = next;
      return copy;
    });
    setLastEdited(n.id);
  };
  const beginDrag = (e: React.PointerEvent<HTMLElement>, n: ProjectTaskNode, mode: 'move' | 'start' | 'end') => {
    const plan = planOf(n);
    if (!plan) return;
    e.preventDefault();
    e.stopPropagation();
    hideTip();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: n.id, mode, x0: e.clientX, s0: plan.s, e0: plan.e, orig: plan };
  };
  const onDragMove = (e: React.PointerEvent<HTMLElement>, n: ProjectTaskNode) => {
    const d = drag.current;
    if (!d || d.id !== n.id) return;
    const delta = Math.round(((e.clientX - d.x0) / px) * DAY_MS / step) * step;
    const next = d.mode === 'move'
      ? { s: d.s0 + delta, e: d.e0 + delta }
      : d.mode === 'start'
        ? { s: Math.min(d.s0 + delta, d.e0), e: d.e0 }
        : { s: d.s0, e: Math.max(d.e0 + delta, d.s0) };
    const cur = planOf(n);
    if (!cur || cur.s !== next.s || cur.e !== next.e) setDraft(n, next);
  };
  // Deshacer un solo hito: vuelve a sus fechas guardadas (o queda sin fecha si no tenía)
  const revert = (id: number) => {
    setDrafts(prev => { const copy = { ...prev }; delete copy[id]; return copy; });
    setLastEdited(prev => (prev === id ? null : prev));
  };
  // Doble clic o doble toque (sin arrastrar) sobre la barra de un hito cambiado lo deshace
  const lastTap = useRef<{ id: number; time: number } | null>(null);
  const endDrag = (e?: React.PointerEvent<HTMLElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d || !e || Math.abs(e.clientX - d.x0) > 4) { lastTap.current = null; return; }
    const now2 = e.timeStamp;
    if (lastTap.current && lastTap.current.id === d.id && now2 - lastTap.current.time < 400) {
      lastTap.current = null;
      if (drafts[d.id]) revert(d.id);
      return;
    }
    lastTap.current = { id: d.id, time: now2 };
  };
  // Hito sin fecha: tocar su fila la pone en ese día (9:00 a 18:00; en el zoom día, a esa hora por 2 h)
  const placeAt = (e: React.MouseEvent<HTMLElement>, n: ProjectTaskNode) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const t = range.start + ((e.clientX - rect.left) / px) * DAY_MS;
    if (zoom === 'day') {
      const st = Math.round(t / step) * step;
      setDraft(n, { s: st, e: st + 2 * HOUR_MS });
    } else {
      const day = startOfDay(t);
      setDraft(n, { s: day + 9 * HOUR_MS, e: day + 18 * HOUR_MS });
    }
  };

  const exitEditing = () => {
    if (pending.length) { setConfirm('discard'); return; }
    setEditing(false);
  };
  const discard = () => { setDrafts({}); setLastEdited(null); setConfirm(null); setEditing(false); };
  const savePlans = async () => {
    hideTip();
    if (!onSavePlans) return;
    setSaving(true);
    setSaveError('');
    try {
      await onSavePlans(pending.map(id => ({ task: nodeById[id], start: toInputValue(drafts[id].s), end: toInputValue(drafts[id].e) })));
      setDrafts({});
      setLastEdited(null);
      setConfirm(null);
      setEditing(false);
    } catch (err: any) {
      setSaveError(err.message || 'No se pudieron guardar las fechas.');
    } finally {
      setSaving(false);
    }
  };
  const editDate = (t: number) => new Date(t).toLocaleString('es-MX', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).replace(/\./g, '');
  const rangeText = (dr: Draft) => (dr.s === dr.e ? editDate(dr.s) : `${editDate(dr.s)} → ${editDate(dr.e)}`);

  // Barra editable del hito (encima de su dibujo): en medio se mueve, en las orillas cambia inicio o fin
  const renderEditBar = (n: ProjectTaskNode) => {
    const plan = planOf(n);
    if (!plan) return <span style={{ position: 'absolute', left: 8, top: 12, fontSize: '0.68rem', fontWeight: 700, color: 'var(--delay-text)', pointerEvents: 'none' }}>Toca el día para poner su fecha</span>;
    const changed = !!drafts[n.id];
    const left = x(plan.s);
    const w = Math.max(12, x(plan.e) - left);
    const handlers = (mode: 'move' | 'start' | 'end') => ({
      onPointerDown: (e: React.PointerEvent<HTMLElement>) => beginDrag(e, n, mode),
      onPointerMove: (e: React.PointerEvent<HTMLElement>) => onDragMove(e, n),
      onPointerUp: (e: React.PointerEvent<HTMLElement>) => endDrag(e),
      onPointerCancel: () => endDrag(),
      onClick: (e: React.MouseEvent) => e.stopPropagation()
    });
    const handle = (side: 'start' | 'end') => (
      <span
        {...handlers(side)}
        aria-label={side === 'start' ? `Mover inicio previsto de ${n.name}` : `Mover fin previsto de ${n.name}`}
        style={{
          position: 'absolute', top: -3, bottom: -3, [side === 'start' ? 'left' : 'right']: -14, width: 14,
          display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'ew-resize', touchAction: 'none',
          background: changed ? 'var(--primary)' : 'var(--brand-amber)', borderRadius: side === 'start' ? '6px 0 0 6px' : '0 6px 6px 0'
        }}
      >
        <span style={{ width: 2, height: 10, borderRadius: 1, background: 'rgba(255,255,255,0.9)' }} />
      </span>
    );
    return (
      <span
        {...handlers('move')}
        title={`${n.name} · ${rangeText(plan)}`}
        style={{
          position: 'absolute', left, top: ROW_H / 2 - 9, width: w, height: 18, boxSizing: 'border-box', zIndex: 1,
          cursor: 'grab', touchAction: 'none', borderRadius: 4,
          background: changed ? 'rgba(234, 88, 12, 0.28)' : 'rgba(245, 165, 36, 0.28)',
          border: `2px ${changed ? 'solid' : 'dashed'} ${changed ? 'var(--primary)' : 'var(--brand-amber)'}`
        }}
      >
        {handle('start')}
        {handle('end')}
      </span>
    );
  };

  const expandAll = () => setCollapsed({});

  const smallButton: React.CSSProperties = {
    padding: '4px 8px', fontSize: '0.72rem', fontWeight: 700, border: '1px solid var(--border-color)',
    borderRadius: '6px', background: 'var(--card-bg)', color: 'var(--text-muted)', cursor: 'pointer'
  };

  const bodyHeight = (rows.length + (projectNode ? 1 : 0)) * ROW_H;

  const renderBar = (node: ProjectTaskNode) => {
    const isParent = node.children.length > 0;
    const done = node.percent_done >= 100;
    if (!isParent) {
      // Hito: rombo hueco en el inicio previsto y barra delgada hasta el fin previsto; línea verde de
      // lo real (de "Iniciar hito" a "Concluir hito", o hasta hoy si sigue en curso) y rombo verde al
      // concluir. Si se pasa del fin previsto, línea amarilla del retraso hasta hoy o hasta que concluyó.
      const plan = toTime(node.plan_start_date);
      const planEnd = toTime(node.plan_end_date) ?? plan;
      const realStart = toTime(node.real_start_date);
      // Hitos concluidos antes de v1.9.11 solo tienen el inicio real (era el momento de concluir)
      const real = done ? toTime(node.real_end_date) ?? realStart : null;
      if (plan === null && realStart === null) return <span style={{ position: 'absolute', left: 8, top: 12, fontSize: '0.68rem', color: 'var(--text-muted)' }}>sin fecha</span>;
      const delayEnd = done ? real : now;
      const delay = planEnd !== null && delayEnd !== null && delayEnd > planEnd ? delayEnd - planEnd : 0;
      const late = !done && delay > 0;
      const diamond = (t: number, color: string, filled: boolean, title: string) => (
        <span
          title={title}
          style={{
            position: 'absolute', left: x(t) - 7, top: ROW_H / 2 - 7, width: 14, height: 14, transform: 'rotate(45deg)',
            borderRadius: 3, background: filled ? color : 'var(--card-bg)', border: `3px solid ${color}`, boxSizing: 'border-box'
          }}
        />
      );
      const realLineEnd = real ?? (realStart !== null ? now : null);
      const labelX = x(Math.max(planEnd ?? 0, real ?? 0, realLineEnd ?? 0, delay ? delayEnd! : 0)) + 12;
      const parts = [
        planEnd !== null ? `Fin prev. ${fmt(planEnd)}` : '',
        real !== null ? `Real ${fmt(real)}` : realStart !== null ? `Iniciado ${fmt(realStart)}` : '',
        delay > 0 ? `+${formatDelay(delay)}` : done ? 'a tiempo' : ''
      ].filter(Boolean);
      const planColor = done ? '#10b981' : late ? DELAY_COLOR : 'var(--brand-amber)';
      return (
        <>
          {plan !== null && planEnd !== null && planEnd > plan && (
            <span title={`${node.name} · previsto: ${fullDate(plan)} → ${fullDate(planEnd)}`} style={{ position: 'absolute', left: x(plan), top: ROW_H / 2 - 4, width: Math.max(2, x(planEnd) - x(plan)), height: 8, borderRadius: 4, background: 'var(--gantt-bar)', border: `1.5px solid ${planColor}`, boxSizing: 'border-box' }} />
          )}
          {delay > 0 && (
            <span style={{ position: 'absolute', left: x(planEnd!), top: ROW_H / 2 - 2, width: Math.max(2, x(delayEnd!) - x(planEnd!)), height: 4, borderRadius: 2, background: DELAY_COLOR }} />
          )}
          {realStart !== null && realLineEnd !== null && (
            <span title={`${node.name} · real: ${fullDate(realStart)}${real !== null ? ` → ${fullDate(real)}` : ' → en curso'}`} style={{ position: 'absolute', left: x(realStart), top: ROW_H / 2 + 8, width: Math.max(3, x(realLineEnd) - x(realStart)), height: 3, borderRadius: 2, background: '#10b981' }} />
          )}
          {plan !== null && diamond(plan, planColor, false, `${node.name} · inicio previsto: ${fullDate(plan)}`)}
          {real !== null && diamond(real, '#10b981', true, `${node.name} · concluido: ${fullDate(real)}`)}
          <span style={{ position: 'absolute', left: labelX, top: ROW_H / 2 - 8, fontSize: '0.64rem', fontWeight: 700, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
            {parts.map((p, i) => (
              <React.Fragment key={p}>
                {i > 0 && ' · '}
                <span style={{ color: p.startsWith('+') ? 'var(--delay-text)' : p.startsWith('Real') || p === 'a tiempo' ? '#059669' : p.startsWith('Iniciado') ? '#2563eb' : undefined, fontWeight: p.startsWith('+') ? 800 : 700 }}>{p}</span>
              </React.Fragment>
            ))}
          </span>
        </>
      );
    }
    const s = toTime(node.plan_start_date);
    const e = toTime(node.plan_end_date) ?? s;
    if (s === null || e === null) return <span style={{ position: 'absolute', left: 8, top: 12, fontSize: '0.68rem', color: 'var(--text-muted)' }}>sin fechas</span>;
    const left = x(s);
    const barW = Math.max(8, x(e) - left);
    const rs = toTime(node.real_start_date);
    const realEnd = done ? toTime(node.real_end_date) : null;
    const re = realEnd ?? (rs !== null && !done ? now : null);
    // Retraso del fin: de lo previsto a la fecha real (concluida) o a hoy (pendiente y ya vencida)
    const delayEnd = done ? realEnd : now;
    const delay = delayEnd !== null && delayEnd > e ? delayEnd - e : 0;
    const marker = (t: number, color: string, title: string) => (
      <span title={title} style={{ position: 'absolute', left: x(t) - 1.5, top: ROW_H / 2 - 13, width: 3, height: 26, borderRadius: 2, background: color }} />
    );
    const labelX = Math.max(left + barW, realEnd !== null ? x(realEnd) : 0, delay ? x(delayEnd!) : 0) + 8;
    const parts = [
      `${node.percent_done}%`,
      `Fin prev. ${fmt(e)}`,
      realEnd !== null ? `Real ${fmt(realEnd)}` : '',
      delay > 0 ? `+${formatDelay(delay)}` : done ? 'a tiempo' : ''
    ].filter(Boolean);
    return (
      <>
        <span
          title={`${node.name} · ${node.percent_done}%`}
          style={{
            position: 'absolute', left, top: ROW_H / 2 - 9, width: barW, height: 14, borderRadius: 7, overflow: 'hidden',
            background: 'var(--gantt-bar)', border: '1px solid var(--border-color)', boxSizing: 'border-box'
          }}
        >
          <span style={{ display: 'block', width: `${node.percent_done}%`, height: '100%', background: done ? '#10b981' : 'var(--primary-gradient)' }} />
        </span>
        {rs !== null && re !== null && (
          <span style={{ position: 'absolute', left: x(rs), top: ROW_H / 2 + 8, width: Math.max(3, x(re) - x(rs)), height: 3, borderRadius: 2, background: '#10b981' }} />
        )}
        {delay > 0 && (
          <span title={`Retraso: ${formatDelay(delay)}`} style={{ position: 'absolute', left: x(e), top: ROW_H / 2 - 4, width: Math.max(2, x(delayEnd!) - x(e)), height: 4, borderRadius: 2, background: DELAY_COLOR }} />
        )}
        {marker(e, PLAN_END_COLOR, `${node.name} · fin previsto: ${fullDate(e)}`)}
        {realEnd !== null && marker(realEnd, REAL_END_COLOR, `${node.name} · fin real: ${fullDate(realEnd)}`)}
        <span style={{ position: 'absolute', left: labelX, top: ROW_H / 2 - 9, fontSize: '0.64rem', fontWeight: 700, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
          {parts.map((p, i) => (
            <React.Fragment key={p}>
              {i > 0 && ' · '}
              <span style={{
                fontWeight: i === 0 || p.startsWith('+') ? 800 : 700,
                color: p.startsWith('+') ? 'var(--delay-text)' : p.startsWith('Real') || p === 'a tiempo' || (i === 0 && done) ? '#059669' : undefined
              }}>{p}</span>
            </React.Fragment>
          ))}
        </span>
      </>
    );
  };

  return (
    <div>
      {/* Zoom y expandir/colapsar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
      <div style={{ display: 'flex', gap: '4px', padding: '4px', background: 'var(--bg-main)', border: '1px solid var(--border-color)', borderRadius: '12px', width: 'fit-content' }}>
        {(Object.keys(ZOOM_LABEL) as Zoom[]).map(z => (
          <button
            key={z}
            type="button"
            onClick={() => setZoom(z)}
            aria-pressed={zoom === z}
            style={{
              padding: '6px 12px', border: 'none', borderRadius: '9px', cursor: 'pointer', fontWeight: 700, fontSize: '0.76rem',
              background: zoom === z ? 'var(--card-bg)' : 'transparent', boxShadow: zoom === z ? 'var(--shadow-sm)' : 'none',
              color: zoom === z ? 'var(--primary)' : 'var(--text-muted)'
            }}
          >
            {ZOOM_LABEL[z]}
          </button>
        ))}
      </div>
      <div style={{ display: 'flex', gap: '6px', marginLeft: 'auto' }}>
        {onSavePlans && !editing && (
          <button type="button" onClick={() => setEditing(true)} style={{ ...smallButton, display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--primary)', borderColor: 'var(--primary)' }}>
            <Pencil size={12} /> Editar fechas
          </button>
        )}
        <button type="button" onClick={expandAll} style={smallButton}>Expandir</button>
        <button type="button" onClick={collapseAll} style={smallButton}>Colapsar</button>
      </div>
      </div>

      {editing && (
        <div style={{ display: 'grid', gap: '8px', marginBottom: '10px', padding: '10px 12px', borderRadius: '12px', border: '1.5px solid var(--primary)', background: 'rgba(245, 165, 36, 0.08)' }}>
          <div style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-main)', lineHeight: 1.4 }}>
            <b>Editando fechas previstas.</b> Arrastra la barra de un hito para moverla, o sus orillas para cambiar el inicio o el fin.
            Toca la fila de un hito sin fecha para ponérsela. Si te equivocas de hito, dale doble clic (o doble toque) a su barra
            o quítalo de la lista con la ✕. Nada se guarda hasta que confirmes.
          </div>
          {pending.length > 0 && (
            <div style={{ display: 'grid', gap: '4px', maxHeight: '168px', overflowY: 'auto' }}>
              {[...pending].sort((a, b) => (a === lastEdited ? -1 : b === lastEdited ? 1 : 0)).map(id => (
                <div key={id} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '5px 6px 5px 10px', borderRadius: '8px', background: 'var(--card-bg)', border: `1px solid ${id === lastEdited ? 'var(--primary)' : 'var(--border-color)'}` }}>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{nodeById[id].name}</span>
                    <span style={{ display: 'block', fontSize: '0.68rem', fontWeight: 700, color: 'var(--delay-text)' }}>
                      {toTime(nodeById[id].plan_start_date) === null ? 'Nueva: ' : ''}{rangeText(drafts[id])}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => revert(id)}
                    aria-label={`Deshacer el cambio de ${nodeById[id].name}`}
                    title="Deshacer este cambio"
                    style={{ display: 'inline-flex', padding: '6px', border: '1px solid var(--border-color)', borderRadius: '8px', background: 'var(--card-bg)', color: '#dc2626', cursor: 'pointer', flexShrink: 0 }}
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-muted)', marginRight: 'auto' }}>
              {pending.length ? `${pending.length} ${pending.length === 1 ? 'cambio pendiente' : 'cambios pendientes'}` : 'Sin cambios'}
            </span>
            <button type="button" onClick={exitEditing} style={{ ...smallButton, display: 'inline-flex', alignItems: 'center', gap: 4, padding: '6px 10px' }}>
              <X size={13} /> {pending.length ? 'Descartar' : 'Salir'}
            </button>
            <button type="button" className="btn-primary" disabled={!pending.length} onClick={() => { setSaveError(''); setConfirm('save'); }} style={{ width: 'auto', padding: '6px 12px', fontSize: '0.76rem' }}>
              <Save size={14} /> Guardar
            </button>
          </div>
        </div>
      )}

      <div
        ref={scrollRef}
        onScroll={tip ? hideTip : undefined}
        style={{
          position: 'relative', overflow: 'auto', maxHeight: '62dvh', borderRadius: '16px', border: '1px solid var(--border-color)',
          background: 'var(--card-bg)', overscrollBehavior: 'contain'
        }}
      >
        <div style={{ position: 'relative', width: NAME_W + width, minHeight: HEADER_H + bodyHeight }}>
          {/* Encabezado (fijo arriba) */}
          <div style={{ position: 'sticky', top: 0, zIndex: 3, display: 'flex', height: HEADER_H, background: 'var(--card-bg)', borderBottom: '1px solid var(--border-color)' }}>
            <div style={{ position: 'sticky', left: 0, zIndex: 4, width: NAME_W, flexShrink: 0, display: 'flex', alignItems: 'flex-end', padding: '0 10px 6px', background: 'var(--card-bg)', borderRight: '1px solid var(--border-color)', fontSize: '0.66rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Tarea
            </div>
            <div style={{ position: 'relative', width, flexShrink: 0 }}>
              <div style={{ display: 'flex', height: 22 }}>
                {header.top.map(m => (
                  <div key={m.left} style={{ width: m.width, flexShrink: 0, boxSizing: 'border-box', borderLeft: '1px solid var(--border-color)' }}>
                    {/* El nombre del día o mes se queda a la vista mientras se desliza */}
                    <span style={{ position: 'sticky', left: NAME_W, display: 'inline-block', padding: '4px 6px', fontSize: '0.68rem', fontWeight: 800, color: 'var(--text-main)', whiteSpace: 'nowrap', }}>
                      {m.label}
                    </span>
                  </div>
                ))}
              </div>
              {header.ticks.map(t => (
                <div key={t.left} style={{ position: 'absolute', left: t.left, top: 22, width: t.width, height: HEADER_H - 22, display: 'flex', alignItems: 'center', justifyContent: zoom === 'month' ? 'flex-start' : 'center', paddingLeft: zoom === 'month' ? 6 : 0, boxSizing: 'border-box', fontSize: zoom === 'day' ? '0.6rem' : '0.66rem', fontWeight: 700, color: t.muted ? 'var(--text-muted)' : 'var(--text-main)', opacity: t.muted ? 0.65 : 1, whiteSpace: 'nowrap' }}>
                  {t.label}
                </div>
              ))}
              {/* Abajo del encabezado, donde va el día o la semana (la etiqueta que tapaba se omite) */}
              <div style={{ position: 'absolute', left: badgeX - 16, bottom: 3, width: 32, textAlign: 'center', fontSize: '0.58rem', fontWeight: 800, color: 'var(--brand-graphite)', background: 'var(--brand-amber)', borderRadius: 6, zIndex: 1 }}>HOY</div>
            </div>
          </div>

          {/* Fondo de la línea de tiempo: fines de semana y línea de hoy */}
          <div aria-hidden="true" style={{ position: 'absolute', left: NAME_W, top: HEADER_H, width, height: bodyHeight, pointerEvents: 'none' }}>
            {header.shades.map(sh => (
              <div key={sh.left} style={{ position: 'absolute', left: sh.left, top: 0, width: sh.width, height: '100%', background: 'var(--gantt-weekend)' }} />
            ))}
            {header.lines.map(left => (
              <div key={left} style={{ position: 'absolute', left, top: 0, width: 1, height: '100%', background: 'var(--border-color)' }} />
            ))}
            <div style={{ position: 'absolute', left: todayX - 1, top: 0, width: 2, height: '100%', background: 'var(--brand-amber)', opacity: 0.85 }} />
          </div>

          {/* Fila del proyecto */}
          {projectNode && (
            <div style={{ position: 'relative', display: 'flex', height: ROW_H, borderBottom: '2px solid var(--border-color)', background: 'rgba(245, 165, 36, 0.06)' }}>
              <div style={{ position: 'sticky', left: 0, zIndex: 2, width: NAME_W, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 4, padding: '0 6px 0 8px', boxSizing: 'border-box', background: 'var(--card-bg)', borderRight: '1px solid var(--border-color)' }}>
                <span style={{ fontSize: '0.56rem', fontWeight: 800, letterSpacing: '0.05em', color: 'var(--brand-graphite)', background: 'var(--brand-amber)', borderRadius: 4, padding: '1px 4px', flexShrink: 0 }}>PROY</span>
                <span tabIndex={0} {...tipHandlers(projectNode)} style={{ flex: 1, cursor: 'default', outline: 'none', minWidth: 0, fontSize: '0.72rem', lineHeight: 1.2, fontWeight: 800, color: 'var(--text-main)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                  {projectNode.name}
                </span>
              </div>
              <div style={{ position: 'relative', width, flexShrink: 0 }}>{renderBar(projectNode)}</div>
            </div>
          )}

          {/* Filas */}
          {rows.map(({ node, level }) => {
            const isParent = node.children.length > 0;
            const done = node.percent_done >= 100;
            return (
              <div key={node.id} style={{ position: 'relative', display: 'flex', height: ROW_H, borderBottom: '1px solid var(--gantt-row-line)' }}>
                <div style={{ position: 'sticky', left: 0, zIndex: 2, width: NAME_W, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 2, paddingLeft: 4 + level * 10, paddingRight: 6, boxSizing: 'border-box', background: 'var(--card-bg)', borderRight: '1px solid var(--border-color)' }}>
                  {isParent ? (
                    <button type="button" onClick={() => toggle(node.id)} aria-label={collapsed[node.id] ? `Mostrar subtareas de ${node.name}` : `Ocultar subtareas de ${node.name}`} style={{ display: 'flex', padding: 2, border: 'none', background: 'none', color: 'var(--text-muted)', cursor: 'pointer', flexShrink: 0 }}>
                      {collapsed[node.id] ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                    </button>
                  ) : <span style={{ width: 18, flexShrink: 0 }} />}
                  <button
                    type="button"
                    onClick={() => openUnlessLongPress(node.id)}
                    {...tipHandlers(node)}
                    style={{
                      WebkitTouchCallout: 'none', userSelect: 'none',
                      flex: 1, minWidth: 0, padding: 0, border: 'none', background: 'none', textAlign: 'left', cursor: 'pointer',
                      fontSize: '0.72rem', lineHeight: 1.2, fontWeight: isParent ? 800 : 600,
                      color: done ? '#059669' : 'var(--text-main)',
                      display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden'
                    }}
                  >
                    {node.name}
                  </button>
                </div>
                {editing && !isParent ? (
                  <div
                    onClick={planOf(node) ? undefined : e => placeAt(e, node)}
                    style={{ position: 'relative', width, flexShrink: 0, cursor: planOf(node) ? 'default' : 'copy', background: drafts[node.id] ? 'rgba(234, 88, 12, 0.05)' : undefined }}
                  >
                    <span style={{ position: 'absolute', inset: 0, opacity: 0.45, pointerEvents: 'none' }}>{planOf(node) && renderBar(withDraft(node))}</span>
                    {renderEditBar(node)}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenTask(node.id)}
                    aria-label={`Abrir ${node.name}`}
                    style={{ position: 'relative', width, flexShrink: 0, padding: 0, border: 'none', background: 'none', cursor: 'pointer' }}
                  >
                    {renderBar(node)}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {confirm && createPortal(
        <div
          onClick={() => !saving && setConfirm(null)}
          style={{ position: 'fixed', inset: 0, zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(3px)', WebkitBackdropFilter: 'blur(3px)' }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={confirm === 'save' ? 'Confirmar fechas previstas' : 'Descartar cambios'}
            className="modal-pop"
            onClick={e => e.stopPropagation()}
            style={{ width: '100%', maxWidth: '440px', maxHeight: '100%', display: 'flex', flexDirection: 'column', background: 'var(--card-bg)', borderRadius: '20px', border: '1px solid var(--border-color)', boxShadow: '0 24px 60px -12px rgba(0, 0, 0, 0.45)', overflow: 'hidden' }}
          >
            <div style={{ padding: '16px 18px 8px' }}>
              <div style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)' }}>
                {confirm === 'save' ? '¿Seguro que quieres guardar estas fechas?' : '¿Descartar los cambios?'}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                {confirm === 'save'
                  ? `Se cambiarán las fechas previstas de ${pending.length} ${pending.length === 1 ? 'hito' : 'hitos'}. Revisa que no hayas movido alguno sin querer.`
                  : `Tienes ${pending.length} ${pending.length === 1 ? 'cambio' : 'cambios'} sin guardar; las fechas quedarán como estaban.`}
              </div>
            </div>
            {confirm === 'save' && (
              <div style={{ overflowY: 'auto', padding: '4px 18px', display: 'grid', gap: '6px' }}>
                {pending.map(id => {
                  const n = nodeById[id];
                  const st = toTime(n.plan_start_date);
                  const before = st !== null ? rangeText({ s: st, e: toTime(n.plan_end_date) ?? st }) : 'Sin fecha';
                  return (
                    <div key={id} style={{ padding: '8px 10px', borderRadius: '10px', border: '1px solid var(--border-color)', background: 'var(--bg-main)' }}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                        <div style={{ flex: 1, minWidth: 0, fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-main)' }}>{n.name}</div>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => { revert(id); if (pending.length === 1) setConfirm(null); }}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', padding: '3px 7px', fontSize: '0.68rem', fontWeight: 700, border: '1px solid var(--border-color)', borderRadius: '6px', background: 'var(--card-bg)', color: '#dc2626', cursor: 'pointer', flexShrink: 0, fontFamily: 'inherit' }}
                        >
                          <Undo2 size={12} /> No cambiar
                        </button>
                      </div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '3px', textDecoration: st !== null ? 'line-through' : undefined }}>Antes: {before}</div>
                      <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--delay-text)', marginTop: '1px' }}>Ahora: {rangeText(drafts[id])}</div>
                    </div>
                  );
                })}
              </div>
            )}
            {saveError && <div style={{ padding: '8px 18px 0', fontSize: '0.76rem', fontWeight: 600, color: '#dc2626' }}>{saveError}</div>}
            <div style={{ display: 'flex', gap: '8px', padding: '14px 18px 16px' }}>
              <button type="button" onClick={() => setConfirm(null)} disabled={saving} style={{ ...smallButton, flex: 1, padding: '10px', fontSize: '0.82rem' }}>
                Seguir editando
              </button>
              {confirm === 'save' ? (
                <button type="button" className="btn-primary" onClick={savePlans} disabled={saving} style={{ flex: 1, width: 'auto', padding: '10px', fontSize: '0.82rem' }}>
                  {saving ? <RefreshCw size={15} className="spin" /> : <Save size={15} />} Sí, guardar
                </button>
              ) : (
                <button type="button" onClick={discard} style={{ ...smallButton, flex: 1, padding: '10px', fontSize: '0.82rem', fontWeight: 800, color: '#fff', background: '#dc2626', borderColor: '#dc2626' }}>
                  Sí, descartar
                </button>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Mientras se editan fechas no estorba el nombre flotante */}
      {tip && !editing && createPortal(
        <div
          role="tooltip"
          style={{
            position: 'fixed', left: Math.max(8, Math.min(tip.x, window.innerWidth - 308)), top: tip.y,
            transform: tip.below ? undefined : 'translateY(-100%)', zIndex: 1000, width: 'max-content', maxWidth: 'min(300px, calc(100vw - 16px))',
            padding: '8px 10px', borderRadius: '10px', background: 'var(--brand-graphite)', color: '#fff',
            boxShadow: '0 8px 24px rgba(0,0,0,0.28)', pointerEvents: 'none', fontSize: '0.78rem', lineHeight: 1.35
          }}
        >
          <div style={{ fontWeight: 800 }}>{tip.node.name}</div>
          <div style={{ marginTop: '3px', fontSize: '0.68rem', fontWeight: 600, opacity: 0.8 }}>
            {tip.node.percent_done}% · {tip.node.plan_start_date
              ? `Previsto: ${fullDate(toTime(tip.node.plan_start_date)!)} → ${fullDate(toTime(tip.node.plan_end_date || tip.node.plan_start_date)!)}`
              : 'Sin fechas previstas'}
          </div>
        </div>,
        document.body
      )}

      {/* Leyenda */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', marginTop: '10px', fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 22, height: 10, borderRadius: 5, background: 'var(--gantt-bar)', border: '1px solid var(--border-color)', overflow: 'hidden', display: 'inline-flex' }}><span style={{ width: '55%', background: 'var(--primary-gradient)' }} /></span>Previsto y avance</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 22, height: 3, borderRadius: 2, background: '#10b981' }} />Real</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 10, height: 10, transform: 'rotate(45deg)', borderRadius: 2, border: '2.5px solid var(--brand-amber)', boxSizing: 'border-box' }} />Hito previsto</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 10, height: 10, transform: 'rotate(45deg)', borderRadius: 2, background: '#10b981' }} />Concluido</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 3, height: 14, borderRadius: 2, background: PLAN_END_COLOR }} />Fin previsto</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 3, height: 14, borderRadius: 2, background: REAL_END_COLOR }} />Fin real</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 22, height: 4, borderRadius: 2, background: DELAY_COLOR }} />Retraso</span>
      </div>
    </div>
  );
};
