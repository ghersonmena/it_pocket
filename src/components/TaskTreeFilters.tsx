import React from 'react';
import { Filter, Search, X } from 'lucide-react';
import type { TaskParticipant, TaskSystemFields } from '../types/glpi';
import { EMPTY_TASK_FILTERS, UNASSIGNED, activeFilterCount, participantKey, normalize } from './taskFilters';
import type { TaskFilters, TaskStatusFilter } from './taskFilters';

interface TaskTreeFiltersProps {
  open: boolean;
  onToggle: () => void;
  filters: TaskFilters;
  onChange: (f: TaskFilters) => void;
  participants: Record<number, TaskParticipant[]>;
  system: Record<number, TaskSystemFields>;
  shown: number;
  total: number;
}

const STATUS_OPTIONS: [TaskStatusFilter, string][] = [['', 'Todos'], ['new', 'Nuevo'], ['processing', 'En proceso'], ['closed', 'Cerrado']];

const selectStyle: React.CSSProperties = {
  width: '100%', minWidth: 0, padding: '8px 10px', fontSize: '0.8rem', fontWeight: 600,
  border: '1px solid var(--border-color)', borderRadius: '8px', background: 'var(--card-bg)', color: 'var(--text-main)'
};

export const TaskTreeFilters: React.FC<TaskTreeFiltersProps> = ({ open, onToggle, filters, onChange, participants, system, shown, total }) => {
  const count = activeFilterCount(filters);
  const set = (patch: Partial<TaskFilters>) => onChange({ ...filters, ...patch });

  // Opciones con los valores que de verdad tienen las tareas del proyecto
  const responsibleOptions = new Map<string, string>();
  const TYPE_SUFFIX: Record<string, string> = { Group: ' (grupo)', Supplier: ' (proveedor)', Contact: ' (contacto)' };
  Object.values(participants).flat().forEach(p => responsibleOptions.set(participantKey(p), `${p.name}${TYPE_SUFFIX[p.itemtype] || ''}`));
  const softwareOptions = new Set<string>();
  const moduleOptions = new Map<string, string>();
  Object.values(system).forEach(s => {
    if (s.softwareName) softwareOptions.add(s.softwareName);
    if (s.module) moduleOptions.set(normalize(s.module), s.module);
  });
  const sorted = (list: [string, string][]) => list.sort((a, b) => a[1].localeCompare(b[1], 'es'));

  return (
    <div style={{ margin: '-4px 4px 10px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        <div className="input-wrapper" style={{ flex: 1, minWidth: 0 }}>
          <span className="input-icon" style={{ display: 'flex' }}><Search size={16} /></span>
          <input
            className="form-input"
            style={{ paddingTop: '8px', paddingBottom: '8px', fontSize: '0.82rem' }}
            value={filters.text}
            onChange={e => set({ text: e.target.value })}
            placeholder="Buscar tarea por nombre o clave"
            aria-label="Buscar tarea por nombre o clave"
          />
        </div>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          title="Filtros"
          style={{
            display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '8px 10px', flexShrink: 0,
            fontSize: '0.76rem', fontWeight: 700, borderRadius: '8px', cursor: 'pointer',
            border: `1px solid ${count ? 'var(--primary)' : 'var(--border-color)'}`,
            background: count ? 'var(--primary)' : 'var(--card-bg)',
            color: count ? '#fff' : 'var(--text-muted)'
          }}
        >
          <Filter size={14} /> Filtros{count ? ` (${count})` : ''}
        </button>
      </div>

      {open && (
        <div className="card" style={{ marginTop: '8px', padding: '12px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
          <label style={{ display: 'grid', gap: '4px', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)' }}>
            Responsable
            <select style={selectStyle} value={filters.responsible} onChange={e => set({ responsible: e.target.value })}>
              <option value="">Todos</option>
              <option value={UNASSIGNED}>Sin asignar</option>
              {sorted([...responsibleOptions.entries()]).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          </label>
          <label style={{ display: 'grid', gap: '4px', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)' }}>
            Software
            <select style={selectStyle} value={filters.software} onChange={e => set({ software: e.target.value })}>
              <option value="">Todos</option>
              {[...softwareOptions].sort((a, b) => a.localeCompare(b, 'es')).map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <label style={{ display: 'grid', gap: '4px', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)' }}>
            Módulo
            <select style={selectStyle} value={filters.module} onChange={e => set({ module: e.target.value })}>
              <option value="">Todos</option>
              {sorted([...moduleOptions.entries()]).map(([k, label]) => <option key={k} value={label}>{label}</option>)}
            </select>
          </label>
          <div style={{ display: 'grid', gap: '4px', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)' }}>
            Estado
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
              {STATUS_OPTIONS.map(([key, label]) => (
                <button
                  key={key || 'all'}
                  type="button"
                  onClick={() => set({ status: key })}
                  aria-pressed={filters.status === key}
                  style={{
                    padding: '6px 10px', fontSize: '0.74rem', fontWeight: 700, borderRadius: '999px', cursor: 'pointer',
                    border: `1px solid ${filters.status === key ? 'var(--primary)' : 'var(--border-color)'}`,
                    background: filters.status === key ? 'var(--primary)' : 'var(--card-bg)',
                    color: filters.status === key ? '#fff' : 'var(--text-muted)'
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div style={{ display: 'grid', gap: '4px', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)' }}>
            Bloqueo
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
              {([['', 'Todas'], ['yes', '⛔ Con bloqueo'], ['no', '✅ Sin bloqueo']] as const).map(([key, label]) => (
                <button
                  key={key || 'all'}
                  type="button"
                  onClick={() => set({ blocked: key })}
                  aria-pressed={filters.blocked === key}
                  style={{
                    padding: '6px 10px', fontSize: '0.74rem', fontWeight: 700, borderRadius: '999px', cursor: 'pointer',
                    border: `1px solid ${filters.blocked === key ? (key === 'yes' ? '#dc2626' : key === 'no' ? '#059669' : 'var(--primary)') : 'var(--border-color)'}`,
                    background: filters.blocked === key ? (key === 'yes' ? '#dc2626' : key === 'no' ? '#059669' : 'var(--primary)') : 'var(--card-bg)',
                    color: filters.blocked === key ? '#fff' : 'var(--text-muted)'
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div style={{ display: 'grid', gap: '4px', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)' }}>
            Fechas
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
              {([['', 'Todas'], ['none', 'Sin fechas ni inicio']] as const).map(([key, label]) => (
                <button
                  key={key || 'all'}
                  type="button"
                  onClick={() => set({ dates: key })}
                  aria-pressed={filters.dates === key}
                  style={{
                    padding: '6px 10px', fontSize: '0.74rem', fontWeight: 700, borderRadius: '999px', cursor: 'pointer',
                    border: `1px solid ${filters.dates === key ? 'var(--primary)' : 'var(--border-color)'}`,
                    background: filters.dates === key ? 'var(--primary)' : 'var(--card-bg)',
                    color: filters.dates === key ? '#fff' : 'var(--text-muted)'
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {count > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginTop: '8px', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)' }}>
          <span>{shown} de {total} tareas coinciden</span>
          <button
            type="button"
            onClick={() => onChange(EMPTY_TASK_FILTERS)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '2px 4px', border: 'none', background: 'none', color: 'var(--primary)', fontWeight: 700, fontSize: '0.74rem', cursor: 'pointer' }}
          >
            <X size={13} /> Quitar filtros
          </button>
        </div>
      )}
    </div>
  );
};
