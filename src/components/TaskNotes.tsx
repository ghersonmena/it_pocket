import React, { useState, useEffect, useRef } from 'react';
import type { GLPISession, GLPINote } from '../types/glpi';
import { GLPIService } from '../services/glpiService';
import { RefreshCw, Send, MessageSquare } from 'lucide-react';

interface TaskNotesProps {
  session: GLPISession;
  taskId: number;
  itemtype?: string; // notas de la tarea (por defecto), del proyecto o de un activo
  indent: number;
  onCountChange?: (count: number) => void;
  // "Tarea con Bloqueo" se marca desde el seguimiento (solo tareas); undefined = no se muestra
  blocked?: boolean;
  onBlockedChange?: (blocked: boolean) => Promise<void>;
}

const formatDate = (value: string): string => {
  const date = new Date(value.replace(' ', 'T'));
  if (isNaN(date.getTime())) return value;
  return date.toLocaleString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

// Historial de notas (Notepad de GLPI) de una tarea, del proyecto o de un activo, con formulario para agregar una nueva
export const TaskNotes: React.FC<TaskNotesProps> = ({ session, taskId, itemtype = 'ProjectTask', indent, onCountChange, blocked, onBlockedChange }) => {
  const [notes, setNotes] = useState<GLPINote[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);
  const [savingBlock, setSavingBlock] = useState<boolean>(false);

  // Marcar o quitar el bloqueo: se guarda al momento y queda una nota en el historial; si hay
  // texto escrito en la nota, se usa como motivo
  const toggleBlocked = async () => {
    if (!onBlockedChange || blocked === undefined || savingBlock) return;
    const next = !blocked;
    const reason = draft.trim();
    setSavingBlock(true);
    setError(null);
    try {
      await onBlockedChange(next);
      const text = `${next ? '⛔ Se marcó como Tarea con Bloqueo' : '✅ Se quitó el bloqueo de la tarea'}${reason ? `: ${reason}` : ''}`;
      try {
        const note = await GLPIService.addTaskNote(session, taskId, text, itemtype);
        setNotes(prev => { const list = [note, ...prev]; onCountChangeRef.current?.(list.length); return list; });
        setDraft('');
      } catch { /* el bloqueo ya se guardó; la nota es solo historial */ }
    } catch (err: any) {
      setError(err.message || 'No se pudo guardar el bloqueo.');
    } finally {
      setSavingBlock(false);
    }
  };

  // El padre pasa una función nueva en cada render; con un ref no se recargan las notas por eso
  const onCountChangeRef = useRef(onCountChange);
  useEffect(() => { onCountChangeRef.current = onCountChange; });

  useEffect(() => {
    let cancelled = false;
    GLPIService.getTaskNotes(session, taskId, itemtype)
      .then(data => {
        if (cancelled) return;
        setNotes(data);
        onCountChangeRef.current?.(data.length);
      })
      .catch(err => {
        if (!cancelled) setError(err.message || 'No se pudieron cargar las notas.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [session, taskId, itemtype]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || saving) return;

    setSaving(true);
    setError(null);
    try {
      const note = await GLPIService.addTaskNote(session, taskId, text, itemtype);
      const next = [note, ...notes];
      setNotes(next);
      onCountChange?.(next.length);
      setDraft('');
    } catch (err: any) {
      setError(err.message || 'No se pudo guardar la nota.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      onClick={e => e.stopPropagation()}
      style={{
        marginTop: '4px',
        marginLeft: `${indent}px`,
        padding: '10px 12px',
        background: 'var(--card-bg)',
        border: '1px dashed var(--border-color)',
        borderRadius: 'var(--radius-md)'
      }}
    >
      {blocked !== undefined && onBlockedChange && (
        <button
          type="button"
          onClick={toggleBlocked}
          disabled={savingBlock}
          aria-pressed={blocked}
          title={blocked ? 'Quitar el bloqueo' : 'Marcar que algo impide avanzar (stopper)'}
          style={{
            width: '100%', display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px', padding: '9px 12px',
            borderRadius: '12px', cursor: savingBlock ? 'wait' : 'pointer', textAlign: 'left', fontFamily: 'inherit',
            border: `1.5px solid ${blocked ? 'rgba(220, 38, 38, 0.5)' : 'var(--border-color)'}`,
            background: blocked ? 'rgba(220, 38, 38, 0.08)' : 'var(--bg-main)'
          }}
        >
          {/* Interruptor */}
          <span style={{ position: 'relative', width: '36px', height: '20px', flexShrink: 0, borderRadius: '999px', background: blocked ? '#dc2626' : 'var(--border-color)', transition: 'background 0.15s' }}>
            <span style={{ position: 'absolute', top: '2px', left: blocked ? '18px' : '2px', width: '16px', height: '16px', borderRadius: '50%', background: '#fff', transition: 'left 0.15s' }} />
          </span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: '0.84rem', fontWeight: 800, color: blocked ? '#dc2626' : 'var(--text-main)' }}>⛔ Tarea con Bloqueo</span>
            <span style={{ display: 'block', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
              {blocked ? 'Toca para quitarlo cuando ya se pueda avanzar.' : 'Toca si algo impide avanzar. Lo que escribas abajo queda como motivo.'}
            </span>
          </span>
          {savingBlock && <RefreshCw size={14} className="spin" color="var(--text-muted)" />}
        </button>
      )}

      <form onSubmit={handleSubmit} style={{ display: 'flex', gap: '8px', alignItems: 'flex-end' }}>
        <textarea
          value={draft}
          onChange={e => setDraft(e.target.value)}
          placeholder={`Escribe una nota para el historial de ${itemtype === 'Project' ? 'este proyecto' : itemtype === 'ProjectTask' ? 'esta tarea' : 'este activo'}...`}
          rows={2}
          disabled={saving}
          style={{
            flex: 1,
            minWidth: 0,
            resize: 'vertical',
            padding: '8px 10px',
            fontSize: '0.82rem',
            fontFamily: 'inherit',
            color: 'var(--text-main)',
            background: 'var(--bg-main)',
            border: '1px solid var(--border-color)',
            borderRadius: 'var(--radius-sm)'
          }}
        />
        <button
          type="submit"
          disabled={saving || !draft.trim()}
          title="Guardar nota en GLPI"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '8px 12px',
            borderRadius: '10px',
            border: 'none',
            background: 'var(--primary-gradient)',
            color: 'var(--on-primary)',
            fontWeight: 700,
            fontSize: '0.75rem',
            cursor: saving || !draft.trim() ? 'not-allowed' : 'pointer',
            opacity: saving || !draft.trim() ? 0.6 : 1
          }}
        >
          {saving ? <RefreshCw size={14} className="spin" /> : <Send size={14} />}
          Agregar
        </button>
      </form>

      {error && (
        <div style={{ marginTop: '8px', fontSize: '0.75rem', fontWeight: 600, color: '#dc2626' }}>
          {error}
        </div>
      )}

      <div style={{ marginTop: '10px' }}>
        {loading ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            <RefreshCw size={12} className="spin" /> Cargando historial...
          </div>
        ) : notes.length === 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            <MessageSquare size={12} /> Sin notas todavía.
          </div>
        ) : (
          notes.map(note => (
            <div
              key={note.id}
              style={{
                padding: '8px 0',
                borderTop: '1px solid var(--border-color)'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                <span>{note.user_name || 'Usuario GLPI'}</span>
                <span>{formatDate(note.date)}</span>
              </div>
              <div style={{ marginTop: '3px', fontSize: '0.82rem', color: 'var(--text-main)', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                {note.content}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
