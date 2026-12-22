import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Briefcase, MapPin, FileText, Globe, MessageSquare, Mail, Pencil, Phone, Plus, RefreshCw, Search, Smartphone, Truck, User as UserIcon, UserPlus, X } from 'lucide-react';
import type { GLPISession } from '../types/glpi';
import { GLPIService } from '../services/glpiService';
import { ItemDocuments } from './ItemDocuments';
import type { ContactForm, SupplierContact, SupplierForm, SupplierWithContacts } from '../services/glpiService';

type Editing =
  | { kind: 'supplier'; supplier?: SupplierWithContacts }
  | { kind: 'contact'; supplier: SupplierWithContacts; contact?: SupplierContact };

const EMPTY_SUPPLIER = { name: '', phone: '', email: '', website: '', address: '', town: '', state: '', postcode: '', country: '', comment: '', active: '1' };
const EMPTY_CONTACT: ContactForm = { firstname: '', lastname: '', title: '', phone: '', phone2: '', mobile: '', email: '', comment: '' };

// Proveedores de GLPI con sus contactos: consultar, crear y editar
export const SuppliersScreen: React.FC<{ session: GLPISession }> = ({ session }) => {
  const [list, setList] = useState<SupplierWithContacts[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Editing | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [openDocs, setOpenDocs] = useState<Record<number, boolean>>({});

  const load = useCallback(() => GLPIService.getSupplierContacts(session)
    .then(r => { setList(r); setError(null); })
    .catch(err => setError(err.message || 'No se pudieron cargar los proveedores.')), [session]);

  useEffect(() => {
    let cancelled = false;
    GLPIService.getSupplierContacts(session)
      .then(r => { if (!cancelled) setList(r); })
      .catch(err => { if (!cancelled) setError(err.message || 'No se pudieron cargar los proveedores.'); });
    return () => { cancelled = true; };
  }, [session]);

  const saved = async (msg: string) => {
    setEditing(null);
    await load();
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const norm = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const q = norm(search.trim());
  const shown = (list || []).filter(s => !q || norm(`${s.name} ${s.email} ${s.phone} ${s.town} ${s.state} ${s.contacts.map(c => `${c.name} ${c.title} ${c.email} ${c.phone} ${c.phone2} ${c.mobile}`).join(' ')}`).includes(q));

  // Botón que abre la app de teléfono con el número ya marcado (tel:, solo dígitos y +)
  const callButtons = (phones: [string, string][]) => {
    const list = phones.filter(([, n]) => n.trim());
    if (!list.length) return null;
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', margin: '4px 0 2px' }}>
        {list.map(([label, number]) => (
          <a
            key={label}
            href={`tel:${number.replace(/[^\d+]/g, '')}`}
            aria-label={`Llamar a ${number}`}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 12px', borderRadius: '999px',
              background: 'rgba(16, 185, 129, 0.12)', border: '1px solid rgba(16, 185, 129, 0.35)', color: '#059669',
              fontSize: '0.78rem', fontWeight: 700, textDecoration: 'none', whiteSpace: 'nowrap'
            }}
          >
            {label === 'Móvil' ? <Smartphone size={14} /> : <Phone size={14} />}
            <span>{label}</span>
            <span style={{ fontWeight: 600, opacity: 0.85 }}>{number}</span>
          </a>
        ))}
      </div>
    );
  };

  const line = (icon: React.ReactNode, text: string, href?: string) => text ? (
    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', color: 'var(--text-muted)', overflowWrap: 'anywhere' }}>
      {icon}{href ? <a href={href} style={{ color: 'var(--primary)', fontWeight: 600 }}>{text}</a> : <span>{text}</span>}
    </div>
  ) : null;

  const smallBtn: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '5px 9px', fontSize: '0.74rem', fontWeight: 700,
    border: '1px solid var(--border-color)', borderRadius: '8px', background: 'var(--card-bg)', color: 'var(--text-muted)', cursor: 'pointer', fontFamily: 'inherit'
  };

  return (
    <div className="animate-fade-in">
      <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
        <div className="input-wrapper" style={{ flex: 1, minWidth: 0 }}>
          <span className="input-icon" style={{ display: 'flex' }}><Search size={16} /></span>
          <input className="form-input" value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar proveedor o contacto" aria-label="Buscar proveedor o contacto" />
        </div>
        <button
          type="button"
          onClick={() => setEditing({ kind: 'supplier' })}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '0 14px', flexShrink: 0, border: 'none', borderRadius: '10px', background: 'var(--primary-gradient)', color: 'var(--on-primary)', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer', fontFamily: 'inherit' }}
        >
          <Plus size={16} /> Nuevo
        </button>
      </div>

      {toast && (
        <div className="card" style={{ marginBottom: '10px', fontSize: '0.82rem', fontWeight: 600, color: '#059669' }}>{toast}</div>
      )}

      {error ? (
        <div className="card" style={{ color: '#dc2626', fontSize: '0.85rem' }}>{error}</div>
      ) : !list ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '16px', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          <RefreshCw size={16} className="spin" /> Cargando proveedores de GLPI...
        </div>
      ) : shown.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>No hay proveedores que coincidan.</div>
      ) : (
        <div className="card-grid card-grid--equal">
          {shown.map(s => (
            <div key={s.id} className="card" style={{ marginBottom: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                <Truck size={18} color="var(--primary)" style={{ flexShrink: 0 }} />
                <span style={{ flex: 1, minWidth: 0, fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-main)', overflowWrap: 'anywhere' }}>
                  {s.name}
                  {!s.active && (
                    <span title="No aparece para asignar en tareas. Actívalo en Editar." style={{ marginLeft: '6px', fontSize: '0.62rem', fontWeight: 800, padding: '2px 6px', borderRadius: '6px', verticalAlign: 'middle', color: '#b45309', background: 'rgba(245, 158, 11, 0.14)', border: '1px solid rgba(245, 158, 11, 0.4)' }}>
                      Inactivo
                    </span>
                  )}
                </span>
                <button type="button" style={smallBtn} onClick={() => setEditing({ kind: 'supplier', supplier: s })} aria-label={`Editar ${s.name}`}>
                  <Pencil size={13} /> Editar
                </button>
              </div>
              <div style={{ display: 'grid', gap: '3px', marginBottom: '10px' }}>
                {callButtons([['Llamar', s.phone]])}
                {line(<Mail size={13} />, s.email, s.email ? `mailto:${s.email}` : undefined)}
                {line(<Globe size={13} />, s.website)}
                {line(<MapPin size={13} />, [s.address, [s.postcode, s.town].filter(Boolean).join(' '), s.state, s.country].filter(Boolean).join(', '))}
                {s.comment && (
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', fontSize: '0.76rem', color: 'var(--text-muted)', whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>
                    <MessageSquare size={13} style={{ flexShrink: 0, marginTop: '2px' }} /><span>{s.comment}</span>
                  </div>
                )}
              </div>
              <button
                type="button"
                style={{ ...smallBtn, marginBottom: '10px', color: openDocs[s.id] ? 'var(--primary)' : 'var(--text-muted)' }}
                onClick={() => setOpenDocs(o => ({ ...o, [s.id]: !o[s.id] }))}
                aria-expanded={!!openDocs[s.id]}
              >
                <FileText size={13} /> {openDocs[s.id] ? 'Ocultar documentos' : 'Documentos'}
              </button>
              {openDocs[s.id] && (
                <div style={{ marginBottom: '10px' }}>
                  <ItemDocuments session={session} itemtype="Supplier" itemId={s.id} itemName={s.name} />
                </div>
              )}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '6px' }}>
                <span style={{ fontSize: '0.7rem', fontWeight: 800, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                  Contactos ({s.contacts.length})
                </span>
                <button type="button" style={{ ...smallBtn, color: 'var(--primary)' }} onClick={() => setEditing({ kind: 'contact', supplier: s })}>
                  <UserPlus size={13} /> Agregar contacto
                </button>
              </div>
              {s.contacts.length === 0 ? (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>Sin contactos registrados en GLPI</div>
              ) : (
                <div style={{ display: 'grid', gap: '8px' }}>
                  {s.contacts.map(c => (
                    <div key={c.id} style={{ padding: '8px 10px', background: 'var(--bg-main)', borderRadius: '8px', display: 'grid', gap: '3px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-main)' }}>
                        <UserIcon size={14} style={{ flexShrink: 0 }} />
                        <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{c.name}</span>
                        <button
                          type="button"
                          onClick={() => setEditing({ kind: 'contact', supplier: s, contact: c })}
                          aria-label={`Editar ${c.name}`}
                          title="Editar contacto"
                          style={{ display: 'inline-flex', padding: '4px', border: 'none', background: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                        >
                          <Pencil size={13} />
                        </button>
                      </div>
                      {line(<Briefcase size={13} />, c.title)}
                      {callButtons([['Tel. 1', c.phone], ['Tel. 2', c.phone2], ['Móvil', c.mobile]])}
                      {line(<Mail size={13} />, c.email, c.email ? `mailto:${c.email}` : undefined)}
                      {c.comment && (
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', fontSize: '0.76rem', color: 'var(--text-muted)', whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>
                          <MessageSquare size={13} style={{ flexShrink: 0, marginTop: '2px' }} /><span>{c.comment}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {editing?.kind === 'supplier' && (
        <FormSheet
          title={editing.supplier ? 'Editar proveedor' : 'Nuevo proveedor'}
          subtitle={editing.supplier?.name}
          fields={[
            { key: 'name', label: 'Nombre', required: true, placeholder: 'Ej. HITECHS' },
            { key: 'active', label: 'Activo', type: 'switch', placeholder: 'Solo los proveedores activos se pueden poner como responsables de una tarea.' },
            { key: 'phone', label: 'Teléfono', type: 'tel' },
            { key: 'email', label: 'Correo', type: 'email' },
            { key: 'website', label: 'Sitio web', placeholder: 'https://...' },
            { key: 'address', label: 'Dirección', type: 'textarea' },
            { key: 'town', label: 'Ciudad' },
            { key: 'state', label: 'Estado' },
            { key: 'postcode', label: 'Código postal' },
            { key: 'country', label: 'País' },
            { key: 'comment', label: 'Comentarios', type: 'textarea' }
          ]}
          initial={editing.supplier ? (({ id: _id, contacts: _c, active, ...form }) => ({ ...form, active: active ? '1' : '0' }))(editing.supplier) : EMPTY_SUPPLIER}
          onClose={() => setEditing(null)}
          onSave={async values => {
            const form = { ...(values as unknown as SupplierForm), active: values.active === '1' };
            if (editing.supplier) {
              await GLPIService.updateSupplier(session, editing.supplier.id, form);
              await saved(`"${form.name.trim()}" se guardó en GLPI.`);
            } else {
              await GLPIService.createSupplier(session, form);
              await saved(`Proveedor "${form.name.trim()}" creado en GLPI.`);
            }
          }}
        />
      )}

      {editing?.kind === 'contact' && (
        <FormSheet
          title={editing.contact ? 'Editar contacto' : 'Nuevo contacto'}
          subtitle={editing.supplier.name}
          fields={[
            { key: 'firstname', label: 'Nombre', placeholder: 'Ej. Zully Janeth' },
            { key: 'lastname', label: 'Apellidos', required: true, placeholder: 'Ej. Altamirano Rangel' },
            { key: 'title', label: 'Puesto', placeholder: 'Ej. Ejecutivo de cuenta' },
            { key: 'phone', label: 'Teléfono 1', type: 'tel' },
            { key: 'phone2', label: 'Teléfono 2', type: 'tel' },
            { key: 'mobile', label: 'Teléfono móvil', type: 'tel' },
            { key: 'email', label: 'Correo', type: 'email' },
            { key: 'comment', label: 'Comentarios', type: 'textarea' }
          ]}
          initial={editing.contact ? {
            firstname: editing.contact.firstname, lastname: editing.contact.lastname, title: editing.contact.title, phone: editing.contact.phone,
            phone2: editing.contact.phone2, mobile: editing.contact.mobile, email: editing.contact.email, comment: editing.contact.comment
          } : EMPTY_CONTACT}
          onClose={() => setEditing(null)}
          onSave={async values => {
            const form = values as unknown as ContactForm;
            const name = [form.firstname, form.lastname].map(v => v.trim()).filter(Boolean).join(' ');
            if (editing.contact) {
              await GLPIService.updateContact(session, editing.contact.id, form);
              await saved(`"${name}" se guardó en GLPI.`);
            } else {
              await GLPIService.addSupplierContact(session, editing.supplier.id, form);
              await saved(`Contacto "${name}" agregado a ${editing.supplier.name}.`);
            }
          }}
        />
      )}
    </div>
  );
};

interface FieldDef { key: string; label: string; required?: boolean; type?: string; placeholder?: string }

// Ventana centrada con un formulario sencillo de texto
const FormSheet: React.FC<{
  title: string;
  subtitle?: string;
  fields: FieldDef[];
  initial: object;
  onSave: (values: Record<string, string>) => Promise<void>;
  onClose: () => void;
}> = ({ title, subtitle, fields, initial, onSave, onClose }) => {
  const [values, setValues] = useState<Record<string, string>>({ ...(initial as Record<string, string>) });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const missing = fields.find(f => f.required && !values[f.key]?.trim());

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (missing || saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSave(values);
    } catch (err: any) {
      setError(err.message || 'No se pudo guardar en GLPI.');
      setSaving(false);
    }
  };

  return createPortal(
    <div onClick={saving ? undefined : onClose} style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', background: 'rgba(15, 23, 42, 0.5)' }}>
      <form
        onClick={e => e.stopPropagation()}
        onSubmit={submit}
        style={{
          width: '100%', maxWidth: '480px', maxHeight: '90dvh', overflowY: 'auto', background: 'var(--card-bg)',
          borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-lg)', padding: '16px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px', marginBottom: '12px' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-main)' }}>{title}</div>
            {subtitle && <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>{subtitle}</div>}
          </div>
          <button type="button" onClick={onClose} disabled={saving} aria-label="Cerrar" style={{ background: 'var(--bg-main)', border: 'none', borderRadius: '50%', padding: '6px', color: 'var(--text-muted)', cursor: 'pointer' }}>
            <X size={18} />
          </button>
        </div>
        {fields.map(f => (
          <div key={f.key} className="form-group">
            <label className="form-label" htmlFor={`fs-${f.key}`}>{f.label}{f.required ? ' *' : ''}</label>
            {f.type === 'switch' ? (
              <button
                type="button"
                id={`fs-${f.key}`}
                role="switch"
                aria-checked={values[f.key] === '1'}
                disabled={saving}
                onClick={() => setValues(v => ({ ...v, [f.key]: v[f.key] === '1' ? '0' : '1' }))}
                style={{ display: 'flex', alignItems: 'center', gap: '10px', width: '100%', padding: '8px 10px', borderRadius: '10px', border: '1px solid var(--border-color)', background: 'var(--bg-main)', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}
              >
                <span style={{ position: 'relative', width: '36px', height: '20px', flexShrink: 0, borderRadius: '999px', background: values[f.key] === '1' ? '#059669' : 'var(--border-color)', transition: 'background 0.15s' }}>
                  <span style={{ position: 'absolute', top: '2px', left: values[f.key] === '1' ? '18px' : '2px', width: '16px', height: '16px', borderRadius: '50%', background: '#fff', transition: 'left 0.15s' }} />
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-main)' }}>{values[f.key] === '1' ? 'Sí' : 'No'}</span>
                  {f.placeholder && <span style={{ display: 'block', fontSize: '0.7rem', color: 'var(--text-muted)' }}>{f.placeholder}</span>}
                </span>
              </button>
            ) : f.type === 'textarea' ? (
              <textarea
                id={`fs-${f.key}`}
                className="form-input"
                rows={3}
                value={values[f.key] || ''}
                placeholder={f.placeholder}
                onChange={e => setValues(v => ({ ...v, [f.key]: e.target.value }))}
                disabled={saving}
                style={{ paddingLeft: '12px', resize: 'vertical', fontFamily: 'inherit' }}
              />
            ) : (
              <input
                id={`fs-${f.key}`}
                className="form-input"
                type={f.type || 'text'}
                value={values[f.key] || ''}
                placeholder={f.placeholder}
                onChange={e => setValues(v => ({ ...v, [f.key]: e.target.value }))}
                disabled={saving}
                style={{ paddingLeft: '12px' }}
              />
            )}
          </div>
        ))}
        {error && <div style={{ marginBottom: '10px', fontSize: '0.78rem', fontWeight: 600, color: '#dc2626' }}>{error}</div>}
        <button
          type="submit"
          disabled={!!missing || saving}
          style={{
            width: '100%', padding: '11px', borderRadius: '10px', border: 'none', fontWeight: 700, fontSize: '0.88rem', fontFamily: 'inherit',
            background: 'var(--primary-gradient)', color: 'var(--on-primary)', cursor: missing || saving ? 'not-allowed' : 'pointer', opacity: missing || saving ? 0.6 : 1,
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
          }}
        >
          {saving && <RefreshCw size={15} className="spin" />} {saving ? 'Guardando en GLPI...' : 'Guardar'}
        </button>
      </form>
    </div>,
    document.body
  );
};
