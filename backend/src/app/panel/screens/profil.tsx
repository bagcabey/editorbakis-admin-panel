'use client';

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { api, ApiError, errorText } from '../api.js';
import { dueText, genreName, roleName } from '../format.js';
import { Avatar, Cover, Empty, Loadable, PageHead, useApi, usePanel } from '../ui.js';
import { GENRES, type BoardResponse, type Expertise, type ExpertiseInput, type ExpertiseResponse, type GenreCode, type InterestLevel } from '../types.js';
import '../profil.css';

type ProfileAvailability = {
  id: string;
  weekday: number;
  startsLocal: string;
  endsLocal: string;
  label: string | null;
  isActive: boolean;
};

type OwnProfile = {
  id: string;
  displayName: string;
  headline: string | null;
  bio: string | null;
  timezone: string;
  status: string;
  version: number;
  avatar: { url: string; contentType: string; bytes: number; sha256: string; updatedAt: string } | null;
  availability: ProfileAvailability[];
};

type ProfileResponse = { profile: OwnProfile | null };

type ProfileDraft = {
  displayName: string;
  headline: string;
  intro: string;
  workingOn: string;
  openTo: string;
  capacityNote: string;
  acceptingWork: boolean;
  services: { code: string; level: InterestLevel }[];
  genres: { code: GenreCode; level: InterestLevel }[];
};

type InterestPickerProps = {
  name: string;
  value: InterestLevel | null;
  onChange: (value: InterestLevel | null) => void;
};

const INTERESTS: { value: InterestLevel | null; label: string }[] = [
  { value: 'wants', label: 'Özellikle isterim' },
  { value: 'open', label: 'Olur' },
  { value: 'no', label: 'İstemem' },
  { value: null, label: 'Belirtmedim' },
];

const TASK_STATUS: Record<string, string> = {
  planned: 'Planlandı',
  in_progress: 'Sürüyor',
  ready_for_review: 'İnceleme bekliyor',
  completed: 'Tamamlandı',
  cancelled: 'İptal edildi',
};

const EMPTY_DRAFT: ProfileDraft = {
  displayName: '',
  headline: '',
  intro: '',
  workingOn: '',
  openTo: '',
  capacityNote: '',
  acceptingWork: false,
  services: [],
  genres: [],
};

function interestValue(items: { code: string; level: InterestLevel }[], code: string): InterestLevel | null {
  return items.find((item) => item.code === code)?.level ?? null;
}

function updateInterest<T extends string>(items: { code: T; level: InterestLevel }[], code: T, level: InterestLevel | null): { code: T; level: InterestLevel }[] {
  const next = items.filter((item) => item.code !== code);
  return level ? [...next, { code, level }] : next;
}

function emptyExpertise(editor: Expertise | undefined): boolean {
  return !editor || (
    !editor.intro.trim()
    && !editor.workingOn.trim()
    && !editor.openTo.trim()
    && !editor.capacityNote.trim()
    && editor.services.length === 0
    && editor.genres.length === 0
  );
}

function profileAvatarUrl(profile: OwnProfile | null): string | null {
  const avatarSrc = profile?.avatar?.url ? `${profile.avatar.url}&v=${profile.version}` : null;
  return avatarSrc;
}

async function uploadAvatar(file: File, version: number): Promise<ProfileResponse> {
  const form = new FormData();
  form.set('version', String(version));
  form.set('avatar', file);
  const response = await fetch('/api/profile', {
    method: 'PATCH',
    credentials: 'same-origin',
    body: form,
    signal: AbortSignal.timeout(20_000),
  });
  const parsed: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    const failure = (parsed ?? {}) as { error?: unknown; details?: unknown };
    throw new ApiError(typeof failure.error === 'string' ? failure.error : 'REQUEST_FAILED', response.status, failure.details);
  }
  return parsed as ProfileResponse;
}

function makeDraft(editor: Expertise, profile: OwnProfile | null): ProfileDraft {
  return {
    displayName: profile?.displayName ?? editor.displayName,
    headline: profile?.headline ?? editor.headline ?? '',
    intro: editor.intro,
    workingOn: editor.workingOn,
    openTo: editor.openTo,
    capacityNote: editor.capacityNote,
    acceptingWork: editor.acceptingWork,
    services: editor.services.map((item) => ({ ...item })),
    genres: editor.genres.map((item) => ({ ...item })),
  };
}

function expertiseSnapshot(draft: ProfileDraft) {
  return {
    intro: draft.intro,
    workingOn: draft.workingOn,
    openTo: draft.openTo,
    capacityNote: draft.capacityNote,
    acceptingWork: draft.acceptingWork,
    services: draft.services,
    genres: draft.genres,
  };
}

function InterestPicker({ name, value, onChange }: InterestPickerProps) {
  return <div className="profil-interest-picker" role="group" aria-label={`${name} tercihi`}>
    {INTERESTS.map((option) => <button
      key={option.label}
      type="button"
      className="profil-interest-option"
      aria-pressed={value === option.value}
      onClick={() => onChange(option.value)}
    >{option.label}</button>)}
  </div>;
}

function InterestSummary({ items, label }: { items: { code: string; level: InterestLevel }[]; label: (code: string) => string }) {
  if (items.length === 0) return <p className="silik">Belirtilmemiş.</p>;
  return <ul className="profil-summary-list">{items.map((item) => <li key={item.code}>
    <span>{label(item.code)}</span><span className="rz">{INTERESTS.find((option) => option.value === item.level)?.label}</span>
  </li>)}</ul>;
}

function TaskList({ board, editorId, onOpen }: { board: BoardResponse; editorId: string; onOpen: (workId: string) => void }) {
  const tasks = board.tasks.filter((task) => task.editorId === editorId && task.status !== 'cancelled');
  if (tasks.length === 0) return <Empty>Elinde iş yok.</Empty>;
  return <ul className="liste profil-task-list">{tasks.map((task) => <li className="kart profil-task" key={task.id}>
    <div className="kust">
      <Cover id={task.workId} title={task.workTitle} />
      <div>
        <button type="button" className="ad" onClick={() => onOpen(task.workId)}>{task.workTitle}</button>
        <p className="silik">{task.author}, {task.serviceName}</p>
      </div>
    </div>
    <div className="rzl">
      <span className={`rz ${task.status === 'completed' ? 'tes' : task.status === 'ready_for_review' ? 'yok' : ''}`}>{TASK_STATUS[task.status] ?? 'İş'}</span>
      {task.dueOn && task.status !== 'completed' ? <span className="rz">{dueText(task.dueOn)}</span> : null}
    </div>
  </li>)}</ul>;
}

function ProfileTexts({ editor }: { editor: Expertise }) {
  return <dl className="profil-summary-texts">
    <dt>Kendi anlatımı</dt><dd>{editor.intro || 'Belirtilmemiş.'}</dd>
    <dt>Şu an ne üzerine çalışıyor?</dt><dd>{editor.workingOn || 'Belirtilmemiş.'}</dd>
    <dt>Nelere açık?</dt><dd>{editor.openTo || 'Belirtilmemiş.'}</dd>
    <dt>Yeni iş durumu</dt><dd>{editor.acceptingWork ? 'Yeni iş alıyor.' : 'Şu an yeni iş almıyor.'}{editor.capacityNote ? ` ${editor.capacityNote}` : ''}</dd>
  </dl>;
}

export default function ProfilScreen() {
  const { me, route, go, notify } = usePanel();
  const targetId = route.view === 'kisi' ? route.id : me.id;
  const isOwn = targetId === me.id;
  const expertiseState = useApi<ExpertiseResponse>('/api/expertise');
  const profileState = useApi<ProfileResponse>(isOwn ? '/api/profile' : null);
  const boardState = useApi<BoardResponse>(!isOwn && targetId ? '/api/board' : null);
  const [draft, setDraft] = useState<ProfileDraft>(EMPTY_DRAFT);
  const [initialDraft, setInitialDraft] = useState<ProfileDraft>(EMPTY_DRAFT);
  const [profileVersion, setProfileVersion] = useState<number | null>(null);
  const [expertiseVersion, setExpertiseVersion] = useState<number | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [avatarUrlOverride, setAvatarUrlOverride] = useState<string | null | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [avatarError, setAvatarError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const initializedFor = useRef<string | null>(null);

  const editor = useMemo(
    () => expertiseState.data?.editors.find((item) => item.editorId === targetId),
    [expertiseState.data, targetId],
  );
  const ownProfile = profileState.data?.profile ?? null;
  const profileReady = !isOwn || profileState.data !== null;
  const profileAvatar = profileAvatarUrl(ownProfile);
  const baseAvatarUrl = isOwn ? profileAvatar : editor?.avatarUrl ?? null;
  const avatarPreview = useMemo(() => avatarFile ? URL.createObjectURL(avatarFile) : null, [avatarFile]);
  const avatarSrc = avatarPreview ?? (avatarUrlOverride !== undefined ? avatarUrlOverride : baseAvatarUrl);
  const dirty = isOwn && (
    JSON.stringify(draft) !== JSON.stringify(initialDraft)
    || avatarFile !== null
    || removeAvatar
  );
  const loading = expertiseState.loading || (isOwn && profileState.loading);
  const profileError = expertiseState.error || (isOwn ? profileState.error : '');
  const retryProfile = () => {
    expertiseState.reload();
    if (isOwn) profileState.reload();
  };

  useEffect(() => {
    if (!editor || !profileReady || initializedFor.current === targetId) return;
    const next = makeDraft(editor, ownProfile);
    setDraft(next);
    setInitialDraft(next);
    setProfileVersion(ownProfile?.version ?? null);
    setExpertiseVersion(editor.version);
    setAvatarUrlOverride(undefined);
    setAvatarFile(null);
    setRemoveAvatar(false);
    setSaveError('');
    setAvatarError('');
    initializedFor.current = targetId;
  }, [editor, ownProfile, profileReady, targetId]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  useEffect(() => () => {
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
  }, [avatarPreview]);

  const handleAvatar = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type.toLowerCase())) {
      setAvatarError('Fotoğraf JPG, PNG ya da WebP olmalı.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setAvatarError('Fotoğraf 2 MB’tan küçük olmalı.');
      return;
    }
    setAvatarError('');
    setAvatarFile(file);
    setRemoveAvatar(false);
  };

  const updateText = <K extends keyof ProfileDraft>(key: K, value: ProfileDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isOwn || saving || !editor || expertiseVersion === null) return;
    if (draft.displayName.trim().length < 2) {
      setSaveError('Ad soyad en az iki karakter olmalı.');
      return;
    }
    if ((draft.displayName !== initialDraft.displayName || draft.headline !== initialDraft.headline || avatarFile || removeAvatar) && profileVersion === null) {
      setSaveError('Profil kaydı yüklenemedi. Sayfayı yenileyip yeniden dene.');
      return;
    }
    setSaving(true);
    setSaveError('');
    try {
      const savedDraft: ProfileDraft = {
        ...draft,
        displayName: draft.displayName.trim(),
        headline: draft.headline.trim(),
        intro: draft.intro.trim(),
        workingOn: draft.workingOn.trim(),
        openTo: draft.openTo.trim(),
        capacityNote: draft.capacityNote.trim(),
      };
      let latestProfile = ownProfile;
      if (draft.displayName !== initialDraft.displayName || draft.headline !== initialDraft.headline) {
        const patch: Record<string, unknown> = { version: profileVersion };
        if (draft.displayName !== initialDraft.displayName) patch.displayName = savedDraft.displayName;
        if (draft.headline !== initialDraft.headline) patch.headline = savedDraft.headline || null;
        const result = await api<ProfileResponse>('/api/profile', 'PATCH', patch);
        latestProfile = result.profile;
        setProfileVersion(result.profile?.version ?? null);
        setAvatarUrlOverride(profileAvatarUrl(result.profile));
      }
      if (avatarFile) {
        const result = await uploadAvatar(avatarFile, latestProfile?.version ?? profileVersion!);
        latestProfile = result.profile;
        setProfileVersion(result.profile?.version ?? null);
        setAvatarUrlOverride(profileAvatarUrl(result.profile));
      } else if (removeAvatar) {
        const result = await api<ProfileResponse>('/api/profile', 'DELETE', { version: latestProfile?.version ?? profileVersion });
        latestProfile = result.profile;
        setProfileVersion(result.profile?.version ?? null);
        setAvatarUrlOverride(null);
      }
      const expertiseInput: ExpertiseInput = {
        intro: savedDraft.intro,
        workingOn: savedDraft.workingOn,
        openTo: savedDraft.openTo,
        capacityNote: savedDraft.capacityNote,
        acceptingWork: savedDraft.acceptingWork,
        services: savedDraft.services,
        genres: savedDraft.genres,
        version: expertiseVersion,
      };
      if (JSON.stringify(expertiseSnapshot(savedDraft)) !== JSON.stringify(expertiseSnapshot(initialDraft))) {
        await api('/api/expertise', 'PUT', expertiseInput);
        setExpertiseVersion(expertiseVersion + 1);
      }
      setDraft(savedDraft);
      setInitialDraft(savedDraft);
      setAvatarFile(null);
      setRemoveAvatar(false);
      setSaveError('');
      expertiseState.reload();
      if (isOwn) profileState.reload();
      notify('Profilin kaydedildi.');
    } catch (caught: unknown) {
      setSaveError(errorText(caught));
    } finally {
      setSaving(false);
    }
  };

  const back = () => go(me.role === 'editor' ? 'pano' : 'ekip');
  const taskOpen = (workId: string) => go('eser', workId);
  const serviceName = (code: string) => expertiseState.data?.services.find((item) => item.code === code)?.name ?? code;
  const genreLabel = (code: string) => genreName(code as GenreCode);
  const editableEmpty = isOwn && emptyExpertise(editor);

  return <>
    {route.view === 'kisi' ? <button type="button" className="geri" onClick={back}>‹ {me.role === 'editor' ? 'Ekibin işlerine' : 'Ekibe'} dön</button> : null}
    <PageHead
      title={isOwn ? 'Profilim' : editor?.displayName ?? 'Kişi profili'}
      text={isOwn ? 'Kendini ve çalışmak istediğin işleri anlat.' : editor ? `${roleName(editor.role)}, ${editor.openTaskCount} açık iş` : undefined}
    >
      {isOwn && dirty ? <span className="profil-dirty" role="status">Kaydedilmemiş değişiklik var</span> : null}
    </PageHead>

    <Loadable loading={loading} error={profileError} onRetry={retryProfile} />
    {!loading && !profileError && !editor ? <Empty>Bu profil bulunamadı.</Empty> : null}
    {!loading && !profileError && editor ? <>
      {isOwn ? <form className="profil-layout" onSubmit={(event) => { void save(event); }}>
        <section className="kutu profil-hero">
          <div className="profil-hero-top">
            <div className="profil-avatar-wrap">
              {avatarSrc ? <img className="profil-avatar" src={avatarSrc} alt={`${draft.displayName} fotoğrafı`} /> : <Avatar id={editor.editorId} name={draft.displayName} />}
              <input ref={fileInput} className="gizli-etiket" type="file" accept="image/jpeg,image/png,image/webp" onChange={handleAvatar} aria-label="Profil fotoğrafı seç" />
              <div className="profil-photo-actions">
                <button type="button" className="dg" onClick={() => fileInput.current?.click()}>Fotoğrafı değiştir</button>
                {(avatarSrc || ownProfile?.avatar) && !avatarFile ? <button type="button" className="profil-link-danger" onClick={() => { setRemoveAvatar(true); }}>Fotoğrafı kaldır</button> : null}
              </div>
            </div>
            <div className="profil-hero-fields">
              <label>Ad soyad<input value={draft.displayName} onChange={(event) => updateText('displayName', event.target.value)} maxLength={120} autoComplete="name" /></label>
              <label>Kısa başlık<input value={draft.headline} onChange={(event) => updateText('headline', event.target.value)} maxLength={160} placeholder="Örn. Roman ve öykü editörü" /></label>
              <p className="silik">{roleName(editor.role)}</p>
            </div>
          </div>
          {avatarError ? <p className="uyari" role="alert">{avatarError}</p> : null}
        </section>

        <section className="kutu profil-purpose">
          <h2>Uzmanlık profilin</h2>
          <p>Ömer iş verirken buraya bakar. Kısa ve güncel yaz; seçenekleri boş bırakabilirsin.</p>
          {editableEmpty ? <p className="not">Profilin henüz boş. Aşağıdaki birkaç alanı doldurunca ekip senin neye açık olduğunu görür.</p> : null}
        </section>

        <section className="kutu profil-form-card profil-text-form">
          <h2>Kendini ve çalışma durumunu anlat</h2>
          <label>Kendini tanıt<textarea value={draft.intro} onChange={(event) => updateText('intro', event.target.value)} maxLength={2000} rows={4} placeholder="Editörlük yaklaşımını ve deneyimini birkaç cümleyle anlat." /></label>
          <label>Şu an ne üzerine çalışıyorsun?<textarea value={draft.workingOn} onChange={(event) => updateText('workingOn', event.target.value)} maxLength={2000} rows={3} placeholder="Üzerinde çalıştığın türleri veya işleri yaz." /></label>
          <label>Nelere açıksın?<textarea value={draft.openTo} onChange={(event) => updateText('openTo', event.target.value)} maxLength={2000} rows={3} placeholder="Yeni işte özellikle konuşmak istediğin alanlar." /></label>
          <label className="profil-check"><input type="checkbox" checked={draft.acceptingWork} onChange={(event) => updateText('acceptingWork', event.target.checked)} />Yeni iş alıyorum</label>
          <label>Yoğunluk notu<input value={draft.capacityNote} onChange={(event) => updateText('capacityNote', event.target.value)} maxLength={500} placeholder="Örn. Ocak ayının ikinci haftasından sonra uygunum." /></label>
        </section>

        <section className="kutu profil-form-card">
          <h2>Editörlük hizmetleri</h2>
          <p className="silik">Her satırda bir seçenek seç. Belirtmek istemediğin satırı boş bırak.</p>
          <div className="profil-interest-list">
            {expertiseState.data?.services.map((service) => <div className="profil-interest-row" key={service.code}>
              <span>{service.name}</span>
              <InterestPicker name={service.name} value={interestValue(draft.services, service.code)} onChange={(level) => setDraft((current) => ({ ...current, services: updateInterest(current.services, service.code, level) }))} />
            </div>)}
          </div>
          {expertiseState.data?.services.length === 0 ? <Empty>Hizmet listesi henüz gelmedi.</Empty> : null}
        </section>

        <section className="kutu profil-form-card">
          <h2>Eser türleri</h2>
          <p className="silik">Çalışmak istediğin türleri aynı şekilde belirt.</p>
          <div className="profil-interest-list">
            {GENRES.map(([code, name]) => <div className="profil-interest-row" key={code}>
              <span>{name}</span>
              <InterestPicker name={name} value={interestValue(draft.genres, code)} onChange={(level) => setDraft((current) => ({ ...current, genres: updateInterest(current.genres, code, level) }))} />
            </div>)}
          </div>
        </section>

        {saveError ? <p className="uyari profil-save-error" role="alert">{saveError}</p> : null}
        <div className={`profil-save-bar${dirty ? ' bekliyor' : ''}`}>
          <p>{dirty ? 'Değişikliklerini kaydetmeden çıkma.' : 'Profilin güncel.'}</p>
          <button type="submit" className="dg ana" disabled={!dirty || saving} aria-busy={saving}>{saving ? 'Kaydediliyor…' : 'Profili kaydet'}</button>
        </div>
      </form> : <>
        <div className="profil-layout profil-readonly">
          <section className="kutu profil-hero">
            <div className="profil-hero-top">
              {baseAvatarUrl ? <img className="profil-avatar" src={baseAvatarUrl} alt={`${editor.displayName} fotoğrafı`} /> : <Avatar id={editor.editorId} name={editor.displayName} />}
              <div>
                <h2>{editor.displayName}</h2>
                {editor.headline && editor.headline !== roleName(editor.role) ? <p>{editor.headline}</p> : null}
                <span className="rz">{roleName(editor.role)}</span>
              </div>
            </div>
          </section>
          <section className="kutu profil-purpose"><h2>Uzmanlık özeti</h2><ProfileTexts editor={editor} /></section>
          <section className="kutu profil-form-card"><h2>Editörlük hizmetleri</h2><InterestSummary items={editor.services} label={serviceName} /></section>
          <section className="kutu profil-form-card"><h2>Eser türleri</h2><InterestSummary items={editor.genres} label={genreLabel} /></section>
        </div>
        <section className="kutu profil-tasks-card">
          <div className="profil-section-head"><div><h2>Elindeki işler</h2><p className="silik">Bu kişinin pano üzerindeki güncel ve yakın zamanda tamamladığı işleri.</p></div></div>
          <Loadable loading={boardState.loading} error={boardState.error} onRetry={boardState.reload} />
          {!boardState.loading && !boardState.error && boardState.data ? <TaskList board={boardState.data} editorId={editor.editorId} onOpen={taskOpen} /> : null}
        </section>
      </>}
    </> : null}
  </>;
}
