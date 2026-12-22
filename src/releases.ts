// Novedades que ve el usuario al entrar después de una actualización. La primera es la versión
// actual (la de package.json): cada versión nueva agrega aquí sus notas, en lenguaje sencillo.
export interface Release {
  version: string;
  date: string; // AAAA-MM-DD
  notes: string[];
}

export const RELEASES: Release[] = [
  {
    version: '1.9.18',
    date: '2026-12-22',
    notes: [
      'Las tareas con subtareas muestran cuántas están cerradas: "# de # tareas completadas", en el árbol del proyecto y en el detalle de la tarea'
    ]
  },
  {
    version: '1.9.17',
    date: '2026-12-22',
    notes: [
      'Proveedores: los que se creaban desde la app quedaban inactivos en GLPI y no aparecían para asignarlos en las tareas; ahora se crean activos',
      'Interruptor "Activo" al editar un proveedor y etiqueta "Inactivo" en su tarjeta, para activarlos sin entrar a GLPI'
    ]
  },
  {
    version: '1.9.16',
    date: '2026-12-22',
    notes: [
      'Comentarios (notas) de proyectos, tareas y activos: se ven con su formato HTML tal como los guarda GLPI (negritas, listas, enlaces, imágenes), de forma segura',
      'Al escribir un comentario hay herramientas de escritura: negrita, cursiva, subrayado, tachado, título, listas, enlaces y quitar formato',
      'Se pueden adjuntar fotos y archivos al comentario (también pegar imágenes): se suben a GLPI ligados al elemento y quedan dentro del comentario; al tocarlos se abren en la app'
    ]
  },
  {
    version: '1.9.15',
    date: '2026-12-21',
    notes: [
      'Gantt: botón "Editar fechas" para cambiar las fechas previstas de los hitos arrastrando su barra (o sus orillas para el inicio y el fin) y para ponerle fecha a un hito que no tiene tocando su fila',
      'Fuera de ese modo no se puede mover nada, y al guardar se pide confirmar mostrando cada cambio (antes y ahora) para no mover fechas sin querer',
      'Si te equivocas de hito se deshace solo ese cambio con doble clic (o doble toque) en su barra, con la ✕ de la lista de cambios pendientes o con "No cambiar" al confirmar, sin perder los demás'
    ]
  },
  {
    version: '1.9.14',
    date: '2026-12-21',
    notes: [
      'Gantt: al pasar el mouse sobre el nombre de una tarea (o dejar el dedo presionado en el teléfono) se ve el nombre completo con su avance y fechas previstas',
      'Calendario de la tarea: cada día marca cuántas otras tareas del proyecto caen ahí y al tocarlo se listan, para elegir fechas sin encimar actividades',
      'Proyecto: nueva vista Calendario junto a Árbol, Gantt y Kanban, con las tareas de cada día (respeta los filtros)'
    ]
  },
  {
    version: '1.9.13',
    date: '2026-12-21',
    notes: [
      'Hitos: las fechas previstas también se fijan desde el calendario de la tarea, tocando el día de inicio y el de fin (y ajustando la hora), sin entrar a Editar'
    ]
  },
  {
    version: '1.9.12',
    date: '2026-12-21',
    notes: [
      'Tareas: "Tarea con Bloqueo" para marcar las que tienen un stopper, desde las Notas (seguimiento) de la tarea sin tener que editarla; queda una nota con el motivo y se ve en rojo en el árbol y en el detalle',
      'Proyecto: aviso con cuántas tareas tienen bloqueo, que al tocarlo las muestra; en los filtros se pueden ver solo las tareas con bloqueo o solo las que no tienen'
    ]
  },
  {
    version: '1.9.11',
    date: '2026-12-21',
    notes: [
      'Hitos con inicio y fin previstos (editables) e inicio y fin reales, que se marcan con los botones Iniciar hito y Concluir hito',
      'Calendario en el detalle de cada tarea con sus fechas de inicio y fin previstas y reales',
      'Filtro "Sin fechas ni inicio" para encontrar los hitos que aún no tienen fechas previstas ni se han iniciado',
      'Gantt y árbol muestran el tramo previsto y el real de cada hito, y el retraso contra su fin previsto'
    ]
  },
  {
    version: '1.9.10',
    date: '2026-12-21',
    notes: [
      'Gantt: nueva fila del proyecto y marcas de fin previsto (ámbar) y fin real (verde) en el proyecto y sus tareas, con el retraso en amarillo',
      'Gantt: cada tarea y actividad muestra sus fechas, por ejemplo "Fin prev. 12 sep · Real 14 sep · +2 d"',
      'Árbol de tareas: cada tarea y subtarea muestra su inicio y término previstos y reales'
    ]
  },
  {
    version: '1.9.9',
    date: '2026-12-17',
    notes: [
      'Contactos de proveedores: puesto, teléfono 1 y 2, teléfono móvil y comentarios',
      'Proveedores: dirección, ciudad, estado, código postal, país y comentarios',
      'Proveedores: todas las tarjetas tienen el mismo alto, en el celular y en la computadora',
      'Botones para llamar al proveedor y a sus contactos (teléfono 1, 2 y móvil): abren la app de teléfono con el número ya marcado'
    ]
  },
  {
    version: '1.9.8',
    date: '2026-12-17',
    notes: [
      'Filtros en las tareas del proyecto: busca por nombre o clave y filtra por responsable (o sin asignar), software, módulo y estado (nuevo, en proceso o cerrado); aplican también al Gantt y al Kanban',
      'En el árbol de tareas aparece quién solicitó cada tarea, con una mano ✋ para distinguirlo del responsable',
      'Responsables por tipo como en GLPI: además de usuarios, ya se pueden asignar grupos, proveedores y contactos',
      'Nueva sección Proveedores en el menú: consulta, crea y edita proveedores y sus contactos (teléfono, celular y correo), y adjunta documentos a cada proveedor, directo en GLPI'
    ]
  },
  {
    version: '1.9.7',
    date: '2026-12-17',
    notes: [
      'Proyectos: el software del proyecto aparece en su tarjeta y se cambia tocándolo; también se elige al crear un proyecto',
      'Tareas: nuevo bloque Sistema con Clave de tarea, Software, Módulo y Usuario que solicita (incluye usuarios inactivos), en el detalle, al editar y al crear la tarea',
      'Las tareas nuevas toman el software de su tarea padre o del proyecto, y el árbol muestra el software y módulo de cada tarea'
    ]
  },
  {
    version: '1.9.6',
    date: '2026-12-17',
    notes: [
      'En la computadora ITPocket se ve como web app: menú fijo a la izquierda y el contenido a lo ancho de la pantalla',
      'Proyectos, tickets, activos y artículos se acomodan en varias columnas; en el teléfono se mantiene la vista de app'
    ]
  },
  {
    version: '1.9.5',
    date: '2026-11-19',
    notes: [
      'La app instalada en el teléfono ahora recibe las actualizaciones: cuando hay una versión nueva aparece arriba el aviso "Nueva versión" con el botón Actualizar'
    ]
  },
  {
    version: '1.9.4',
    date: '2026-11-17',
    notes: [
      'Al conectar un monitor, dispositivo, teléfono o impresora a una computadora, escanea su etiqueta (código de barras, QR o texto) para encontrarlo; si es de otro tipo, la app cambia sola de pestaña',
      'Si el dispositivo estaba en otra computadora, al moverlo te pregunta si esa computadora necesita otro: puedes intercambiarle el que tenía la tuya o elegir uno distinto'
    ]
  },
  {
    version: '1.9.3',
    date: '2026-11-17',
    notes: [
      'Activos: nueva pestaña Notas, el mismo historial de notas de GLPI que tienen las tareas',
      'Cada nota queda con quién la escribió y cuándo'
    ]
  },
  {
    version: '1.9.2',
    date: '2026-11-17',
    notes: [
      'Al entrar después de una actualización verás esta ventana con lo nuevo de cada versión',
      'Puedes volver a verla cuando quieras en Ajustes → Novedades'
    ]
  },
  {
    version: '1.9.1',
    date: '2026-10-27',
    notes: [
      'Kanban: mantén presionada una tarjeta y arrástrala con el dedo a otra columna para cambiar su estado',
      'Al soltar un hito en Concluido se pide confirmación'
    ]
  },
  {
    version: '1.9.0',
    date: '2026-10-27',
    notes: [
      'Nueva vista Kanban de los hitos del proyecto, junto a Árbol y Gantt',
      'Agrupa por estado, fechas, responsables o tarea padre, y oculta los concluidos'
    ]
  },
  {
    version: '1.8.12',
    date: '2026-10-26',
    notes: [
      'Desliza un hito pendiente a la derecha en el árbol para concluirlo',
      'Gantt: la línea amarilla muestra el retraso de cada hito hasta que se concluye'
    ]
  },
  {
    version: '1.8.11',
    date: '2026-10-22',
    notes: [
      'En un hito concluido se puede corregir el inicio previsto; la fecha real no cambia'
    ]
  },
  {
    version: '1.8.10',
    date: '2026-10-22',
    notes: [
      'Vista Gantt de las tareas del proyecto, con escalas de día, semana, mes y año'
    ]
  }
];

// Compara versiones "1.9.10" > "1.9.2" número por número
export const compareVersions = (a: string, b: string): number => {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
};

// Quien nunca vio la ventana (llegó antes de que existiera) ve lo nuevo desde la 1.9.2
const FIRST_SEEN_FALLBACK = '1.9.1';

export const unseenReleases = (seen: string | null): Release[] =>
  RELEASES.filter(r => compareVersions(r.version, seen || FIRST_SEEN_FALLBACK) > 0);

// Última versión cuyas novedades se vieron en este teléfono
const SEEN_KEY = 'itpocket_seen_version';

export const getSeenVersion = (): string | null => {
  try {
    return localStorage.getItem(SEEN_KEY);
  } catch {
    return null;
  }
};

export const markReleasesSeen = () => {
  try {
    localStorage.setItem(SEEN_KEY, __APP_VERSION__);
  } catch { /* sin localStorage: se volverá a mostrar en la próxima visita */ }
};
