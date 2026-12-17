import React, { useEffect, useState } from 'react';
import { Boxes, Hash } from 'lucide-react';
import type { GLPISession, TaskSystemFields } from '../types/glpi';
import { GLPIService } from '../services/glpiService';
import { AssetService } from '../services/assetService';
import { SearchSelect } from './SearchSelect';

interface TaskSystemInputsProps {
  session: GLPISession;
  value: TaskSystemFields;
  onChange: (value: TaskSystemFields) => void;
  disabled?: boolean;
}

// Campos del bloque "Sistema" de una tarea (plugin Campos adicionales): Software, Módulo y
// Usuario que solicita. Se usan al crear la tarea y al editarla.
export const TaskSystemInputs: React.FC<TaskSystemInputsProps> = ({ session, value, onChange, disabled }) => {
  const [users, setUsers] = useState<{ id: number; label: string }[]>([]);
  const [loadingUsers, setLoadingUsers] = useState<boolean>(true);

  useEffect(() => {
    let cancelled = false;
    // Activos e inactivos: quien solicita muchas veces no tiene cuenta para entrar a GLPI.
    AssetService.getUserOptions(session)
      .then(list => { if (!cancelled) setUsers(list); })
      .catch(() => { /* sin usuarios: el selector queda vacío */ })
      .finally(() => { if (!cancelled) setLoadingUsers(false); });
    return () => { cancelled = true; };
  }, [session]);

  return (
    <>
      <div className="form-group">
        <label className="form-label" htmlFor="task-key">Clave de tarea</label>
        <div className="input-wrapper">
          <span className="input-icon" style={{ display: 'flex' }}><Hash size={18} /></span>
          <input
            id="task-key"
            className="form-input"
            value={value.key}
            onChange={e => onChange({ ...value, key: e.target.value })}
            placeholder="Ej. CC-00"
            disabled={disabled}
          />
        </div>
      </div>
      <div className="form-group">
        <label className="form-label">Software</label>
        <SearchSelect
          label="Software"
          value={value.softwareId}
          selectedLabel={value.softwareName}
          options={[]}
          onSearch={text => GLPIService.searchSoftware(session, text)}
          disabled={disabled}
          placeholder="Sin software"
          onChange={(id, label) => onChange({ ...value, softwareId: id, softwareName: label })}
        />
      </div>
      <div className="form-group">
        <label className="form-label" htmlFor="task-module">Módulo</label>
        <div className="input-wrapper">
          <span className="input-icon" style={{ display: 'flex' }}><Boxes size={18} /></span>
          <input
            id="task-module"
            className="form-input"
            value={value.module}
            onChange={e => onChange({ ...value, module: e.target.value })}
            placeholder="Ej. Control de Garantías"
            disabled={disabled}
          />
        </div>
      </div>
      <div className="form-group" style={{ marginBottom: 0 }}>
        <label className="form-label">Usuario que solicita</label>
        <SearchSelect
          label="Usuario que solicita"
          value={value.requesterId}
          selectedLabel={value.requesterName}
          options={users}
          loading={loadingUsers}
          disabled={disabled}
          placeholder="Sin usuario"
          onChange={(id, label) => onChange({ ...value, requesterId: id, requesterName: label })}
        />
      </div>
    </>
  );
};
