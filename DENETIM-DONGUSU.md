# Editör Bakış — Sürekli Denetim ve Teslim Panosu

**Döngü:** 1 · Kullanıcı personası + CEO/mimar denetimi  
**Durum:** Aktif  
**Yönetici:** Ana Codex ajanı  
**Son doğrulama:** 16 Aralık 2026

## Çalışma protokolü

Her turda şu sıra korunur:

1. Uzman veya deneyci raporunu topla.
2. Bulguyu mevcut kod, ekran ve dokümanla yeniden üret.
3. `blocker/high/medium/low` olarak sınıflandır.
4. Doğru bulguya görev aç ve sorumlu ata.
5. Düzeltmeyi uygula.
6. Aynı senaryoyu tekrar çalıştır.
7. Release gate’i güncelle; açık risk varsa canlıya hazır deme.

## Döngü 1 aktif ajanları

- Editoryal editör: `tester-01-editor.md`
- Atölye editörü: `tester-02-atolye.md`
- Baş editör/reviewer: `tester-03-review.md`
- Operasyon koordinatörü: `tester-04-operasyon.md`
- 17 yıllık yazılım/mimari CEO: `ceo-architect-review.md`

## Yönetici tarafından yeniden üretilen ilk bulgu

| Önem | Alan | Kanıt | Karar |
|---|---|---|---|
| High / yeniden doğrulama gerekli | Yeni iş akışı | İlk taramada `＋ Yeni iş` tıklaması `#/isler/2` iş detayına düşmüş göründü; tekrar taramada modal doğru açıldı. | Kalıcı blocker kabul edilmedi; paralel tarayıcı ve ortak sekme etkisi olarak kayda alındı. Yeni iş akışı yeniden test edilmeye devam edecek. |

Bu bulgu iki farklı taramada farklı sonuç verdiği için dürüstçe `flaky / yeniden üretim gerekli` olarak tutuluyor; kesin hata gibi raporlanmıyor.

## Döngü 1 — doğrulanmış düzeltmeler

- [x] `currentUser` kaynağı eklendi; “Benim işlerim” ve kişisel takvim Ömer bağlamından türetiliyor.
- [x] Editör sahibi filtresi gerçek `filteredJobs` akışına bağlandı; sonuç sayısı dinamik.
- [x] Genel yeni iş formundan eğitim hizmetleri ve Yayın Yolu kaldırıldı; editoryal hizmetler bağlamında kaldı.
- [x] İş sahibi için `Düzenle` ve `Durumu değiştir` akışı açıldı; başkasının işinde salt-okunur açıklaması gösteriliyor.
- [x] Route değişiminde açık modal temizleniyor.
- [x] Takvim ekip görünümünde başlık/özel ayrıntı redakte ediliyor.
- [x] Yönetici/ekip Atölyeler görünümü öğrenci adlarını basmıyor; yalnız kapasite, zaman ve redakte özet gösteriyor.
- [x] Başkasının işinde görev checkbox’ları ve özel not eylemi salt-okunur hale getirildi.
- [x] Bu düzeltme turu sonrası tarayıcı konsolunda hata yok: `0 errors`.

## Döngü 1 — açık P0/P1 riskleri

- [ ] Görev checkbox’ları ve not alanları kalıcı state/audit mutation’ına bağlanmalı; salt-okunur görünüm prototipte düzeltildi.
- [ ] Atölye kohort/oturum/öğrenci/haftalık plan rotaları ve sahiplik projeksiyonu kurulmalı.
- [ ] Dosya sürümü → kalite → bağımsız review → revizyon → teslim zinciri kurulmalı.
- [ ] Takvim etkinlik ekleme, çakışma ve erteleme akışı bağlanmalı.
- [ ] Backend auth/policy/audit/file-retention omurgası ve negatif test fikstürü kurulmalı.

## Döngü 1 son kontrolü

Beş ajanın ikinci görev turu tamamlandı. Raporlar:

- `next-01-identity-ownership.md`
- `next-02-workshop-slice.md`
- `next-03-editorial-slice.md`
- `next-04-operations-slice.md`
- `next-ceo-release-plan.md`

Yönetici doğrulaması:

- `/` kişisel iş kuyruğu artık `currentUser` ile türetiliyor.
- `/isler` içindeki `Bana ait` ve editör filtresi sonuçları değiştiriyor.
- `/isler/6` sahibi için düzenle/durum akışları açılıyor; `/isler/2` başkasının işinde salt-okunur uyarısı veriyor.
- `/takvim` kişisel görünümde yalnız kendi ayrıntısını, ekip görünümünde redakte özet gösteriyor.
- `#/yayinyolu` içerik ekranı yerine ayrı ürün/faz mesajı veriyor.
- Klavye odaklanabilir route yüzeyleri ve modal Escape davranışı eklendi.
- Playwright konsol kontrolü: 0 hata.

**Release kararı:** NO-GO. Görsel prototipte P0 iyileşme var; gerçek sistem için policy, kalıcı veri, audit, dosya ve atölye güvenlik dilimleri hâlâ eksik.

## Release gate

- [ ] Dört persona kendi ana işini baştan sona tamamlayabiliyor.
- [ ] Her birincil düğme doğru akışa gidiyor; sahte buton yok.
- [ ] “Benim alanım / ekip özeti / salt okunur / yetkisiz” ayrımı gerçek davranışla tutarlı.
- [ ] Çoklu hizmet, operasyon, görev, review, kalite, revizyon ve teslim zinciri gezilebilir.
- [ ] Atölye kohort, oturum, haftalık plan, yoklama, ödev, geri bildirim ve rıza akışı gezilebilir.
- [ ] Negatif yetki senaryoları UI ve ileride API sözleşmesi seviyesinde tanımlı.
- [ ] Loading, empty, error, permission, mobile ve keyboard akışları doğrulandı.
- [ ] CEO/mimar canlıya çıkış itirazlarını kapattı veya açık riskleri yazılı olarak onayladı.

## Durum kuralı

Bu dosyadaki release gate tamamlanmadan sistem canlıya hazır kabul edilmez. Bir rapor eksik veya doğrulamasızsa durum `active` kalır; sorun görünmez yapılmaz.

## Döngü 2 — persona retest sonucu

İkinci tur raporları:

- `agent_notes/cycle2-01-editor-retest.md`
- `agent_notes/cycle2-02-workshop-retest.md`
- `agent_notes/cycle2-03-review-retest.md`
- `agent_notes/cycle2-04-operations-retest.md`
- `agent_notes/cycle2-ceo-gate.md`

Geçenler: kişisel iş/takvim bağlamı, iş sahibi filtresi, sahip olunan işte düzenleme,
başkasının işinde salt-okunur sınır, ekip takvimi redaksiyonu, klavye/modal sınırları
ve editoryal yeni iş kapsamı.

CEO’nun kapattığı karar yoktur. Atölye eylemleri statik/no-op, proje detayı kanonik
review/quality/revision/delivery zincirine bağlı değil, bildirim/erişim/audit yüzleri
eksik, SQL uygulanmamış ve gerçek auth/policy handler’ı yoktur. Durum **NO-GO**.

## Döngü 3 — ilk backend domain dilimi

Beş ajana şu rapor görevleri verildi ve yönetici geri bildirimi gönderildi:

- `agent_notes/review-backend-slice-01.md`
- `agent_notes/review-backend-slice-02.md`
- `agent_notes/review-backend-slice-03.md`
- `agent_notes/review-backend-slice-04.md`
- `agent_notes/review-backend-slice-ceo.md`

Uygulanan güvenli çekirdek:

- `backend/src/policy.ts`: workspace + assignee default-deny kararı.
- `backend/src/task-service.ts`: yalnız `progress`/`progressNote` PATCH, mass-assignment reddi.
- `backend/src/transition-service.ts`: status transition’ı ayrı command; çıktı/DoD olmadan review kapısı kapalı.
- `backend/src/http.ts`: 401/404/400/409/428 sözleşmesi ve correlation ID.
- `backend/tests/vertical-slice.test.mjs`: 14 domain testi yeşil.
- `backend/EDITORIAL-SLICE-CONTRACT.md`: kanonik komut ve kabul sözleşmesi.

Ajan veto/eksikleri yönetici kararıyla işlendi: SQL migration henüz çalıştırılmadığı,
gerçek session/Route Handler/PostgreSQL transaction/append-only audit bulunmadığı için
bu dilim yalnız domain contract kanıtıdır; canlı sistem kanıtı değildir. Yeni hedef:
`UI → gerçek Route Handler → session/policy → PostgreSQL transaction → audit → UI retest`.

### Döngü 3.1 — CEO P0 düzeltmesi

CEO’nun retestinde yakalanan `visibleFields` response sızıntısı düzeltildi ve negatif
assert eklendi. Ayrıca PostgreSQL repository portu, exception rollback, güvenli 500
ve `003_security_enforcement.sql` eklendi. Son doğrulama: `npm test` toplam 15 testte **14 geçti / 1 atlandı**.

Kalan veto: bu kod henüz gerçek session/OIDC, çalışan migration, DB append-only rol
testi veya canlı Route Handler değildir. CEO’nun son raporu `agent_notes/review-backend-release-gate-03.md`.
Repository sorgusuna session workspace kapsamı ve `FOR UPDATE` kilidi, cross-workspace
negatif testine eklendi; gerçek DB çalıştırması olmadığı için release gate değişmedi: **NO-GO**.

### Döngü 3.2 — Route Handler, OIDC ve migration çalıştırıcı

Yönetici tarafından eklenen ve derlenen omurga:

- `backend/src/app/api/editor-tasks/[taskId]/route.ts`: gerçek Next.js GET/PATCH/transition adaptörü.
- `backend/src/oidc-session.ts`: JWKS imzası, issuer/audience/exp doğrulaması ve aktif DB üyeliği.
- `backend/scripts/migrate.mjs`: checksum kontrollü, her migration için ayrı transaction kullanan çalıştırıcı.
- `backend/tests/postgres.integration.mjs`: gerçek veritabanı değişkeni yoksa açıkça skip eden, bağlandığında migration/audit şemasını doğrulayan integration gate.

Doğrulama: `npm run typecheck` geçti; `npm test` 15 testte 14 geçti ve 1 testi
`EDITORBAKIS_DATABASE_URL` bulunmadığı için bilinçli olarak atladı; `npm run next:build`
Route Handler’ı derledi. 4174 üzerindeki anonim/eksik-konfigürasyon çağrısı güvenli
500 ve request ID döndürüyor. Gerçek PostgreSQL, gerçek OIDC sağlayıcısı, migration
uygulaması ve authenticated request kanıtı olmadığı için **NO-GO** korunur.

CEO gate 04’ün ek bulgusu olarak PostgreSQL repository’sindeki `UPDATE` ve conflict
version sorguları da workspace kapsamını kendi SQL koşullarına taşıyacak şekilde
güçlendirildi. Sonrasında `npm test` 15 testte 14 geçti / 1 atlandı ve Next build
başarılı oldu. Bu statik/derleme kanıtı gerçek DB entegrasyonu yerine geçmediği için
release kararı hâlâ **NO-GO**’dur.

Migration runner paralel çalıştırma yarışını azaltmak için PostgreSQL’in iki-tamsayılı
advisory lock imzası ile güncellendi. Bu da gerçek PostgreSQL’de çalıştırılmış bir kanıt değildir; lock,
checksum, rollback ve restore tatbikatı canlı DB üzerinde ayrıca doğrulanacaktır.

## Döngü 5 — canlı marka diliyle frontend retouch

Kullanıcının tasarım geri bildirimi üzerine frontend ajanına canlı referans ailesi
verildi: Keşfet, Yayın Yolu başlangıç, Denemeler, Fikir Masası, Sıralama ve aynı
ailenin Yazar Sesleri/Yayınevleri/Rehber/Haberler yüzleri. Referans CSS token’ları
okundu; admin paneline masaüstü çalışma sistemi sınırı korunarak aktarıldı.

Uygulanan frontend güncellemesi:

- `prototype/index.html` içine Editör Bakış’ın krem/mürekkep/sarı/mor/mercan/yeşil
  token’larıyla ayrı bir görsel sistem katmanı eklendi.
- Soluk SaaS kart görünümü azaltıldı; güçlü mürekkep çizgileri, sarı çalışma bandı,
  mor eylem yüzeyi, anlamlı durum renkleri ve Newsreader başlık hiyerarşisi eklendi.
- Dashboard, İşler, iş detayı, Takvim ve Atölyeler aynı marka ritmine alındı.
- Mobilde dört ana alana hızlı erişim yüzeyi ve görünür focus/reduced-motion kuralları
  korunarak eklendi.

Yönetici karşı kontrolü:

- 1440×900 dashboard ve iş detayı render edildi.
- 390×844 iş detayı render edildi; yatay taşma gözlenmedi.
- `/`, `/isler`, `/isler/6`, `/takvim`, `/atolyeler` ve bilinmeyen rota gezildi.
- Playwright console: **0 error / 0 warning**.

Frontend görsel kapısı bu turda **PASS — prototype** seviyesinde. Ayrıntılı tasarım
teslimi: [cycle5 frontend redesign](agent_notes/cycle5-04-frontend-redesign.md).
Bunun gerçek API,
loading/error/conflict, kalıcı veri veya yetki kanıtı olmadığı UX ajanı raporunda da
belirtildi: [cycle5 UX/state](agent_notes/cycle5-01-ux-state.md). Editoryal zincir
raporu tam hizmet → dosya → kalite → review → revizyon → teslim hattını hâlâ blocker
olarak tutuyor: [cycle5 editorial chain](agent_notes/cycle5-04-editorial-chain.md).

## Döngü 5 — güvenlik ve atölye sözleşmesi

- [DB/security gate](agent_notes/cycle5-02-db-security.md): RLS/tenant isolation,
  audit actor spoofing, role ownership, backup/restore ve gerçek PostgreSQL fixture’ı
  P0/P1 blocker olarak kaldı.
- [RLS/audit taslağı](agent_notes/cycle5-02-rls-audit-design.md): uygulanabilir
  trusted context ve append function sözleşmesi hazırlandı; uygulanmış güvenlik
  kanıtı değildir.
- [Workshop/calendar slice contract](backend/WORKSHOP-CALENDAR-SLICE-CONTRACT.md):
  owner-only öğrenci hassasiyeti, haftalık plan, consent/retention, timezone,
  conflict ve reschedule kapıları tanımlandı; Route Handler/DB entegrasyonu BLOCKED.

Bu tur frontend estetik kapısını iyileştirdi; backend ve veri güvenliği kapıları
kapanmadığı için genel release kararı değişmedi: **NO-GO**.

## Döngü 4 — son UI retest ve yönetici karşı kontrolü

Deneyci raporları:

- `agent_notes/cycle3-02-workshop-retest.md`
- `agent_notes/cycle3-03-review-retest.md`
- `agent_notes/cycle3-04-operations-retest.md`

Yönetici, ortak sekme/port karışmasını ayıklamak için `127.0.0.1:4173` üzerinde
taze tarayıcıyla tekrar kontrol etti:

- `/atolyeler` ekip özetinde `Deniz A.` görünmüyor; currentUser Ömer için öğrenci adları redakte.
- `/isler/6` Notlar → `Not ekle` gerçek modal açıyor; özel not formu var.
- `/isler/6` `Projeye ekle` artık yeni iş formuna gitmiyor; mevcut işe hizmet picker açıyor.
- `#/not-a-route` artık dashboard’a sessiz düşmüyor; “Sayfa bulunamadı” ve geri dönüş linkleri var.
- Mobil menüde `aria-expanded`/etiket, nav’da `aria-current` doğrulandı; temiz taze taramada console error/warning yok.

Bazı deneyci çıktıları bu düzeltmelerden önceki farklı port/sekme durumunu okuduğu için
çelişen bulgular yönetici taze taramasıyla yeniden sınıflandırıldı. Atölye eylemleri,
takvim ekleme/erteleme, loading/error state’leri ve gerçek backend entegrasyonu hâlâ
açık blocker’dır; **NO-GO** değişmedi.

## Döngü 7 — frontend etkileşim kapısı, workshop domain ve release veto

Kullanıcının canlı `/yayin-yolu/...` referanslarıyla başlayan frontend uzman turu ve
beşli yönetici delegasyonu tamamlandı:

- [Frontend kabul raporu](agent_notes/cycle7-01-frontend.md): modal focus trap/restore,
  route-scoped arama, empty CTA, hafta/ay görünümü, takvim ileri/geri/Bugün ve 390/1440
  responsive kontrolleri geçti. Prototype seviyesi **GO**.
- [Workshop domain raporu](agent_notes/cycle7-02-workshop-domain.md): owner/grant
  hassas projection, redaction, weekly close, attendance/homework/feedback, timezone,
  half-open conflict, reschedule ve audit rollback saf domain testleri geçti.
- [Security gate](agent_notes/cycle7-03-security-gate.md): migration runner ve
  integration gate sertleşti; gerçek PostgreSQL olmadığından RLS, FORCE RLS, trusted
  context, append function, role ownership ve cross-workspace negatif kanıtı yok.
- [CEO gate](agent_notes/cycle7-05-ceo-gate.md): 10 maddelik veto checklist yeniden
  doğrulandı; görsel prototip güçlü olsa da ürün release kararı **VETO / NO-GO**.
- [Dört persona retesti](agent_notes/cycle7-testers.md): modal, arama boş durumu,
  takvim gezinmesi ve redaction geçti; etkinlik ekleme/detay no-op, gerçek owner
  akışı, kalıcılık ve bağımsız exact viewport/console kanıtı açık blocker.

Yönetici doğrulaması:

- `npm test`: **27 toplam / 26 geçti / 0 hata / 1 PostgreSQL skip**.
- `npm run typecheck`: **PASS**.
- `npm run next:build`: **PASS**; `/api/editor-tasks/[taskId]` derlendi.
- 4173 taze taraması: altı rota masaüstü ve mobilde yatay taşmasız, modal ilk focus +
  trap + Escape restore geçiyor, takvim hafta/ay başlığı ve gezinmesi gerçek state
  değiştiriyor, console hata sayısı 0.

Cycle 7’nin kapanan kapıları prototype ve pure-domain seviyesindedir. Gerçek öğrenci,
veli, manuscript veya müşteri verisi hâlâ yüklenemez. Sıradaki yönetici hedefi:
izole PostgreSQL fixture’ı ile RLS/trusted audit omurgasını uygulamak ve ilk kalıcı
editoryal dikey dilimi gerçek Route Handler → policy → DB transaction → audit → refresh
zincirinde kanıtlamaktır.

## Döngü 9 — sürekli ürün yönetimi ve gerçek kullanıcı deneyci kurulu

Kullanıcının “sistem tamamlanana kadar durma” talebiyle döngü yeniden aktif edildi.
Yönetim protokolü ve güncel kanıt panosu [`agent_notes/cycle9-management.md`](agent_notes/cycle9-management.md)
dosyasındadır. Dört mevcut ajan gerçek editör persona’larına yeniden atandı; bağımsız
CEO/baş mimar denetçisi ayrıca çalışıyor. Her bulgu yeniden üretilecek, önemlendirilecek,
sorumluya geri verilecek ve aynı persona tarafından tekrar test edilecek.

Bu döngünün dürüst release kararı: **NO-GO**. Yerel kod/test kapısı geçmiştir; Neon
Production MFA, `005_invitation_delivery.sql` migrasyonu, Vercel SMTP Secret’ı, gerçek
posta teslimatı ve skip olmayan PostgreSQL tenant/RLS kanıtı henüz tamamlanmamıştır.
