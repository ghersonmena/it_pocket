import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import type { GLPISession, GLPIUserOption, TaskParticipant } from '../types/glpi';
import { GLPIService } from '../services/glpiService';
import { RefreshCw, Search, X, Check } from 'lucide-react';

interface AssignParticipantsProps {
  session: GLPISession;
  taskId: number;
  taskName: string;
  participants: TaskParticipant[];
  onChange: (participants: TaskParticipant[]) => void;
  onClose: () => void;
}

// Tipos que GLPI permite en el "Equipo" de una tarea, en el mismo orden que su formulario
const CATEGORIES = [
  { itemtype: 'User', label: 'Usuarios', noun: 'usuario' },
  { itemtype: 'Group', label: 'Grupos', noun: 'grupo' },
  { itemtype: 'Supplier', label: 'Proveedores', noun: 'proveedor' },
  { itemtype: 'Contact', label: 'Contactos', noun: 'contacto' }
] as const;
type TeamItemtype = typeof CATEGORIES[number]['itemtype'];

// Hoja inferior para asignar/quitar responsables de una tarea: usuarios, grupos, proveedores
// o contactos, como en GLPI. Cada cambio se guarda al momento en la pestaña "Equipo" de la tarea.
export const AssignParticipants: React.FC<AssignParticipantsProps> = ({
  session, taskId, taskName, participants, onChange, onClose
}) => {
  const [category, setCategory] = useState<TeamItemtype>('User');
  const [lists, setLists] = useState<Partial<Record<TeamItemtype, GLPIUserOption[]>>>({});
  const [search, setSearch] = useState<string>('');
  const [savingUserId, setSavingUserId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const users = lists[category] || [];
  const current = CATEGORIES.find(c => c.itemtype === category)!;
  const noun = current.noun;
  const plural = current.label.toLowerCase();
  const loading = !lists[category] && !error;

  // Cada lista se pide la primera vez que se abre su pestaña
  useEffect(() => {
    if (lists[category]) return;
    let cancelled = false;
    (category === 'User' ? GLPIService.getActiveUsers(session) : GLPIService.getTeamOptions(session, category))
      .then(list => { if (!cancelled) setLists(prev => ({ ...prev, [category]: list })); })
      .catch(err => { if (!cancelled) setError(err.message || `No se pudo cargar la lista de ${plural}.`); });
    return () => { cancelled = true; };
  }, [session, category, lists, plural]);

  const assignedUser = (userId: number) =>
    participants.find(p => p.itemtype === category && p.id === userId);

  const toggleUser = async (user: GLPIUserOption) => {
    if (savingUserId !== null) return;
    setSavingUserId(user.id);
    setError(null);
    try {
      const current = assignedUser(user.id);
      if (current) {
        await GLPIService.removeTaskParticipant(session, taskId, current);
        onChange(participants.filter(p => p !== current));
      } else {
        const added = await GLPIService.addTaskParticipant(session, taskId, user, category);
        onChange([...participants, added]);
      }
    } catch (err: any) {
      setError(err.message || 'No se pudo guardar el cambio.');
    } finally {
      setSavingUserId(null);
    }
  };

  const normalize = (value: string) =>
    value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const query = normalize(search.trim());
  const filtered = query
    ? users.filter(u => normalize(`${u.name} ${u.login}`).includes(query))
    : users;
  // Los ya asignados primero
  const sorted = [...filtered].sort((a, b) => Number(!!assignedUser(b.id)) - Number(!!assignedUser(a.id)));


  // Portal a <body>: el árbol está en un contenedor con transform que recortaría el fixed
  return createPortal(
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
        background: 'rgba(15, 23, 42, 0.5)'
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '520px',
          maxHeight: '80dvh',
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--card-bg)',
          borderRadius: 'var(--radius-lg) var(--radius-lg) 0 0',
          boxShadow: 'var(--shadow-lg)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)'
        }}
      >
        {/* Encabezado */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px', padding: '14px 16px 8px' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-main)' }}>Responsables</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {taskName}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            style={{ background: 'var(--bg-main)', border: 'none', borderRadius: '50%', padding: '6px', color: 'var(--text-muted)', cursor: 'pointer' }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Tipo de responsable, como en GLPI */}
        <div role="tablist" style={{ display: 'flex', gap: '4px', padding: '0 16px 8px', overflowX: 'auto' }}>
          {CATEGORIES.map(c => {
            const count = participants.filter(p => p.itemtype === c.itemtype).length;
            const active = category === c.itemtype;
            return (
              <button
                key={c.itemtype}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => { setCategory(c.itemtype); setSearch(''); setError(null); }}
                style={{
                  flexShrink: 0, padding: '6px 10px', borderRadius: '999px', cursor: 'pointer',
                  fontSize: '0.75rem', fontWeight: 700, fontFamily: 'inherit',
                  border: `1px solid ${active ? 'var(--primary)' : 'var(--border-color)'}`,
                  background: active ? 'var(--primary)' : 'var(--card-bg)',
                  color: active ? '#fff' : 'var(--text-muted)'
                }}
              >
                {c.label}{count ? ` (${count})` : ''}
              </button>
            );
          })}
        </div>

        {/* Búsqueda */}
        <div style={{ padding: '0 16px 8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 10px', background: 'var(--bg-main)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)' }}>
            <Search size={14} color="var(--text-muted)" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder={`Buscar ${noun}...`}
              style={{ flex: 1, minWidth: 0, border: 'none', outline: 'none', background: 'transparent', color: 'var(--text-main)', fontSize: '0.85rem', fontFamily: 'inherit' }}
            />
          </div>
          {error && (
            <div style={{ marginTop: '8px', fontSize: '0.75rem', fontWeight: 600, color: '#dc2626' }}>{error}</div>
          )}
        </div>

        {/* Lista de usuarios */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '0 8px 8px' }}>
          {loading ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '16px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              <RefreshCw size={14} className="spin" /> Cargando {plural} de GLPI...
            </div>
          ) : sorted.length === 0 ? (
            <div style={{ padding: '16px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              No hay {plural} que coincidan.
            </div>
          ) : (
            sorted.map(user => {
              const assigned = !!assignedUser(user.id);
              const saving = savingUserId === user.id;
              return (
                <button
                  key={user.id}
                  type="button"
                  onClick={() => toggleUser(user)}
                  disabled={savingUserId !== null}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '10px 8px',
                    border: 'none',
                    borderRadius: 'var(--radius-sm)',
                    background: assigned ? 'rgba(245, 165, 36, 0.08)' : 'transparent',
                    textAlign: 'left',
                    cursor: savingUserId !== null ? 'wait' : 'pointer'
                  }}
                >
                  <span
                    style={{
                      width: '20px',
                      height: '20px',
                      flexShrink: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: '6px',
                      border: `1.5px solid ${assigned ? 'var(--primary)' : 'var(--border-color)'}`,
                      background: assigned ? 'var(--primary)' : 'transparent',
                      color: '#fff'
                    }}
                  >
                    {saving ? <RefreshCw size={12} className="spin" color={assigned ? '#fff' : 'var(--primary)'} /> : assigned && <Check size={14} />}
                  </span>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-main)' }}>{user.name}</span>
                    {user.login && user.login !== user.name && (
                      <span style={{ display: 'block', fontSize: '0.7rem', color: 'var(--text-muted)' }}>{user.login}</span>
                    )}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div style={{ padding: '8px 16px 14px', borderTop: '1px solid var(--border-color)' }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              width: '100%', padding: '10px', borderRadius: '10px', border: 'none',
              background: 'var(--primary-gradient)', color: 'var(--on-primary)', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer'
            }}
          >
            Listo
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
