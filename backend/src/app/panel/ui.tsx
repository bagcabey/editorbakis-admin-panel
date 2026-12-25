'use client';

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { api, errorText } from './api.js';
import { colorOf, initials } from './format.js';
import type { Me } from './types.js';

export type Route = { view: string; id: string | null };
type Panel = { me: Me; route: Route; go: (view: string, id?: string | null) => void; notify: (text: string, undo?: () => void) => void };
export const PanelContext = createContext<Panel | null>(null);
export function usePanel(): Panel {
  const value = useContext(PanelContext);
  if (!value) throw new Error('PANEL_CONTEXT_MISSING');
  return value;
}

/** GET isteği: data, error, loading ve reload. path null ise istek atılmaz. */
export function useApi<T>(path: string | null) {
  const [state, setState] = useState<{ path: string | null; data: T | null; error: string }>({ path: null, data: null, error: '' });
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (!path) return;
    let live = true;
    api<T>(path).then((data) => { if (live) setState({ path, data, error: '' }); })
      .catch((caught: unknown) => { if (live) setState((old) => ({ path, data: old.path === path ? old.data : null, error: errorText(caught) })); });
    return () => { live = false; };
  }, [path, turn]);
  const reload = useCallback(() => setTurn((value) => value + 1), []);
  const current = state.path === path;
  return { data: current ? state.data : null, error: current ? state.error : '', loading: Boolean(path) && !current, reload };
}

export function Loadable({ loading, error, onRetry }: { loading: boolean; error: string; onRetry: () => void }) {
  if (error) return <div className="uyari" role="alert"><p>{error}</p><button type="button" className="dg" onClick={onRetry}>Yeniden dene</button></div>;
  return loading ? <p className="yukleniyor" role="status">Yükleniyor…</p> : null;
}

export function PageHead({ title, text, children }: { title: string; text?: ReactNode; children?: ReactNode }) {
  return <div className="bas"><div><h1>{title}</h1>{text ? <p>{text}</p> : null}</div>{children ? <div className="dgl">{children}</div> : null}</div>;
}

export const Cover = ({ id, title, big = false }: { id: string; title: string; big?: boolean }) =>
  <span className={big ? 'kapak b' : 'kapak'} style={{ '--k': colorOf(id) } as CSSProperties} aria-hidden="true">{title.trim()[0] ?? ''}</span>;
export const Avatar = ({ id, name }: { id: string; name: string }) =>
  <span className="av" style={{ '--k': colorOf(id) } as CSSProperties} aria-hidden="true">{initials(name)}</span>;
export const Badge = ({ tone = '', children }: { tone?: '' | 'gec' | 'tes' | 'yok'; children: ReactNode }) => <span className={`rz ${tone}`}>{children}</span>;
export const Empty = ({ children }: { children: ReactNode }) => <p className="bos">{children}</p>;

/** Pencere: yerel dialog. Escape, dışarı odak kapanması ve odak dönüşü tarayıcıdan gelir. Form için .pg, alt düğmeler için .pa kullan. */
export function Dialog({ title, onClose, wide = false, children }: { title: string; onClose: () => void; wide?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const label = useId();
  useEffect(() => {
    const node = ref.current;
    const back = document.activeElement;
    if (node && !node.open) node.showModal();
    return () => { node?.close(); if (back instanceof HTMLElement) back.focus(); };
  }, []);
  return <dialog ref={ref} className={wide ? 'genis' : ''} aria-labelledby={label} onCancel={(event) => { if (event.target !== event.currentTarget) return; event.preventDefault(); onClose(); }}>
    <div className="pb"><h2 id={label}>{title}</h2><button type="button" onClick={onClose}>Kapat</button></div>{children}
  </dialog>;
}

const ICONS: Record<string, ReactNode> = {
  pano: <path d="M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v13h-4z" />,
  eserler: <path d="M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h12" />,
  takvim: <path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" />,
  atolyeler: <path d="M3 5h18v11H3zM12 16v4M8 20h8" />,
  ekip: <><circle cx="9" cy="8" r="3.500" /><path d="M2.500 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2.300.8 3.500 2.700 3.500 5.500" /></>,
  muhasebe: <path d="M12 4v5M6 15v-3h12v3M12 9v3M3.500 15h5v5h-5zM9.500 15h5v5h-5zM15.500 15h5v5h-5z" />,
  yonetim: <path d="M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4" />,
  profil: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-5 3.500-7.500 8-7.500s8 2.500 8 7.500" /></>,
  kazanc: <path d="M3 7h18v11H3zM3 11h18M7 15h4" />,
  bilgi: <path d="M12 6c-2-1.500-5-2-8-2v14c3 0 6 .5 8 2 2-1.500 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14" />,
  bildirimler: <path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4" />,
  ayarlar: <><circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M18.400 5.600l-2.100 2.100M7.700 16.300l-2.100 2.100" /></>,
};
export const Icon = ({ name }: { name: string }) => <svg className="ik" viewBox="0 0 24 24" aria-hidden="true">{ICONS[name]}</svg>;
