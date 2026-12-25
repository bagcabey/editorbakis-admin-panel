'use client';

import { useMemo, useState, type FormEvent } from 'react';
import './ekip.css';
import { api, errorText } from '../api.js';
import { genreName, roleName } from '../format.js';
import { useApi, Avatar, Dialog, Empty, Loadable, PageHead, usePanel } from '../ui.js';
import { Sil } from '../sil.js';
import type { Expertise, ExpertiseResponse, GenreCode, Role } from '../types.js';

type TeamMember = {
  id: string;
  displayName: string;
  role: Role;
  customRoleLabel: string | null;
  status: string;
  version: number;
  workCount: number;
  workshopCount: number;
  profileStatus?: string | null;
};

type TeamResponse = { members: TeamMember[]; leadEditorSlotOpen?: boolean };

type Invitation = {
  id: string;
  email: string;
  role: Role;
  createdAt: string;
  expiresAt: string;
  status: string;
  deliveryStatus: string;
};

type InvitationsResponse = { invitations: Invitation[] };
type InviteRole = 'editor' | 'lead_editor';

const invitationStatusText: Record<string, string> = {
  pending: 'Gönderilmeyi bekliyor',
  sent: 'Gönderildi',
  failed: 'Gönderilemedi',
  expired: 'Süresi doldu',
};

const statusText: Record<string, string> = {
  active: 'Erişim açık',
  suspended: 'Erişim durduruldu',
  deactivated: 'Erişim kapalı',
};

function labelForMember(member: TeamMember): string {
  return member.customRoleLabel || roleName(member.role);
}

function interestNames<T extends { code: string; level: 'wants' | 'open' | 'no' }>(
  values: T[] | undefined,
  level: 'wants' | 'open',
  getName: (code: string) => string,
): string[] {
  return (values ?? []).filter((item) => item.level === level).map((item) => getName(item.code));
}

function serviceName(response: ExpertiseResponse | null, code: string): string {
  return response?.services.find((service) => service.code === code)?.name ?? code;
}

function personMatches(expertise: Expertise | undefined, service: string, genre: GenreCode | ''): boolean {
  if (!service && !genre) return true;
  if (!expertise) return false;
  const serviceMatch = !service || expertise.services.some((item) => item.code === service && (item.level === 'wants' || item.level === 'open'));
  const genreMatch = !genre || expertise.genres.some((item) => item.code === genre && (item.level === 'wants' || item.level === 'open'));
  return serviceMatch && genreMatch;
}

function invitationIsOpen(invitation: Invitation): boolean {
  return invitation.status !== 'accepted' && invitation.status !== 'cancelled';
}

export default function EkipScreen() {
  const { me, go, notify } = usePanel();
  const team = useApi<TeamResponse>('/api/team');
  const expertise = useApi<ExpertiseResponse>('/api/expertise');
  const invitations = useApi<InvitationsResponse>(me.role === 'admin' ? '/api/team/invitations?limit=100' : null);
  const [serviceFilter, setServiceFilter] = useState('');
  const [genreFilter, setGenreFilter] = useState<GenreCode | ''>('');
  const [inviteRole, setInviteRole] = useState<InviteRole | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteError, setInviteError] = useState('');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [cancelInvitation, setCancelInvitation] = useState<Invitation | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [memberBusy, setMemberBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');

  const expertiseById = useMemo(() => new Map((expertise.data?.editors ?? []).map((item) => [item.editorId, item])), [expertise.data]);
  const visibleMembers = useMemo(() => {
    const members = team.data?.members ?? [];
    return members.filter((member) => personMatches(expertiseById.get(member.id), serviceFilter, genreFilter));
  }, [expertiseById, genreFilter, serviceFilter, team.data]);
  const openInvitations = useMemo(() => (invitations.data?.invitations ?? []).filter(invitationIsOpen), [invitations.data]);
  const filterGenres = useMemo(() => {
    const codes = new Set<GenreCode>();
    for (const editor of expertise.data?.editors ?? []) {
      for (const item of editor.genres) if (item.level === 'wants' || item.level === 'open') codes.add(item.code);
    }
    return codes;
  }, [expertise.data]);

  const reloadAll = () => { team.reload(); expertise.reload(); invitations.reload(); };

  async function submitInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!inviteRole || inviteBusy) return;
    setInviteBusy(true); setInviteError('');
    try {
      await api('/api/team/invitations', 'POST', { email: inviteEmail.trim(), role: inviteRole });
      notify(inviteRole === 'lead_editor' ? 'Baş editör daveti gönderildi.' : 'Editör daveti gönderildi.');
      setInviteRole(null); setInviteEmail(''); invitations.reload();
    } catch (caught) { setInviteError(errorText(caught)); } finally { setInviteBusy(false); }
  }

  async function resendInvitation(invitation: Invitation) {
    if (memberBusy) return;
    setMemberBusy(`invite:${invitation.id}`); setActionError('');
    try {
      await api(`/api/team/invitations/${encodeURIComponent(invitation.id)}`, 'POST', {});
      notify('Davet yeniden gönderildi.'); invitations.reload();
    } catch (caught) { setActionError(errorText(caught)); } finally { setMemberBusy(null); }
  }

  async function cancelPendingInvitation() {
    if (!cancelInvitation || cancelBusy) return;
    setCancelBusy(true); setActionError('');
    try {
      await api(`/api/team/invitations/${encodeURIComponent(cancelInvitation.id)}`, 'DELETE', {});
      notify('Davet iptal edildi.'); setCancelInvitation(null); invitations.reload();
    } catch (caught) { setActionError(errorText(caught)); } finally { setCancelBusy(false); }
  }

  async function toggleMemberAccess(member: TeamMember) {
    if (member.role !== 'editor' || memberBusy) return;
    setMemberBusy(member.id); setActionError('');
    try {
      await api(`/api/team/members/${encodeURIComponent(member.id)}`, 'PATCH', { status: member.status === 'active' ? 'suspended' : 'active', version: member.version });
      notify(member.status === 'active' ? 'Editör erişimi durduruldu.' : 'Editör erişimi açıldı.'); team.reload();
    } catch (caught) { setActionError(errorText(caught)); team.reload(); } finally { setMemberBusy(null); }
  }

  const loading = team.loading || expertise.loading || invitations.loading;
  const error = team.error || expertise.error || invitations.error;
  if (loading || error) return <><PageHead title="Ekip" text="Ekibin çalışma durumu ve uzmanlıkları." /><Loadable loading={loading} error={error} onRetry={reloadAll} /></>;
  if (!team.data || !expertise.data) return <><PageHead title="Ekip" /><div className="uyari" role="alert"><p>Ekip verisi alınamadı.</p><button type="button" className="dg" onClick={reloadAll}>Yeniden dene</button></div></>;

  return <div className="ekip-ekrani">
    <PageHead title="Ekip" text={me.role === 'admin' ? 'Editörleri, iş yüklerini ve uzmanlıklarını buradan yönetirsin.' : 'Ekibin çalışma durumunu ve uzmanlıklarını görürsün.'}>
      {me.role === 'admin' ? <button type="button" className="dg ana" onClick={() => { setInviteRole('editor'); setInviteError(''); }}>Editör davet et</button> : null}
    </PageHead>
    {actionError ? <div className="uyari ekip-uyari" role="alert"><p>{actionError}</p><button type="button" className="dg" onClick={() => setActionError('')}>Kapat</button></div> : null}
    <section className="kutu ekip-suzgecler" aria-labelledby="ekip-suzgec-baslik">
      <div><h2 id="ekip-suzgec-baslik">Uzmanlığa göre süz</h2><p className="silik">Yalnız özellikle isteyen ya da uygun olduğunu söyleyen kişiler görünür.</p></div>
      <div className="ekip-suzgec-alanlari">
        <label>Hizmet<select value={serviceFilter} onChange={(event) => setServiceFilter(event.target.value)}><option value="">Bütün hizmetler</option>{expertise.data.services.map((service) => <option key={service.code} value={service.code}>{service.name}</option>)}</select></label>
        <label>Tür<select value={genreFilter} onChange={(event) => setGenreFilter(event.target.value as GenreCode | '')}><option value="">Bütün türler</option>{Array.from(filterGenres).map((genre) => <option key={genre} value={genre}>{genreName(genre)}</option>)}</select></label>
        {(serviceFilter || genreFilter) ? <button type="button" className="dg ekip-suzgec-temizle" onClick={() => { setServiceFilter(''); setGenreFilter(''); }}>Süzgeci temizle</button> : null}
      </div>
    </section>
    {visibleMembers.length ? <div className="izg ekip-listesi">{visibleMembers.map((member) => {
      const person = expertiseById.get(member.id);
      const wantedServices = interestNames(person?.services, 'wants', (code) => serviceName(expertise.data, code));
      const openServices = interestNames(person?.services, 'open', (code) => serviceName(expertise.data, code));
      const wantedGenres = interestNames(person?.genres, 'wants', (code) => genreName(code as GenreCode));
      const openGenres = interestNames(person?.genres, 'open', (code) => genreName(code as GenreCode));
      const accepting = person?.acceptingWork;
      return <article className="kutu ekip-kisi" key={member.id}>
        <div className="ekip-kisi-baslik"><Avatar id={member.id} name={member.displayName} /><div><h2>{member.displayName}</h2><p className="silik">{labelForMember(member)}</p></div></div>
        <div className="ekip-ozet" aria-label={`${member.displayName} özeti`}><span><b>{person?.openTaskCount ?? member.workCount}</b> elindeki iş</span><span className={accepting === false ? 'ekip-kapali' : ''}><b>{accepting === true ? 'İş alıyor' : accepting === false ? 'İş almıyor' : 'Belirtilmedi'}</b>{accepting === true ? ' yeni iş için açık' : ''}</span></div>
        <div className="ekip-ilgiler"><p><b>Özellikle ister</b> {wantedServices.length ? wantedServices.join(', ') : 'Belirtilmemiş'}</p><p><b>Türler</b> {wantedGenres.length ? wantedGenres.join(', ') : 'Belirtilmemiş'}</p>{openServices.length || openGenres.length ? <p className="silik"><b>Olur</b> {[...openServices, ...openGenres].join(', ')}</p> : null}</div>
        <div className="ekip-kisi-alt"><span className={`ekip-durum ${member.status === 'active' ? 'acik' : 'kapali'}`}>{statusText[member.status] ?? 'Erişim durumu bilinmiyor'}</span><div className="dgl"><button type="button" className="dg" onClick={() => go('kisi', member.id)}>Profili aç</button>{me.role === 'admin' && member.role === 'editor' ? <button type="button" className="dg" disabled={memberBusy === member.id} onClick={() => { void toggleMemberAccess(member); }}>{memberBusy === member.id ? 'Güncelleniyor…' : member.status === 'active' ? 'Erişimi durdur' : 'Erişimi aç'}</button> : null}{member.role !== 'admin' ? <Sil kind="member" id={member.id} name={member.displayName} onDone={reloadAll} /> : null}</div></div>
      </article>;
    })}</div> : <div className="kutu ekip-bos"><Empty>Bu süzgece uyan ekip üyesi yok. Başka bir hizmet ya da tür seç.</Empty></div>}
    {me.role === 'admin' ? <>
      <section className="kutu ekip-davetler" aria-labelledby="bekleyen-davetler"><div className="ekip-bolum-basligi"><div><h2 id="bekleyen-davetler">Bekleyen davetler</h2><p className="silik">Hesabını henüz açmayan kişilere gönderilen davetler.</p></div><span className="rz">{openInvitations.length} davet</span></div>{openInvitations.length ? <ul className="ekip-davet-listesi">{openInvitations.map((invitation) => <li key={invitation.id}><div><b>{invitation.email}</b><p className="silik">{invitation.role === 'lead_editor' ? 'Baş editör' : 'Editör'}, {invitationStatusText[invitation.status] ?? 'Davet açık'}</p></div><div className="dgl"><button type="button" className="dg" disabled={memberBusy === `invite:${invitation.id}`} onClick={() => { void resendInvitation(invitation); }}>{memberBusy === `invite:${invitation.id}` ? 'Gönderiliyor…' : 'Yeniden gönder'}</button><button type="button" className="dg tehlike" onClick={() => setCancelInvitation(invitation)}>İptal et</button><Sil kind="invitation" id={invitation.id} name={invitation.email} onDone={invitations.reload} /></div></li>)}</ul> : <Empty>Bekleyen davet yok. Yeni bir editör davet etmek için üstteki düğmeyi kullan.</Empty>}</section>
      {team.data.leadEditorSlotOpen === true ? <section className="not ekip-bas-editör"><div><b>Baş editör hesabı henüz açık değil.</b><p>Baş editör daveti göndererek bu hesabı oluşturabilirsin.</p></div><button type="button" className="dg ana" onClick={() => { setInviteRole('lead_editor'); setInviteError(''); }}>Baş editör hesabını aç</button></section> : null}
    </> : null}
    {inviteRole ? <Dialog title={inviteRole === 'lead_editor' ? 'Baş editör hesabını aç' : 'Editör davet et'} onClose={() => { if (!inviteBusy) setInviteRole(null); }}><form onSubmit={(event) => { void submitInvitation(event); }}><div className="pg ekip-davet-formu"><p>{inviteRole === 'lead_editor' ? 'Baş editörün e-posta adresine tek kullanımlık hesap açma bağlantısı gönderilir.' : 'Editörün e-posta adresine tek kullanımlık hesap açma bağlantısı gönderilir.'}</p><label>E-posta<input type="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} autoComplete="email" required /></label>{inviteError ? <p className="uyari" role="alert">{inviteError}</p> : null}</div><div className="pa"><p>{inviteRole === 'lead_editor' ? 'Baş editör rolü' : 'Editör rolü'}</p><button type="submit" className="dg ana" disabled={inviteBusy}>{inviteBusy ? 'Gönderiliyor…' : 'Daveti gönder'}</button></div></form></Dialog> : null}
    {cancelInvitation ? <Dialog title="Daveti iptal et" onClose={() => { if (!cancelBusy) setCancelInvitation(null); }}><div className="pg ekip-onay"><p><b>{cancelInvitation.email}</b> adresine gönderilen davet iptal edilecek. Bu bağlantı artık hesap açmak için kullanılamaz.</p>{actionError ? <p className="uyari" role="alert">{actionError}</p> : null}<div className="dgl"><button type="button" className="dg" disabled={cancelBusy} onClick={() => setCancelInvitation(null)}>Vazgeç</button><button type="button" className="dg tehlike" disabled={cancelBusy} onClick={() => { void cancelPendingInvitation(); }}>{cancelBusy ? 'İptal ediliyor…' : 'Daveti iptal et'}</button></div></div></Dialog> : null}
  </div>;
}
