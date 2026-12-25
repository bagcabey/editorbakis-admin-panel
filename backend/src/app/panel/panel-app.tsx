'use client';

import { useCallback, useEffect, useMemo, useState, type MouseEvent } from 'react';
import { api, SESSION_EXPIRED } from './api.js';
import { roleName } from './format.js';
import AtolyelerScreen from './screens/atolyeler.js';
import AyarlarScreen from './screens/ayarlar.js';
import BildirimlerScreen from './screens/bildirimler.js';
import BilgiScreen from './screens/bilgi.js';
import EkipScreen from './screens/ekip.js';
import EserlerScreen from './screens/eserler.js';
import GirisScreen from './screens/giris.js';
import KazancScreen from './screens/kazanc.js';
import MuhasebeScreen from './screens/muhasebe.js';
import PanoScreen from './screens/pano.js';
import ProfilScreen from './screens/profil.js';
import TakvimScreen from './screens/takvim.js';
import YonetimScreen from './screens/yonetim.js';
import type { Me, Role } from './types.js';
import { Dialog, Icon, PanelContext, type Route } from './ui.js';

type Item = { view: string; label: string; short: string };
const BOARD: Item = { view: 'pano', label: 'İş panosu', short: 'Pano' };
const WORKS: Item = { view: 'eserler', label: 'Eserler', short: 'Eserler' };
const CALENDAR: Item = { view: 'takvim', label: 'Takvim', short: 'Takvim' };
const WORKSHOPS: Item = { view: 'atolyeler', label: 'Atölyeler', short: 'Atölye' };
const TEAM: Item = { view: 'ekip', label: 'Ekip', short: 'Ekip' };
const FINANCE: Item = { view: 'muhasebe', label: 'Muhasebe', short: 'Muhasebe' };
const INFO: Item = { view: 'bilgi', label: 'Bilgi', short: 'Bilgi' };

/** Menü rolün işine göre kurulur; asıl yetki denetimi her zaman sunucudadır. */
export const MENU: Record<Role, Item[]> = {
  admin: [BOARD, WORKS, CALENDAR, WORKSHOPS, TEAM, FINANCE, { view: 'yonetim', label: 'Yönetim', short: 'Yönetim' }],
  lead_editor: [BOARD, WORKS, CALENDAR, WORKSHOPS, TEAM, FINANCE, INFO],
  editor: [{ view: 'islerim', label: 'İşlerim', short: 'İşlerim' }, { view: 'pano', label: 'Ekibin işleri', short: 'Ekip' }, CALENDAR, WORKSHOPS,
    { view: 'kazanc', label: 'Kazancım', short: 'Kazanç' }, { view: 'profil', label: 'Profilim', short: 'Profil' }, INFO],
};
/** Menüde olmayan ama her role açık ekranlar. */
const COMMON = ['bildirimler', 'ayarlar', 'eser', 'kisi'];
const PARENT: Record<Role, Record<string, string>> = {
  admin: { eser: 'eserler', kisi: 'ekip' }, lead_editor: { eser: 'eserler', kisi: 'ekip' }, editor: { eser: 'pano', kisi: 'pano' },
};
const ICON: Record<string, string> = { islerim: 'eserler', pano: 'pano' };

const readRoute = (): Route => {
  const params = new URLSearchParams(window.location.search);
  return { view: params.get('view') ?? '', id: params.get('id') };
};
const hrefOf = (view: string, id?: string | null): string => `/?view=${view}${id ? `&id=${encodeURIComponent(id)}` : ''}`;

type Session = { status: 'loading' | 'failed' } | { status: 'out'; bootstrapAvailable: boolean } | { status: 'in'; me: Me };

export default function PanelApp() {
  const [session, setSession] = useState<Session>({ status: 'loading' });
  const [route, setRoute] = useState<Route>({ view: '', id: null });
  const [invite, setInvite] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);
  const [unread, setUnread] = useState(0);
  const [more, setMore] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/auth/me', { credentials: 'same-origin', signal: AbortSignal.timeout(20_000) });
      const body = await response.json() as { authenticated: boolean; bootstrapAvailable?: boolean };
      if (!body.authenticated) { setSession({ status: 'out', bootstrapAvailable: body.bootstrapAvailable === true }); return; }
      const { me } = await api<{ me: Me }>('/api/me');
      setSession({ status: 'in', me });
    } catch { setSession({ status: 'failed' }); }
  }, []);

  useEffect(() => {
    setInvite(new URLSearchParams(window.location.search).get('invite'));
    setRoute(readRoute());
    const back = () => setRoute(readRoute());
    const expired = () => setSession({ status: 'out', bootstrapAvailable: false });
    window.addEventListener('popstate', back);
    window.addEventListener(SESSION_EXPIRED, expired);
    void load();
    return () => { window.removeEventListener('popstate', back); window.removeEventListener(SESSION_EXPIRED, expired); };
  }, [load]);

  const go = useCallback((view: string, id?: string | null) => {
    window.history.pushState(null, '', hrefOf(view, id));
    setRoute({ view, id: id ?? null });
    setMore(false);
    window.scrollTo(0, 0);
    requestAnimationFrame(() => document.getElementById('icerik')?.focus({ preventScroll: true }));
  }, []);
  const notify = useCallback((text: string, undo?: () => void) => setToast(undo ? { text, undo } : { text }), []);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), toast.undo ? 8000 : 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const me = session.status === 'in' ? session.me : null;
  useEffect(() => {
    if (!me) return;
    api<{ notifications: { readAt: string | null }[] }>('/api/notifications?limit=100')
      .then(({ notifications }) => setUnread(notifications.filter((item) => !item.readAt).length)).catch(() => setUnread(0));
  }, [me, route.view]);

  const menu = me ? MENU[me.role] : [];
  const view = me && [...menu.map((item) => item.view), ...COMMON].includes(route.view) ? route.view : menu[0]?.view ?? '';
  const context = useMemo(() => me ? { me, route: { view, id: route.id }, go, notify } : null, [me, view, route.id, go, notify]);

  if (session.status === 'loading') return <p className="yukleniyor" role="status">Panel açılıyor…</p>;
  if (session.status === 'failed') return <main className="kap"><div className="kutu"><h1>Panele ulaşılamadı</h1><p>İnternet bağlantını kontrol edip yeniden dene.</p><button type="button" className="dg ana" onClick={() => { setSession({ status: 'loading' }); void load(); }}>Yeniden dene</button></div></main>;
  if (invite || session.status === 'out') return <GirisScreen inviteToken={invite} bootstrapAvailable={session.status === 'out' && session.bootstrapAvailable}
    onDone={() => { window.history.replaceState(null, '', '/'); setInvite(null); setRoute({ view: '', id: null }); void load(); }} />;
  if (!me || !context) return null;

  const active = PARENT[me.role][view] ?? view;
  const follow = (target: string) => (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button) return;
    event.preventDefault(); go(target);
  };
  const logout = async () => { try { await api('/api/auth/logout', 'POST', {}); } finally { window.location.assign('/'); } };
  const link = (item: Item, text: string) => <a key={item.view} href={hrefOf(item.view)} onClick={follow(item.view)} aria-current={active === item.view ? 'page' : undefined}>
    <Icon name={ICON[item.view] ?? item.view} />{text}</a>;
  const account = <>
    <a href={hrefOf('bildirimler')} onClick={follow('bildirimler')}><Icon name="bildirimler" />Bildirimler{unread ? <span className="sayi" aria-label={`${unread} okunmamış`}>{unread}</span> : null}</a>
    <a href={hrefOf('ayarlar')} onClick={follow('ayarlar')}><Icon name="ayarlar" />Ayarlar</a>
    <button type="button" onClick={() => { void logout(); }}>Çıkış yap</button>
  </>;
  // Telefonda alt çubuk beş öğe taşır; kalanlar "Diğer" penceresindedir.
  const primary = menu.slice(0, 4);
  return <PanelContext.Provider value={context}>
    <a className="atla" href="#icerik">İçeriğe geç</a>
    <div className="kabuk">
      <aside className="yan">
        <div className="marka">Editör Bakış</div>
        <nav className="menu genis-menu" aria-label="Ana menü">{menu.map((item) => link(item, item.label))}</nav>
        <nav className="menu dar-menu" aria-label="Ana menü">{primary.map((item) => link(item, item.short))}
          <button type="button" aria-expanded={more} aria-current={primary.some((item) => item.view === view) || (view === 'eser' && primary.some((item) => item.view === 'eserler')) ? undefined : 'page'} onClick={() => setMore(true)}><Icon name="yonetim" />Diğer</button></nav>
        <div className="rol"><div className="altmenu">{account}</div><p><b>{me.displayName}</b><br />{roleName(me.role)}</p></div>
      </aside>
      <main id="icerik" tabIndex={-1}>
        {view === 'pano' ? <PanoScreen mode="board" /> : null}
        {view === 'islerim' ? <PanoScreen mode="mine" /> : null}
        {view === 'eserler' || view === 'eser' ? <EserlerScreen key={route.id ?? 'liste'} /> : null}
        {view === 'takvim' ? <TakvimScreen /> : null}
        {view === 'atolyeler' ? <AtolyelerScreen /> : null}
        {view === 'ekip' ? <EkipScreen /> : null}
        {view === 'kisi' || view === 'profil' ? <ProfilScreen key={route.id ?? me.id} /> : null}
        {view === 'muhasebe' ? <MuhasebeScreen /> : null}
        {view === 'kazanc' ? <KazancScreen /> : null}
        {view === 'yonetim' ? <YonetimScreen /> : null}
        {view === 'bilgi' ? <BilgiScreen /> : null}
        {view === 'bildirimler' ? <BildirimlerScreen /> : null}
        {view === 'ayarlar' ? <AyarlarScreen /> : null}
      </main>
    </div>
    {more ? <Dialog title="Diğer" onClose={() => setMore(false)}><nav className="altmenu diger" aria-label="Diğer bölümler">{menu.slice(4).map((item) => link(item, item.label))}{account}</nav></Dialog> : null}
    <div id="bildirim" role="status" hidden={!toast}>{toast?.text}{toast?.undo ? <button type="button" onClick={() => { toast.undo?.(); setToast(null); }}>Geri al</button> : null}</div>
  </PanelContext.Provider>;
}
