import React, { useEffect, useRef, useState } from 'react';
import { Bold, Italic, Underline, Strikethrough, List, ListOrdered, Link2, RemoveFormatting, Camera, Paperclip, X, FileText, Heading } from 'lucide-react';

export interface NoteAttachment {
  key: string;
  file: File;
  preview?: string; // object URL de las imágenes
}

interface RichNoteEditorProps {
  placeholder: string;
  disabled?: boolean;
  attachments: NoteAttachment[];
  onAttachmentsChange: (list: NoteAttachment[]) => void;
  onChange: (html: string, text: string) => void;
}

const TOOLS: { cmd: string; icon: React.ReactNode; label: string; arg?: string }[] = [
  { cmd: 'bold', icon: <Bold size={15} />, label: 'Negrita' },
  { cmd: 'italic', icon: <Italic size={15} />, label: 'Cursiva' },
  { cmd: 'underline', icon: <Underline size={15} />, label: 'Subrayado' },
  { cmd: 'strikeThrough', icon: <Strikethrough size={15} />, label: 'Tachado' },
  { cmd: 'formatBlock', icon: <Heading size={15} />, label: 'Título', arg: 'h4' },
  { cmd: 'insertUnorderedList', icon: <List size={15} />, label: 'Lista con viñetas' },
  { cmd: 'insertOrderedList', icon: <ListOrdered size={15} />, label: 'Lista numerada' },
  { cmd: 'createLink', icon: <Link2 size={15} />, label: 'Enlace' },
  { cmd: 'removeFormat', icon: <RemoveFormatting size={15} />, label: 'Quitar formato' }
];

let attachmentSeq = 0;

// Caja para escribir un comentario con formato (negritas, listas, enlaces...) y adjuntar fotos
// o archivos. El HTML que produce se sanitiza antes de mandarlo a GLPI.
export const RichNoteEditor: React.FC<RichNoteEditorProps> = ({ placeholder, disabled, attachments, onAttachmentsChange, onChange }) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [active, setActive] = useState<Record<string, boolean>>({});
  const [empty, setEmpty] = useState<boolean>(true);
  const [linking, setLinking] = useState<{ url: string; range: Range | null } | null>(null);

  const emit = () => {
    const el = editorRef.current;
    if (!el) return;
    const text = (el.innerText || '').trim();
    setEmpty(!text);
    onChange(text ? el.innerHTML : '', text);
  };

  // Qué botones están activos donde está el cursor
  const refreshActive = () => {
    const next: Record<string, boolean> = {};
    ['bold', 'italic', 'underline', 'strikeThrough', 'insertUnorderedList', 'insertOrderedList'].forEach(c => {
      try { next[c] = document.queryCommandState(c); } catch { next[c] = false; }
    });
    setActive(next);
  };
  useEffect(() => {
    document.addEventListener('selectionchange', refreshActive);
    return () => document.removeEventListener('selectionchange', refreshActive);
  }, []);

  const run = (cmd: string, arg?: string) => {
    editorRef.current?.focus();
    if (cmd === 'createLink') {
      const sel = window.getSelection();
      setLinking({ url: 'https://', range: sel && sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null });
      return;
    }
    if (cmd === 'formatBlock') {
      const current = (document.queryCommandValue('formatBlock') || '').toLowerCase();
      document.execCommand('formatBlock', false, current === 'h4' ? 'p' : arg);
    } else {
      document.execCommand(cmd, false, arg);
    }
    refreshActive();
    emit();
  };

  const applyLink = () => {
    if (!linking) return;
    const url = linking.url.trim();
    const el = editorRef.current;
    if (el && /^https?:\/\/\S+\.\S+/i.test(url)) {
      el.focus();
      const sel = window.getSelection();
      if (sel && linking.range) { sel.removeAllRanges(); sel.addRange(linking.range); }
      if (sel && !sel.isCollapsed) document.execCommand('createLink', false, url);
      else document.execCommand('insertHTML', false, `<a href="${url.replace(/"/g, '%22')}">${url.replace(/</g, '&lt;')}</a>&nbsp;`);
      emit();
    }
    setLinking(null);
  };

  const addFiles = (files: FileList | File[] | null) => {
    if (!files || !files.length) return;
    const list = Array.from(files).map(file => ({
      key: `att-${++attachmentSeq}`,
      file,
      preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined
    }));
    onAttachmentsChange([...attachments, ...list]);
  };
  const removeAttachment = (key: string) => {
    const found = attachments.find(a => a.key === key);
    if (found?.preview) URL.revokeObjectURL(found.preview);
    onAttachmentsChange(attachments.filter(a => a.key !== key));
  };

  // Pegar: las imágenes del portapapeles se adjuntan; el texto se pega sin estilos raros
  const onPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const images = Array.from(e.clipboardData.files || []).filter(f => f.type.startsWith('image/'));
    if (images.length) {
      e.preventDefault();
      addFiles(images);
      return;
    }
    const text = e.clipboardData.getData('text/plain');
    if (text) {
      e.preventDefault();
      document.execCommand('insertText', false, text);
    }
  };

  const toolBtn = (on: boolean): React.CSSProperties => ({
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 30, height: 28, padding: 0, flexShrink: 0,
    border: `1px solid ${on ? 'var(--primary)' : 'transparent'}`, borderRadius: '6px', cursor: disabled ? 'not-allowed' : 'pointer',
    background: on ? 'rgba(245, 165, 36, 0.16)' : 'transparent', color: on ? 'var(--primary)' : 'var(--text-muted)'
  });

  return (
    <div style={{ flex: 1, minWidth: 0, border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', background: 'var(--bg-main)', overflow: 'hidden' }}>
      {/* Herramientas de escritura */}
      <div role="toolbar" aria-label="Formato del comentario" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '1px', padding: '3px 4px', borderBottom: '1px solid var(--border-color)', background: 'var(--card-bg)' }}>
        {TOOLS.map(t => (
          <button
            key={t.cmd}
            type="button"
            title={t.label}
            aria-label={t.label}
            aria-pressed={!!active[t.cmd]}
            disabled={disabled}
            onMouseDown={e => e.preventDefault()} // no perder la selección del texto
            onClick={() => run(t.cmd, t.arg)}
            style={toolBtn(!!active[t.cmd])}
          >
            {t.icon}
          </button>
        ))}
        <span style={{ width: 1, height: 18, background: 'var(--border-color)', margin: '0 3px' }} />
        <button type="button" title="Adjuntar foto" aria-label="Adjuntar foto" disabled={disabled} onClick={() => photoRef.current?.click()} style={toolBtn(false)}><Camera size={15} /></button>
        <button type="button" title="Adjuntar archivo" aria-label="Adjuntar archivo" disabled={disabled} onClick={() => fileRef.current?.click()} style={toolBtn(false)}><Paperclip size={15} /></button>
        <input ref={photoRef} type="file" accept="image/*" multiple hidden onChange={e => { addFiles(e.target.files); e.target.value = ''; }} />
        <input ref={fileRef} type="file" multiple hidden onChange={e => { addFiles(e.target.files); e.target.value = ''; }} />
      </div>

      {linking && (
        <div style={{ display: 'flex', gap: '6px', padding: '6px', borderBottom: '1px solid var(--border-color)', background: 'var(--card-bg)' }}>
          <input
            autoFocus
            type="url"
            value={linking.url}
            onChange={e => setLinking({ ...linking, url: e.target.value })}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); applyLink(); } if (e.key === 'Escape') setLinking(null); }}
            aria-label="Dirección del enlace"
            className="form-input"
            style={{ flex: 1, minWidth: 0, padding: '5px 8px', fontSize: '0.78rem' }}
          />
          <button type="button" onClick={applyLink} style={{ ...toolBtn(true), width: 'auto', padding: '0 10px', fontSize: '0.74rem', fontWeight: 700 }}>Poner</button>
          <button type="button" onClick={() => setLinking(null)} aria-label="Cancelar enlace" style={toolBtn(false)}><X size={14} /></button>
        </div>
      )}

      <div style={{ position: 'relative' }}>
        {empty && (
          <div aria-hidden="true" style={{ position: 'absolute', left: 10, top: 8, right: 10, fontSize: '0.82rem', color: 'var(--text-muted)', pointerEvents: 'none' }}>{placeholder}</div>
        )}
        <div
          ref={editorRef}
          contentEditable={!disabled}
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label={placeholder}
          className="note-content note-editor"
          onInput={emit}
          onPaste={onPaste}
          onKeyUp={refreshActive}
          onMouseUp={refreshActive}
          style={{ minHeight: '56px', maxHeight: '260px', overflowY: 'auto', padding: '8px 10px', outline: 'none' }}
        />
      </div>

      {attachments.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', padding: '6px', borderTop: '1px solid var(--border-color)' }}>
          {attachments.map(a => (
            <div key={a.key} style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: '6px', maxWidth: '100%', padding: a.preview ? 0 : '6px 26px 6px 8px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--card-bg)', overflow: 'hidden' }}>
              {a.preview
                ? <img src={a.preview} alt={a.file.name} style={{ width: 64, height: 64, objectFit: 'cover', display: 'block' }} />
                : <><FileText size={15} color="var(--primary)" style={{ flexShrink: 0 }} /><span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-main)', overflowWrap: 'anywhere' }}>{a.file.name}</span></>}
              <button
                type="button"
                onClick={() => removeAttachment(a.key)}
                disabled={disabled}
                aria-label={`Quitar ${a.file.name}`}
                style={{ position: 'absolute', top: 3, right: 3, display: 'inline-flex', padding: 2, border: 'none', borderRadius: '50%', background: 'rgba(15, 23, 42, 0.7)', color: '#fff', cursor: 'pointer' }}
              >
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
