import React, { useEffect, useRef, useState } from 'react';
import type { GLPISession } from '../types/glpi';
import { GLPIService } from '../services/glpiService';
import { docIdOf } from '../services/noteHtml';
import { DocumentViewer } from './DocumentViewer';
import type { ViewableDocument } from './DocumentViewer';

interface NoteContentProps {
  session: GLPISession;
  html?: string; // ya sanitizado
  text: string; // respaldo en texto plano
}

// Cuerpo de un comentario con su formato. Las imágenes y archivos de GLPI se descargan con la
// sesión (no se puede usar su URL directo) y se abren dentro de la app.
export const NoteContent: React.FC<NoteContentProps> = ({ session, html, text }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [viewing, setViewing] = useState<ViewableDocument | null>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root || !html) return;
    root.innerHTML = html;
    const urls: string[] = [];
    let cancelled = false;

    root.querySelectorAll('a[href]').forEach(a => {
      const docId = docIdOf(a.getAttribute('href'));
      if (docId) {
        // Sin la URL de GLPI a la vista: se abre en el visor de la app
        a.setAttribute('data-doc-id', String(docId));
        a.setAttribute('href', '#');
      } else {
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener noreferrer');
      }
    });
    root.querySelectorAll('img').forEach(img => {
      const docId = docIdOf(img.getAttribute('src'));
      img.setAttribute('loading', 'lazy');
      if (!docId) return;
      img.setAttribute('data-doc-id', String(docId));
      img.removeAttribute('src');
      GLPIService.getDocumentBlob(session, docId)
        .then(blob => {
          if (cancelled) return;
          const url = URL.createObjectURL(blob);
          urls.push(url);
          img.setAttribute('src', url);
        })
        .catch(() => { if (!cancelled) img.setAttribute('alt', `${img.getAttribute('alt') || 'Imagen'} (no disponible)`); });
    });
    return () => { cancelled = true; urls.forEach(u => URL.revokeObjectURL(u)); };
  }, [html, session]);

  const onClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = (e.target as HTMLElement).closest('[data-doc-id]');
    if (!el) return;
    e.preventDefault();
    const name = el.tagName === 'IMG' ? el.getAttribute('alt') || 'Imagen' : el.textContent || 'Documento';
    setViewing({ id: Number(el.getAttribute('data-doc-id')), name, filename: name, mime: el.tagName === 'IMG' ? 'image/jpeg' : undefined });
  };

  return (
    <>
      {html
        ? <div ref={ref} className="note-content" onClick={onClick} />
        : <div className="note-content" style={{ whiteSpace: 'pre-wrap' }}>{text}</div>}
      {viewing && <DocumentViewer session={session} doc={viewing} onClose={() => setViewing(null)} />}
    </>
  );
};
