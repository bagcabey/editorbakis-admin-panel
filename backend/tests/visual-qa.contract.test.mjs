import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const frontend = await readFile(new URL('../src/app/workspace-app.tsx', import.meta.url), 'utf8');
const css = await readFile(new URL('../src/app/globals.css', import.meta.url), 'utf8');
const resourceStateStart = frontend.indexOf('function ResourceState');
const resourceStateEnd = frontend.indexOf('type WorkTab', resourceStateStart);
const resourceState = frontend.slice(resourceStateStart, resourceStateEnd);
const tasksRoute = await readFile(new URL('../src/app/api/tasks/route.ts', import.meta.url), 'utf8');
const collaborationRlsFix = await readFile(new URL('../046_collaboration_thread_rls_fix.sql', import.meta.url), 'utf8');
const workspaceRoute = await readFile(new URL('../src/app/api/workspace/route.ts', import.meta.url), 'utf8');
const visualRunner = await readFile(new URL('../scripts/qa-visual-db.mjs', import.meta.url), 'utf8');

test('görsel QA: uzun sol navigasyon bağımsız scroll alanına sahip olmalı', () => {
  assert.match(css, /\.sidebar\s*\{[^}]*overflow:\s*hidden/s, 'sidebar taşmayı kontrol etmeli');
  assert.match(css, /\.sidebar-groups\s*\{[^}]*min-height:\s*0[^}]*overflow-y:\s*auto/s, 'sidebar-groups bağımsız dikey scroll taşımıyor');
});

test('görsel QA: görev filtresi text projeksiyonunu enum ile karşılaştırırken 500 üretmemeli', () => {
  assert.match(tasksRoute, /status\s*=\s*\(\$1::task_status\)::text/u, 'görev filtre sorgusu text/enum sınırını açıkça cast etmeli');
  assert.doesNotMatch(tasksRoute, /status\s*=\s*\$1::task_status/u, 'text görev projeksiyonu enum parametreyle doğrudan karşılaştırılmamalı');
});

test('görsel QA: mesajlaşma RLS politikaları birbirini yeniden değerlendirmemeli', () => {
  assert.match(collaborationRlsFix, /is_collaboration_thread_member[\s\S]*security definer/u, 'thread üyeliği güvenilir yardımcıyla okunmalı');
  assert.match(collaborationRlsFix, /is_collaboration_thread_owner[\s\S]*security definer/u, 'thread sahipliği güvenilir yardımcıyla okunmalı');
  assert.match(collaborationRlsFix, /is_collaboration_thread_member\([\s\S]*?\)\s*\)/u, 'thread görünürlüğü üye yardımcı fonksiyonunu kullanmalı');
  assert.doesNotMatch(collaborationRlsFix, /select 1 from public\.collaboration_thread_member m[\s\S]*?create policy collaboration_thread_member_read on public\.collaboration_thread/u, 'thread okuma politikası üye tablosunu eb_app RLS üzerinden sorgulamamalı');
  assert.doesNotMatch(collaborationRlsFix, /select 1 from public\.collaboration_thread t[\s\S]*?create policy collaboration_thread_member_read on public\.collaboration_thread_member/u, 'üye okuma politikası thread tablosunu eb_app RLS üzerinden sorgulamamalı');
});

test('görsel QA: avatar yokken tarayıcıya başarısız profil resmi isteği gönderilmemeli', () => {
  assert.match(workspaceRoute, /case when ep\.avatar_data is null then null else json_build_object[\s\S]*?'url', '\/api\/profile\?asset=avatar'/u, 'workspace profili avatar yokluğunu açıkça taşımıyor');
  assert.match(frontend, /const avatarSrc = profile\?\.avatar\?\.url \? [`'][^`']+&v=\$\{profile\.version\}[`'] : null/u, 'profil ekranı avatar URL’sini yalnızca kayıt varsa üretmeli');
  assert.match(frontend, /const avatarSrc = data\.profile\?\.avatar\?\.url \? [`'][^`']+&v=\$\{data\.profile\.version\}[`'] : null/u, 'kabuk avatar URL’sini yalnızca kayıt varsa üretmeli');
  assert.match(frontend, /useState<string \| null>\(profile\?\.avatar\?\.url \? [`'][^`']+&v=\$\{profile\.version\}[`'] : null\)/u, 'profil fotoğrafı paneli boş avatarda fallback göstermeli');
});

test('görsel QA: yeni ekrana geçişte iptal edilen eski fetch ağ hatası sayılmamalı', () => {
  assert.match(visualRunner, /failure === 'net::ERR_ABORTED'/u, 'navigasyon iptali ağ hatası olarak raporlanıyor');
  assert.match(visualRunner, /if \(failure === 'net::ERR_ABORTED'\) return/u, 'navigasyon iptali rapordan ayıklanmıyor');
});

test('görsel QA: aynı roldeki iki hesap birbirinin ekran görüntüsünü ezmemeli', () => {
  assert.match(visualRunner, /const account = `\$\{user\.role\}-\$\{userIndex \+ 1\}`/u, 'hesap kimliği ekran görüntüsü adlarına taşınmıyor');
  assert.match(visualRunner, /const screenshotName = `\$\{account\}-\$\{theme\}/u, 'ekran görüntüsü hesabı tekilleştirmiyor');
  assert.match(visualRunner, /\| Hesap \| Rol \| Tema \|/u, 'rapor hesap kimliğini göstermiyor');
});

test('Brif G2: görsel QA dikey akış, alfa kontrastı ve tema dışı kontrolleri yakalamalı', () => {
  for (const check of ['kırpılma yok', 'ham ISO tarih yok', 'çevrilmemiş enum yok', 'metin kontrastı WCAG AA', 'koyu tema dışı form kontrolü yok', 'dikey harf akışı yok', 'başlıkta e-posta veya UUID yok']) {
    assert.match(visualRunner, new RegExp(`name: '${check}'`, 'u'), `${check} kontrolü eksik`);
  }
  assert.match(visualRunner, /sourceEnumValues\(\)/u, 'enum sözlüğü kaynak koddan çıkarılmıyor');
  assert.match(visualRunner, /directText\(element\) \|\| element\.innerText/u, 'detektör form kontrolü alt seçenek metniyle kirletiyor');
  assert.match(visualRunner, /document\.documentElement\.scrollHeight/u, 'full-page görsel raporunun dikey scroll alanı viewport ile karıştırılmamalı');
  assert.match(visualRunner, /waitForSelector\('input\[type="email"\]'/u, 'QA giriş formu hazır olmadan ölçüm yapıyor');
  assert.match(visualRunner, /Math\.ceil\(words\.length \* \.6\)/u, 'kelime başına satır dikey akış eşiği eksik');
  assert.match(visualRunner, /getBoundingClientRect\(\)\.width < 72/u, 'dar kapsayıcı sütun eşiği eksik');
  assert.match(visualRunner, /getComputedStyle\(control, '::placeholder'\)/u, 'placeholder rengi ölçülmüyor');
  assert.match(visualRunner, /const blend =/u, 'yarı saydam arka planlar alfa ile birleştirilmiyor');
  assert.match(visualRunner, /relativeLuminance\(background\) - relativeLuminance\(pageBackground\) > \.6/u, 'koyu tema form kontrolü zemin farkı ölçülmüyor');
});

test('Brif G: ortak tarih ve etiket katmanı tüm görsel modüllere bağlanmalı', () => {
  assert.match(frontend, /formatDateRange\(report\.periodStart, report\.periodEnd\)/u);
  assert.match(frontend, /formatDateRange\(item\.startsOn, item\.endsOn\)/u);
  assert.match(frontend, /formatBytes\(item\.byteSize\)/u);
  assert.match(frontend, /labelEnum\(notification\.kind\)/u);
  assert.match(frontend, /labelEnum\(request\.status\)/u);
  assert.doesNotMatch(frontend, /\{item\.startsOn\} – \{item\.endsOn\}/u);
  assert.doesNotMatch(frontend, /\{item\.createdAt\}/u);
});

test('Brif G: mobil/koyu tema kusurları için layout sözleşmeleri korunmalı', () => {
  assert.match(css, /\.calendar-mode-week \.calendar-mode-events\s*\{[^}]*grid-template-columns/s);
  assert.match(css, /\.authors-panel \.compact-row-button/s);
  assert.match(css, /\.notification-actions \{ flex: 1 1 100%/s);
  assert.match(css, /\.setting-email/s);
  assert.match(css, /\.stat-card\.yellow[\s\S]*--on-yellow|\.stat-card\.yellow/s);
  assert.match(css, /@media \(max-width: 800px\) \{\s*\.table-row \{ min-width: 0/s);
  assert.match(css, /@media \(max-width: 820px\)[\s\S]*\.table-row \{ min-width: 0; grid-template-columns/s);
  assert.match(css, /:root\[data-theme='dark'\] \.pill\.neutral[\s\S]*background: var\(--plum\)/s);
});

test('görsel QA: takvim kontrolü ve etkinlik satırı için özel layout sözleşmesi bulunmalı', () => {
  assert.match(css, /\.calendar-view-switch\s*\{/s, 'takvim görünüm kontrolü native bırakılmış');
  assert.match(css, /\.calendar-board\s*\{/s, 'takvim board layout’u tanımlanmamış');
  assert.match(css, /\.calendar-mode-board\s*\{/s, 'takvim görünüm modları ortak layout taşımıyor');
  assert.match(css, /\.calendar-mode-month \.calendar-mode-events\s*\{/s, 'ay görünümü grid düzeni yok');
  assert.match(css, /\.event-controls\s*\{/s, 'etkinlik aksiyonlarının taşma sözleşmesi yok');
  assert.match(frontend, /aria-pressed=\{mode === value\}/, 'aktif takvim görünümü aria-pressed ile belirtilmeli');
  assert.match(frontend, /calendar-mode-board calendar-mode-/s, 'seçilen takvim görünümü DOM’a yansımıyor');
});

test('görsel QA: görev toolbar kontrolleri ürün form sözleşmesine bağlı olmalı', () => {
  assert.match(css, /\.toolbar input[^}]*border:/s, 'toolbar input native görünüyor');
  assert.match(css, /\.toolbar select[^}]*border:/s, 'toolbar select native görünüyor');
  assert.match(css, /\.toolbar \.button[^}]*min-height:/s, 'toolbar düğmesinin ortak dokunma yüksekliği yok');
});

test('görsel QA: iş ve atölye audit sekmeleri kullanıcıya sunulmalı', () => {
  assert.match(frontend, /const workTabs:[^=]+=[\s\S]*\['audit',\s*'Denetim|\['audit',\s*'Audit/s, 'iş audit sekmesi görünür değil');
  assert.match(frontend, /const workshopTabs:[^=]+=[\s\S]*\['audit',\s*'Denetim|\['audit',\s*'Audit/s, 'atölye audit sekmesi görünür değil');
  assert.match(frontend, /\/api\/works\/\$\{selected\.id\}\/audit/);
  assert.match(frontend, /\/api\/workshops\/\$\{selected\.id\}\/audit/);
  assert.doesNotMatch(frontend, /Audit sekmesi bağlı değil/);
});

test('görsel QA: eser detayında kapsam dışı Dosyalar yüzeyi bulunmamalı', () => {
  const start = frontend.indexOf('function EnhancedWorks');
  const end = frontend.indexOf('function EnhancedCalendar', start);
  assert.ok(start >= 0 && end > start, 'işler görünümü bulunamadı');
  const works = frontend.slice(start, end);
  assert.doesNotMatch(works, /\['files',\s*'Dosyalar'\]/u, 'Dosyalar sekmesi eser detayında açılmamalı');
  assert.doesNotMatch(works, /\/api\/works\/\$\{selected\.id\}\/files/u, 'UI work-file API’sini çağırmamalı');
  assert.doesNotMatch(works, /Karantina kontrollü|İndirilebilir|Dosya yükleme UI/u, 'UI eser dosyası yönetimi vaadi vermemeli');
});

test('görsel QA: hata durumları sistem blokajı için bağlam ve aksiyon sözleşmesi taşımalı', () => {
  assert.match(resourceState, /if \(error\)[\s\S]*?className="[^"]*resource-state-error/s, 'ResourceState hata için özel blokaj görünümü kullanmıyor');
  assert.match(resourceState, /<button[^>]+type="button"[^>]+className="[^"]*state-retry[^\"]*"/s, 'ResourceState hata durumunda retry düğmesi sunmuyor');
  assert.match(resourceState, />Yeniden dene<\/button>/s, 'retry düğmesinin görünen etiketi eksik');
  assert.match(resourceState, /state-retry[\s\S]*window\.location\.reload\(\)/s, 'retry düğmesi ekranı yeniden yüklemiyor');
});

test('görsel QA: dar ekran responsive kuralları yatay sayfa taşmasını engellemeli', () => {
  assert.match(css, /body\s*\{[^}]*overflow-x:\s*hidden/s, 'sayfa yatay overflow’u kontrol etmiyor');
  assert.match(css, /@media\s*\(max-width:\s*800px\)[\s\S]*\.event-controls\s*\{[^}]*width:\s*100%/s, 'dar ekranda takvim aksiyonları blok düzene geçmiyor');
});

test('ortak takvim salt okunur projeksiyon olarak kişisel mutasyonları taşımaz', () => {
  const start = frontend.indexOf('function SharedCalendarView');
  const end = frontend.indexOf('function EnhancedCalendar', start);
  assert.ok(start >= 0 && end > start, 'ortak takvim görünümü ayrıştırılmamış');
  const sharedCalendar = frontend.slice(start, end);
  assert.match(frontend, /view === 'shared-calendar'\s*\?\s*<EnhancedCalendar[^>]+sharedOnly[^>]+navigate=\{navigate\}/, 'ortak takvim sharedOnly sınırından geçmeli');
  assert.doesNotMatch(sharedCalendar, /api\s*\(/, 'ortak takvim görünümü API mutasyonu yapmamalı');
  assert.doesNotMatch(sharedCalendar, /method:\s*['"](?:POST|PATCH|PUT|DELETE)['"]/, 'ortak takvim görünümünde yazma yöntemi bulunmamalı');
  assert.match(sharedCalendar, /Salt okunur ortak görünüm/, 'salt okunur kuralı kullanıcıya açıklanmalı');
  assert.match(sharedCalendar, /navigate\('calendar'\)/, 'boş ortak takvim kişisel takvime SPA yönlendirmesi yapmalı');
});

test('atölye izinleri sahip editörün öğrenci seçimi ve politika kaydıyla yönetilir', () => {
  assert.match(frontend, /async function addConsent\(event: FormEvent<HTMLFormElement>\)/, 'izin oluşturma handlerı yok');
  assert.match(frontend, /\/api\/workshops\/\$\{selected\.id\}\/consents/, 'izin endpointi UI’a bağlanmamış');
  assert.match(frontend, /name="studentId" aria-label="İzin öğrencisi"/, 'izin öğrenci seçimi eksik');
  assert.match(frontend, /name="policyVersion"[^>]+defaultValue="v1"/, 'izin politika sürümü eksik');
  assert.match(frontend, /owner && <form className="inline-form consent-form"/, 'izin formu sahiplik sınırının dışında');
});

test('erişilebilir modal ve canlı durum sözleşmesi korunmalı', () => {
  assert.match(frontend, /function useDialogAccessibility\(open: boolean/, 'drawer erişilebilirlik yardımcısı bulunmuyor');
  assert.match(frontend, /function ActionDialog\(/, 'uygulama içi onay diyaloğu bulunmuyor');
  assert.match(frontend, /function PromptDialog\(/, 'uygulama içi metin diyaloğu bulunmuyor');
  assert.doesNotMatch(frontend, /window\.(?:confirm|prompt)\s*\(/, 'native confirm/prompt akışı kalmamalı');
  assert.match(frontend, /action-dialog-backdrop/, 'uygulama içi diyalog stil kancası bulunmuyor');
  assert.match(frontend, /if \(event\.key === 'Escape'\)[\s\S]*closeRef\.current\(\)/, 'drawer Escape ile kapanmıyor');
  assert.match(frontend, /returnTarget\?\.focus\(\)/, 'diyalog kapanınca odak geri dönmüyor');
  assert.match(frontend, /aria-live="assertive"/, 'kimlik doğrulama veya global hata canlı bölge değil');
  assert.match(frontend, /loading-screen" role="status" aria-live="polite"/, 'başlangıç yüklenmesi ekran okuyucuya duyurulmuyor');
  assert.match(frontend, /if \(!data\) return <main className="loading-screen" role="alert"/, 'yükleme hatası sonsuz loading ekranına düşmemeli');
  assert.match(frontend, /inert=\{mobileViewport && !sidebarOpen \? true : undefined\}/, 'kapalı mobil menü inert değil');
});

test('sidebar responsive sözleşmesi 820px sınırında tek ve klavye erişilebilir olmalı', () => {
  const breakpoint = frontend.match(/const MOBILE_SHELL_MEDIA_QUERY = ['"]\(max-width: (\d+)px\)['"];/);
  assert.ok(breakpoint, 'mobil shell breakpoint sözleşmesi tanımlı değil');
  assert.equal(Number(breakpoint[1]), 820, 'mobil shell breakpoint sözleşmesi 820px değil');
  assert.match(frontend, /window\.matchMedia\(MOBILE_SHELL_MEDIA_QUERY\)/, 'EnhancedShell ortak breakpoint sözleşmesini kullanmıyor');
  assert.doesNotMatch(frontend, /matchMedia\(['"]\(max-width: 900px\)['"]\)/, '900px eski mobil breakpoint kullanımı kaldı');
  for (const [width, mobile] of [[320, true], [390, true], [768, true], [820, true], [900, false], [1024, false]]) {
    assert.equal(width <= Number(breakpoint[1]), mobile, `${width}px shell davranışı breakpoint sözleşmesiyle çelişiyor`);
  }
  assert.match(css, /@media\s*\(max-width:\s*820px\)[\s\S]*\.sidebar\s*\{[\s\S]*transform:\s*translateX\(-105%\)/, '820px altında sidebar drawer davranışı yok');
  assert.match(css, /@media\s*\(max-width:\s*820px\)[\s\S]*\.sidebar\.is-open\s*\{[\s\S]*transform:\s*translateX\(0\)/, '820px altında açık sidebar görünür değil');
  assert.match(frontend, /window\.addEventListener\('keydown', onKeyDown\)/, 'mobil menü Escape klavye dinleyicisi yok');
  assert.match(frontend, /if \(event\.key === 'Escape'\) setSidebarOpen\(false\)/, 'mobil menü Escape ile kapanmıyor');
  assert.match(frontend, /aria-hidden=\{mobileViewport && !sidebarOpen \? true : undefined\}/, 'kapalı mobil sidebar aria-hidden değil');
  assert.match(frontend, /inert=\{mobileViewport && !sidebarOpen \? true : undefined\}/, 'kapalı mobil sidebar inert değil');
  assert.match(frontend, /aria-label="Menüyü aç" aria-controls="workspace-sidebar" aria-expanded=\{sidebarOpen\}/, 'mobil menü düğmesi klavye/yardımcı teknoloji durumunu taşımıyor');
});

test('bildirim, mesaj ve yardım akışları bağımsız durumları korumalı', () => {
  const notificationStart = frontend.indexOf('function NotificationCenter');
  const notificationEnd = frontend.indexOf('function AuthorsModule', notificationStart);
  const messagesStart = frontend.indexOf('function MessagesModule');
  const messagesEnd = frontend.indexOf('function HelpModule', messagesStart);
  const helpStart = messagesEnd;
  const helpEnd = frontend.indexOf('function AnnouncementsModule', helpStart);
  assert.ok(notificationStart >= 0 && notificationEnd > notificationStart, 'bildirim merkezi bulunamadı');
  assert.ok(messagesStart >= 0 && messagesEnd > messagesStart, 'mesaj modülü bulunamadı');
  assert.ok(helpStart >= 0 && helpEnd > helpStart, 'yardım modülü bulunamadı');
  const notification = frontend.slice(notificationStart, notificationEnd);
  const messages = frontend.slice(messagesStart, messagesEnd);
  const help = frontend.slice(helpStart, helpEnd);
  assert.match(notification, /document\.addEventListener\('pointerdown'/, 'bildirim dış tıklama kapanışı yok');
  assert.match(notification, /requestAnimationFrame\(focusFirstControl\)/, 'bildirim açılış odağı yok');
  assert.match(notification, /returnTarget\?\.isConnected\) returnTarget\.focus\(\)/, 'bildirim kapanış odağı yok');
  assert.match(notification, /retryingIds/, 'bildirim retry çift gönderim kilidi yok');
  assert.match(notification, />Yeniden dene<\/button>/, 'bildirim hata retry eylemi yok');
  assert.match(messages, /messagesLoading/, 'mesaj bağımsız loading durumu yok');
  assert.match(messages, /messagesError/, 'mesaj bağımsız hata durumu yok');
  assert.match(help, /articlesLoading[\s\S]*requestsLoading/, 'yardım makale/talep loading durumları ayrılmamış');
  assert.match(help, /articlesError[\s\S]*requestsError/, 'yardım makale/talep hata durumları ayrılmamış');
});

test('iletişim formları çift gönderime karşı busy kilidi ve tekrar deneme akışı taşımalı', () => {
  const notificationStart = frontend.indexOf('function NotificationCenter');
  const notificationEnd = frontend.indexOf('function AuthorsModule', notificationStart);
  const messagesStart = frontend.indexOf('function MessagesModule');
  const messagesEnd = frontend.indexOf('function HelpModule', messagesStart);
  const helpStart = messagesEnd;
  const helpEnd = frontend.indexOf('function AnnouncementsModule', helpStart);
  const announcementsStart = helpEnd;
  const announcementsEnd = frontend.indexOf('function LibraryModule', announcementsStart);
  const libraryStart = announcementsEnd;
  const libraryEnd = frontend.indexOf('function NotificationsModule', libraryStart);
  const notification = frontend.slice(notificationStart, notificationEnd);
  const messages = frontend.slice(messagesStart, messagesEnd);
  const help = frontend.slice(helpStart, helpEnd);
  const announcements = frontend.slice(announcementsStart, announcementsEnd);
  const library = frontend.slice(libraryStart, libraryEnd);

  assert.match(notification, /markingReadIdsRef[\s\S]*markingReadIds/, 'bildirim okundu işlemi per-item busy kilidi taşımıyor');
  assert.match(notification, /disabled=\{markingRead\}[\s\S]*Kaydediliyor…/, 'bildirim okundu düğmesi busy etiketi taşımıyor');
  assert.match(notification, /actionError[\s\S]*İşlem düğmesini kullanarak tekrar deneyebilirsin/, 'bildirim işlem hatası aynı satırdan tekrar denemeyi açıklamıyor');
  assert.match(notification, /finally \{[\s\S]*markingReadIdsRef\.current\.delete/, 'bildirim hatadan sonra kilidi kaldırmıyor');

  assert.match(messages, /createThreadBusyRef[\s\S]*if \(!participantId \|\| createThreadBusyRef\.current\) return/, 'yeni mesaj dizisi senkron submit kilidi taşımıyor');
  assert.match(messages, /sendMessageBusyRef[\s\S]*if \(!selected \|\| !body\.trim\(\) \|\| messagesLoading \|\| sendMessageBusyRef\.current\) return/, 'mesaj gönderimi senkron submit kilidi taşımıyor');
  assert.match(messages, /disabled=\{creatingThread\}[\s\S]*Oluşturuluyor…/, 'yeni mesaj dizisi busy etiketi taşımıyor');
  assert.match(messages, /disabled=\{sendingMessage \|\| messagesLoading\}[\s\S]*Gönderiliyor…/, 'mesaj gönderimi busy etiketi taşımıyor');
  assert.match(messages, /sendError[\s\S]*Mesaj gönderilemedi/, 'mesaj gönderim hatası formun yanında korunmuyor');
  assert.match(messages, /finally \{ createThreadBusyRef\.current = false; setCreatingThread\(false\); \}/, 'mesaj dizisi hatadan sonra tekrar denenebilir değil');
  assert.match(messages, /finally \{ sendMessageBusyRef\.current = false; setSendingMessage\(false\); \}/, 'mesaj gönderimi hatadan sonra tekrar denenebilir değil');

  assert.match(help, /submitBusyRef[\s\S]*if \(submitBusyRef\.current\) return/, 'yardım talebi senkron submit kilidi taşımıyor');
  assert.match(help, /disabled=\{submitting\}[\s\S]*Gönderiliyor…/, 'yardım talebi busy etiketi taşımıyor');
  assert.match(help, /finally \{ submitBusyRef\.current = false; setSubmitting\(false\); \}/, 'yardım talebi hatadan sonra tekrar denenebilir değil');

  assert.match(announcements, /createBusyRef[\s\S]*if \(createBusyRef\.current\) return/, 'duyuru oluşturma senkron submit kilidi taşımıyor');
  assert.match(announcements, /acknowledgingIdsRef[\s\S]*acknowledge/, 'duyuru okundu işlemi per-item kilit taşımıyor');
  assert.match(announcements, /disabled=\{creating\}[\s\S]*Yayınlanıyor…/, 'duyuru oluşturma busy etiketi taşımıyor');
  assert.match(announcements, /disabled=\{item\.isRead \|\| acknowledging\}[\s\S]*Kaydediliyor…/, 'duyuru okundu busy etiketi taşımıyor');
  assert.match(announcements, /finally \{ createBusyRef\.current = false; setCreating\(false\); \}/, 'duyuru hatadan sonra tekrar denenebilir değil');

  assert.match(library, /createBusyRef[\s\S]*if \(createBusyRef\.current\) return/, 'kütüphane kaydı senkron submit kilidi taşımıyor');
  assert.match(library, /disabled=\{creating\}[\s\S]*Yayınlanıyor…/, 'kütüphane kaydı busy etiketi taşımıyor');
  assert.match(library, /finally \{ createBusyRef\.current = false; setCreating\(false\); \}/, 'kütüphane kaydı hatadan sonra tekrar denenebilir değil');
});

test('profil müsaitlik aralıkları etiketlenebilir ve pasifleştirilebilir olmalı', () => {
  const start = frontend.indexOf('function ProfileBase');
  const end = frontend.indexOf('function Settings', start);
  assert.ok(start >= 0 && end > start, 'profil formu bulunamadı');
  const profile = frontend.slice(start, end);
  assert.match(profile, /item\.label \?\? ''/, 'müsaitlik etiketi formda tutulmuyor');
  assert.match(profile, /item\.isActive !== false/, 'müsaitlik aktif durumu formda tutulmuyor');
  assert.match(profile, /type="checkbox"[^>]+checked=\{item\.isActive !== false\}/, 'müsaitlik pasifleştirme kontrolü yok');
  assert.match(profile, /Uygunluk etiketi/, 'etiket alanı erişilebilir değil');
  assert.match(profile, /is-inactive/, 'pasif aralık görsel olarak ayırt edilmiyor');
});
