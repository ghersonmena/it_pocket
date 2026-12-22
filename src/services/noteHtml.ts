import DOMPurify from 'dompurify';

// Comentarios (Notepad) con formato: GLPI los guarda como HTML, a veces con las etiquetas
// escapadas ("&lt;p&gt;"). Aquí se decodifican y se limpian (sin scripts, eventos ni formularios)
// para mostrarlos con su formato, y se arman los adjuntos que se insertan en el comentario.

const decodeEntities = (value: string): string => {
  if (!/&(lt|#60);[a-z/!]/i.test(value)) return value;
  const textarea = document.createElement('textarea');
  textarea.innerHTML = value;
  return textarea.value;
};

const SANITIZE = {
  FORBID_TAGS: ['style', 'script', 'form', 'input', 'button', 'textarea', 'select', 'iframe', 'object', 'embed', 'link', 'meta', 'base'],
  FORBID_ATTR: ['id', 'class'],
  ADD_ATTR: ['target']
};

/** HTML de GLPI → HTML seguro para mostrar. */
export const sanitizeNoteHtml = (raw: string): string => (raw ? DOMPurify.sanitize(decodeEntities(raw), SANITIZE) : '');

/** Documento de GLPI al que apunta un enlace o imagen (front/document.send.php?docid=N). */
export const docIdOf = (url: string | null): number => Number(/[?&]docid=(\d+)/.exec(url || '')?.[1]) || 0;

// Ruta del documento relativa a la raíz de GLPI, como la guarda GLPI en sus textos enriquecidos
const docPath = (baseUrl: string, docId: number) => {
  let root = '';
  try { root = new URL(baseUrl).pathname.replace(/\/+$/, ''); } catch { /* demo */ }
  return `${root}/front/document.send.php?docid=${docId}`;
};

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** HTML de los adjuntos que van al final del comentario: imágenes visibles y archivos como enlace. */
export const attachmentsHtml = (baseUrl: string, files: { id: number; name: string; isImage: boolean }[]): string =>
  files.map(f => f.isImage
    ? `<p><img src="${docPath(baseUrl, f.id)}" alt="${escape(f.name)}" /></p>`
    : `<p>📎 <a href="${docPath(baseUrl, f.id)}">${escape(f.name)}</a></p>`
  ).join('');

/** ¿El HTML tiene texto o imágenes? (para no mandar comentarios vacíos) */
export const htmlHasContent = (html: string): boolean => {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return !!(doc.body.textContent || '').trim() || !!doc.querySelector('img');
};
