import type { ProjectTaskNode, TaskParticipant, TaskSystemFields } from '../types/glpi';

export type TaskStatusFilter = '' | 'new' | 'processing' | 'closed';

export interface TaskFilters {
  text: string;        // nombre o clave de la tarea
  responsible: string; // `${itemtype}-${id}` del participante, o UNASSIGNED
  software: string;    // nombre del software
  module: string;
  status: TaskStatusFilter;
  // 'none' = hitos sin fechas previstas que tampoco se han iniciado
  dates: '' | 'none';
  blocked: '' | 'yes' | 'no'; // con o sin "Tarea con Bloqueo"
}

/** Filtro de responsable: tareas sin responsable (solo las que no tienen subtareas). */
export const UNASSIGNED = '__none__';

export const EMPTY_TASK_FILTERS: TaskFilters = { text: '', responsible: '', software: '', module: '', status: '', dates: '', blocked: '' };

export const activeFilterCount = (f: TaskFilters): number =>
  [f.text.trim(), f.responsible, f.software, f.module, f.status, f.dates, f.blocked].filter(Boolean).length;

export const participantKey = (p: TaskParticipant) => `${p.itemtype}-${p.id}`;
export const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export interface StateIds { newId: number; processingId: number; closedId: number }

/** Nuevo / En proceso / Cerrado de una tarea, con la misma regla que el Kanban y los cálculos del proyecto. */
export const taskStatus = (node: ProjectTaskNode, ids: StateIds | null): Exclude<TaskStatusFilter, ''> => {
  if (node.percent_done >= 100 || (ids && node.projectstates_id === ids.closedId)) return 'closed';
  if (!node.projectstates_id || (ids && node.projectstates_id === ids.newId)) return node.percent_done > 0 ? 'processing' : 'new';
  return 'processing';
};

interface FilterContext {
  participants: Record<number, TaskParticipant[]>;
  system: Record<number, TaskSystemFields>;
  stateIds: StateIds | null;
}

/**
 * Árbol filtrado. Una tarea se muestra si cumple todos los filtros o si alguna de sus subtareas
 * los cumple (para no perder el contexto). Si la tarea cumple pero ninguna subtarea lo hace,
 * se muestran todas sus subtareas (p. ej. al buscar el nombre de un grupo).
 */
export const filterTaskTree = (nodes: ProjectTaskNode[], f: TaskFilters, ctx: FilterContext): { nodes: ProjectTaskNode[]; matched: number } => {
  const text = normalize(f.text);
  const matches = (n: ProjectTaskNode) => {
    const sys = ctx.system[n.id];
    if (text && !normalize(`${sys?.key || ''} ${n.name}`).includes(text)) return false;
    if (f.responsible === UNASSIGNED) {
      // Los grupos casi nunca llevan responsable: solo cuentan las tareas que se trabajan
      if (n.children.length || (ctx.participants[n.id] || []).length) return false;
    } else if (f.responsible && !(ctx.participants[n.id] || []).some(p => participantKey(p) === f.responsible)) return false;
    if (f.software && sys?.softwareName !== f.software) return false;
    if (f.module && normalize(sys?.module || '') !== normalize(f.module)) return false;
    if (f.status && taskStatus(n, ctx.stateIds) !== f.status) return false;
    if (f.blocked === 'yes' && !sys?.blocked) return false;
    if (f.blocked === 'no' && sys?.blocked) return false;
    // Las tareas con subtareas calculan sus fechas: solo cuentan los hitos
    if (f.dates === 'none' && (n.children.length || n.plan_start_date || n.plan_end_date || n.real_start_date)) return false;
    return true;
  };
  let matched = 0;
  const countAll = (list: ProjectTaskNode[]) => list.forEach(n => { if (matches(n)) matched++; countAll(n.children); });
  const walk = (list: ProjectTaskNode[]): ProjectTaskNode[] => list.flatMap(n => {
    const kids = walk(n.children);
    const own = matches(n);
    if (own) matched++;
    if (kids.length) return [{ ...n, children: kids }];
    if (!own) return [];
    countAll(n.children); // sus subtareas se muestran completas
    return [n];
  });
  const result = walk(nodes);
  return { nodes: result, matched };
};
