# Cycle 8 — Editoryal Sistem Mimarı Denetim Raporu

**Görev:** Work → Project → ProjectService → Operation → EditorTask → FileVersion → QualityCheck → Review → RevisionRound → DeliveryEvent zincirini üretim kabul sözleşmesine dönüştürmek  
**Tarih:** 16 Aralık 2026  
**Kod değişikliği:** Yapılmadı. Yalnızca yeni sözleşme ve bu rapor oluşturuldu.  
**Karar:** **NO-GO — sözleşme ayrıntılandırıldı, uygulama ve kanıt kapıları açık.**

## 1. Sonuç

Kanonik zincir sözleşmesi [`backend/EDITORIAL-CANONICAL-CHAIN.md`](../backend/EDITORIAL-CANONICAL-CHAIN.md)
dosyasında donduruldu. Belge; varlık sınırlarını, service snapshot/version
semantiğini, owner/reviewer separation-of-duty’yi, DoR/DoD kapılarını, immutable
FileVersion ve clean scan’i, kalite/review/revizyon/teslim akışını, izinleri,
DTO/`allowedActions`, HTTP 409 ve audit kurallarını ve gerçek PostgreSQL fixture
kabulünü kapsıyor.

Bu çalışma sistemi canlıya hazır ilan etmiyor. Mevcut kanıt, zincirin tablo
iskeletinin bulunduğunu; fakat güvenilir, kalıcı ve uçtan uca çalışan üretim
zincirinin henüz kurulmadığını gösteriyor.

## 2. İncelenen kanıt

### Doğrudan görülen mevcut davranış

- `backend/EDITORIAL-SLICE-CONTRACT.md`, ilk dikey dilimin yalnız EditorTask
  progress/progressNote mutation’ı ve ayrı status transition command’ı olduğunu;
  `If-Match`, safe 404, audit ve rollback beklentilerini tanımlıyor.
- `backend/001_core.sql`, Work, Project, ProjectService, ProjectOperation,
  EditorTask, FileVersion, Review, QualityCheck ve audit temel tablolarını
  tanımlıyor.
- `backend/002_calendar_workshop_delivery.sql`, Operation dependency,
  RevisionRound, deliverable, DeliveryEvent, takvim ve workshop tablolarını
  tanımlıyor.
- `backend/src/task-service.ts`, genel PATCH whitelist’ini yalnız `progress` ve
  `progressNote` ile sınırlıyor; status, owner, reviewer, dosya ve teslim
  alanları bu command’dan yazılamıyor.
- `backend/src/transition-service.ts`, `blocked` ve `waiting_for_input` için
  ayrı kayıt gerektiğini; `in_progress → ready_for_review` geçişinin çıktı ve
  DoD kanıtı olmadan kapalı olduğunu gösteriyor. Ancak bu kanıtlar henüz gerçek
  FileVersion/QualityCheck/Review zincirine bağlanmış değil.
- `backend/src/http.ts` ve dinamik route yalnız EditorTask GET/PATCH/transition
  yüzünü bağlıyor; kanonik zincirin service, artifact, quality, review, revision
  veya delivery command’ları yok.
- `backend/src/postgres-repository.ts`, aynı checked-out client üzerinde
  transaction ve version kontrollü task update yapıyor; audit ise doğrudan
  `audit_event` tablosuna INSERT ediliyor.
- `backend/003_security_enforcement.sql`, `eb_app` için doğrudan audit INSERT
  yetkisi veriyor. Bu, güvenilir append function ve actor/workspace sınırıyla
  çelişiyor.
- `agent_notes/cycle7-05-ceo-gate.md`, gerçek PostgreSQL/RLS/trusted audit,
  kalıcı frontend, editoryal zincir, dosya güvenliği ve gerçek negatif fixture
  eksikliği nedeniyle VETO/NO-GO kararı veriyor.

### Kanıtlanmayan veya eksik kalanlar

1. `catalog_snapshot` var; fakat kabul sonrası immutable snapshot version/hash ve
   amendment semantiği yok.
2. FileVersion’da `scan_status` var; immutable content/metadata, scan history,
   artifact scope ve signed access kapıları yok.
3. Operation’da input/output FileVersion ID’leri var; EditorTask çıktısının,
   QualityCheck’in ve Review’in belirli dosya sürümüne bağlandığı tam model yok.
4. QualityCheck operation + code seviyesinde; FileVersion target, definition
   version ve evidence semantiği yok.
5. Review tablosu status/reviewer/version taşıyor; immutable karar/finding ve
   target version geçmişi yok.
6. RevisionRound round numarası taşıyor; kaynak review, snapshot’tan gelen limit,
   açık round tekilliği ve override audit’i yok.
7. DeliveryEvent’in idempotency key/hash, outbox ve retry/reconciliation modeli
   yok.
8. HTTP/API yüzeyi EditorTask ile sınırlı; chain DTO, projection redaction ve
   server-derived `allowedActions` yok.
9. `003_security_enforcement.sql` doğrudan audit INSERT’i veriyor; Cycle 7 CEO
   gate’inin istediği trusted append sınırı uygulanmış değil.
10. PostgreSQL integration kapısı ortam yokluğunda skip ediliyor; bu gerçek
    üretim güvenlik kanıtı değildir.

## 3. Kanıt ve varsayım ayrımı

### Kanıt

Yukarıdaki mevcut davranışlar dosyalardan doğrudan okunmuştur. Bu nedenle mevcut
release hükmü, ürün kararı beklenmeden de NO-GO’dur: chain command’ları, DB
izolasyonu, trusted audit ve gerçek fixture yoktur.

### Mimari karar olarak sözleşmeye alınanlar

- Hizmet kabulünde katalog verisi immutable snapshot + hash olarak dondurulur.
- `version` concurrency version’ıdır; `snapshotVersion` hizmet kapsamı
  version’ıdır.
- Reviewer; service owner, operation/task assignee ve review request sahibinden
  farklıdır. Waive, self-approve değildir.
- Temiz taranmamış FileVersion review/quality/delivery kapılarına giremez.
- Yeni dosya sürümü eski kalite/review kararlarını yeniden kullanamaz.
- `request_changes` atomik olarak RevisionRound açar; round sayısı snapshot’tan
  gelir ve limit dolunca 409 döner.
- Delivery at-least-once dispatch + idempotency key/hash + outbox ile tasarlanır.
- `allowedActions` UI kararı değil, server projection’ıdır.
- Cross-workspace ve görünmeyen kaynaklar safe 404 ile korunur.

### Açık ürün/altyapı varsayımları

- Başlangıç `maxRounds` değeri öneri olarak 2’dir; gerçek hizmet politikaları
  snapshot’ta farklı değer taşıyabilir.
- Object storage, malware scanner, e-posta/portal sağlayıcısı ve recipient
  directory henüz seçilmemiştir.
- `reject` ve `waive` için mevcut SQL enum’larından daha zengin bir review karar
  modeli gerekir.
- Gerçek OIDC sağlayıcısı, RPO/RTO, retention/legal-hold süreleri ve break-glass
  prosedürü ürün/operasyon kararı olarak ayrıca sabitlenmelidir.

Bu varsayımlar uygulamayı planlamak için görünür kılındı; mevcut eksikleri
gizlemek veya release kararını yumuşatmak için kullanılmadı.

## 4. Kabul kriterleri

Kanonik belgede 18 acceptance senaryosu tanımlandı. Özellikle şu kapılar
release’i otomatik durdurur:

- service snapshot’ın katalog değişiminden etkilenmemesi;
- self-review ve cross-workspace erişimin reddedilmesi;
- pending/rejected dosyanın review/delivery’ye girememesi;
- QualityCheck’in dosya sürümüne bağlı olması;
- progress 100 olsa bile gerçek DoD kanıtı olmadan review’a geçilememesi;
- `request_changes` sonrası yeni revision round ve yeni review gerekliliği;
- revision limitinin 409 ile kapanması;
- aynı Delivery idempotency key’inin iki side effect üretmemesi;
- aynı ETag ile yarışan iki mutation’dan yalnız birinin başarılı olması;
- audit/outbox hatasında bütün mutation’ın rollback olması;
- owner ve team summary projection’larının hassas veri ayrımı;
- refresh sonrası state’in gerçek DB’den yeniden üretilebilmesi.

Bu testler Memory adapter’da geçse bile gerçek PostgreSQL, RLS, role privilege,
trusted context ve pool reuse testleri geçmeden kabul edilmiş sayılmayacak.

## 5. Sıralı uygulama planı

1. **Sözleşme + kırmızı testler:** DTO, error, action ve sentetik chain fixture’ını
   tek kaynakta sabitle.
2. **Şema bütünlüğü:** snapshot/amendment, artifact links, target FileVersion,
   quality evidence, review decision, revision source/limit, delivery idempotency
   ve outbox tablolarını migration ile kur.
3. **Dosya güvenliği:** immutable object/version, clean scan callback, scan history,
   signed access, retention/legal hold ve app delete kapısını tamamla.
4. **DB güvenliği:** gerçek PostgreSQL’de RLS/FORCE RLS, NOBYPASSRLS runtime role,
   trusted context ve append-only audit function’ı uygula.
5. **Domain command’ları:** service accept/amend → operation/task DoR/DoD → file
   scan → quality → review → revision → delivery sırasını ayrı command’larla bağla.
6. **API projection:** canonical chain GET, role redaction, DTO, ETag,
   `allowedActions`, 401/404/409 ve idempotency davranışını yayınla.
7. **Frontend persistence:** mock/in-memory kritik mutation’ları kaldır; gerçek
   loading/error/permission/conflict/refresh yüzlerini bağla.
8. **Atölye/takvim:** owner’ın cohort, öğrenci, gün/saat ve haftalık plan akışını
   hassas data policy ile gerçek DB’ye bağla; ortak görünümü redakte et.
9. **CI/operasyon:** integration skip’i fail’e çevir, migration/restore, outbox
   retry, alert, retention, incident ve pilot rollback tatbikatını yap.
10. **CEO gate:** dört persona ile bir haftalık test ve 10 maddelik release
    checklist’in tamamı kanıtlanmadan canlı veriye geçme.

Her madde için tamamlanma kanıtı; çalışan kod, gerçek test çıktısı, negatif test,
audit/permission gözlemi ve gerekiyorsa browser refresh davranışını birlikte
göstermelidir.

## 6. Son denetçi hükmü

**VETO / NO-GO.**

Bu Cycle 8 işi, sistemin eksiklerini daha görünür ve uygulanabilir hâle getirdi;
üretim açığını kapatmadı. İlk gerçek kabul hedefi, dört hizmet scope’lu sentetik
`Kediler` işini PostgreSQL üzerinde snapshot’tan idempotent delivery’ye kadar
geçirmek ve aynı anda iki workspace, iki oturum, stale ETag, self-review,
unclean file, revision limit ve audit failure negatif testlerini geçirmektir.

Kanonik sözleşmenin zorunlu kapıları uygulanıp test edilmeden:

- gerçek manuscript, öğrenci/veli veya müşteri verisi yüklenmeyecek;
- yalnız görsel prototipin yeşil olması backend hazır anlamına gelmeyecek;
- “tamamlandı” veya “canlıya hazır” release ifadesi kullanılmayacak.
