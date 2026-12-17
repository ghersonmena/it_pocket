import { useEffect, useState } from 'react';

// Pantalla de computadora: la app se muestra como web app (menú lateral fijo y contenido a lo
// ancho). En el teléfono y en pantallas angostas se queda la vista de app móvil.
export const DESKTOP_QUERY = '(min-width: 1024px)';

const matches = () => typeof window !== 'undefined' && !!window.matchMedia?.(DESKTOP_QUERY).matches;

export const useIsDesktop = (): boolean => {
  const [desktop, setDesktop] = useState<boolean>(matches);
  useEffect(() => {
    const mq = window.matchMedia?.(DESKTOP_QUERY);
    if (!mq) return;
    const onChange = () => setDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return desktop;
};
