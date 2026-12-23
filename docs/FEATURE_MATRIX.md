# Özellik matrisi

Durumlar: `IMPLEMENTED` kodda mevcut, `TESTED` otomatik kontratla doğrulanmış,
`UNVERIFIED` gerçek dış bağımlılık yok, `NEEDS_IMPROVEMENT` görünüm/iş akışı
eksik, `BLOCKED` güvenli biçimde açılmıyor.

| Modül | Durum | Kanıt / not |
|---|---|---|
| Çalışma masası | TESTED | workspace projection ve UI regression testleri |
| Editörler / ekip-yetki | TESTED | team, invitation, grant ve view-as kontratları |
| Çalışmalarım / tüm çalışmalar | TESTED | owner boundary, service catalog ve version kontratları |
| Yazarlar | TESTED | Manager-only API yaşam döngüsüne bağlı yazar UI'sı: sürüm kontrollü düzenleme drawer'ı, duplicate/409 ve 403 mesajları, soft-archive/restore, idempotency, Aktif/Arşiv/Tümü URL filtresi, busy/focus/accessibility kontratları; production DB/browser UNVERIFIED |
| Görevlerim | TESTED | assignee projection ve guarded mutation |
| Kişisel takvim | TESTED | timezone, overlap, version ve UI form kontratları |
| Ortak takvim | TESTED | salt-okunur `SharedCalendarView` kaynak kontratı |
| Atölyeler | TESTED | owner/grant, oturum, öğrenci, katılım, plan ve consent kontratları; sahip editör consent kayıt formu |
| Kişisel/ortak takvim | TESTED | sahiplik ayrımı, salt-okunur ekip özeti, Ay/Hafta/Gün responsive görünümleri |
| Mesaj / yardım / duyuru / kütüphane | TESTED | collaboration route/projection, bağımsız durumlar ve çift gönderim busy kontratları |
| Teslim ve onay | TESTED | admin approval ve delivery state kontratları |
| Hak ediş / izin / belgeler / bildirimler | TESTED | owner-scoped API ve yerel PostgreSQL kontratları |
| Belgelerim indirme | TESTED | Temiz ve private storage olan kayıtların güvenli download href'i UI'da açılıyor |
| Raporlar | TESTED | server-computed self-scope rapor kontratı |
| İş/atölye audit sekmeleri | TESTED | Resource-scoped güvenli audit fonksiyonları, route'lar ve sahip/ekip projeksiyonu UI'a bağlı |
| Rol/yetki/geçici yetki | TESTED | Sabit rol/RBAC, süreli view-as ve grant akışına ek olarak CEO için özel rol oluşturma, arşivleme, sürümlü düzenleme ve izin checkbox yönetimi UI/API’ye bağlı; iş, takvim ve atölye temel route'ları izin kapısından geçiyor |
| Hizmet kataloğu yönetimi | TESTED | `/api/works/catalog` salt-okunur projeksiyon; `/api/admin/catalog` ve `[catalogId]` CEO/baş editör RBAC, RLS, audit, optimistic concurrency, pasif/arşiv yaşam döngüsü ve yönetim formu; temiz yerel PostgreSQL entegrasyonu geçti, production DB UNVERIFIED |
| Platform ayarları / arşiv-kurtarma | TESTED | Aşağıdaki route → yetenek → UI envanteriyle `/api/settings`, oturum yönetimi, iş/atölye/yazar yaşam döngüsü ve katalog arşiv/geri alma yüzeyleri eşleştirildi; yerel DB/browser dış bağımlılıkları ayrıca UNVERIFIED |
| Teslim onayı kapısı | TESTED | Transaction içi approved approval kontrolü ve negatif kontrat testi |
| Eser dosyası yasağı | TESTED | Work-file collection/metadata/download/scan route'ları ortak fail-closed kapsam kapısından 403 döndürüyor; tüm upload sınıfları parse/storage/audit öncesinde reddediliyor, Dosyalar sekmesi kaldırıldı; kişisel/kurumsal belgeler `/api/documents` altında kaldı |
| Gerçek PostgreSQL/RLS | TESTED local | Temiz veritabanında 001–046 migration, RLS, trusted audit, auth, sahiplik, özel rol ve concurrency geçti; production Neon/Vercel kanıtı UNVERIFIED |
| SMTP davet teslimi | UNVERIFIED | kod ve fail-closed kontratı var; gerçek hosting SMTP doğrulanmadı |
| Canlı deploy smoke | UNVERIFIED | `EDITORBAKIS_SMOKE_URL` yok |

## Brif F — route → yetenek → UI envanteri

| Route | Yetenek / RBAC / sürüm | UI yüzeyi | Durum / eksik-ölü-yanlış bağ notu |
|---|---|---|---|
| `GET/PATCH /api/settings` | Kişisel tercihleri okur/günceller; `userVersion` ile optimistic concurrency. `workspace*` alanları yalnız `admin`; 403 ve 409 üretir. | Ayarlar → Kişisel tercihler; CEO Ayarlar → Kurumsal varsayılanlar. | TESTED — Önceki eksik: 409/403 görünür akış yoktu; gerçek PATCH gövdesi, busy/`aria-busy`, açıklama ve yenileme bağlı. |
| `GET /api/settings/sessions` | Kullanıcının aktif oturumlarını, mevcut oturum işaretiyle listeler; `no-store`. | Ayarlar → Açık oturumlar. | TESTED — Önceki eksik yüzey eklendi; loading/empty/error/retry ve mevcut/diğer cihaz ayrımı bağlı. |
| `DELETE /api/settings/sessions/[sessionId]` | Kullanıcının kendi oturumunu kapatır; mevcut oturumsa cookie temizler. | Ayarlar → Oturumu kapat (ActionDialog). | TESTED — Önceki eksik yüzey eklendi; busy kilidi, gerçek DELETE ve mevcut oturum sonrası güvenli çıkış bağlı. |
| `POST /api/settings/sessions/revoke-all` | Kullanıcının tüm oturumlarını transaction içinde kapatır; mevcut cookie temizlenir. | Ayarlar → Tüm oturumları kapat (ActionDialog). | TESTED — Önceki eksik yüzey eklendi; gerçek POST, busy/403 hata yüzeyi ve çıkış akışı bağlı. |
| `DELETE /api/works/[workId]` | İş sahibinin arşivlemesi; sürüm zorunlu, `work.archived` audit, idempotency-key replay. | İş detayı drawer → Arşivle. | TESTED — Önceki yanlış bağ: yalnız correlation header vardı; gerçek idempotency-key, ActionDialog, busy/`aria-busy`, 409 yenileme ve 403 açıklaması bağlı. |
| `POST /api/works/[workId]/restore` | İş sahibi veya CEO geri alır; sürüm zorunlu, hedef durum doğrulaması, `work.restored` audit ve idempotency replay. | Arşivli iş drawer → Arşivden geri al. | TESTED — Önceki eksik: 409/403 drawer akışı yoktu; owner/CEO görünürlük sınırı ve yenileme bağlı. |
| `DELETE /api/workshops/[cohortId]` | Atölye sahibinin arşivlemesi; query/If-Match sürümü, `workshop.archived` audit ve idempotency replay. | Atölye detayı drawer → Arşivle. | TESTED — Önceki yanlış bağ: yalnız correlation header vardı; gerçek idempotency-key, busy/`aria-busy`, 409 yenileme ve 403 açıklaması bağlı. |
| `POST /api/workshops/[cohortId]/restore` | Atölye sahibi veya CEO geri alır; sürüm, hedef durum ve `workshop.restored` audit/idempotency. | Arşivli atölye drawer → Arşivden geri al. | TESTED — Önceki eksik: 409/403 drawer akışı yoktu; owner/CEO sınırı ve yenileme bağlı. |
| `GET/PATCH/DELETE /api/authors/[authorId]` | Yazar yöneticisi (`admin`/`lead_editor`) okur/günceller/arşivler; sürüm, gerekçe ve idempotency. | Yazarlar → düzenleme drawer → Arşivle. | TESTED — Ölü/yanlış bağ yok; PromptDialog, URL filtresi, 409 yenileme, 403 açıklaması ve busy akışı mevcut. |
| `POST /api/authors/[authorId]/restore` | Yazar yöneticisi geri alır; sürüm ve idempotency, `author.restored` audit. | Arşivli yazar drawer → Arşivden geri al. | TESTED — Ölü/yanlış bağ yok; gerçek POST ve sürüm/403/busy akışı mevcut. |
| `GET/POST /api/admin/catalog` | CEO/baş editör katalog kalemlerini listeler/oluşturur; editör için ayrı salt-okur `/api/works/catalog`. | Kurum → Hizmet kataloğu; yönetici formu veya editör kilitli banner. | TESTED — Önceki eksik: yönetim mutation hata/busy sözleşmesi zayıftı; gerçek API, normal/boş/loading/error, role sınırı ve 403 açıklaması bağlı. |
| `PATCH /api/admin/catalog/[catalogId]` | CEO/baş editör `active/inactive/archived` yaşam döngüsünü ve tanımı sürümle günceller; idempotency-key replay ve audit. Ayrı restore route yok; geri alma `status: active` PATCH’idir. | Katalog satırı → Arşivle / Arşivden geri al / Aktifleştir; düzenleme formu. | TESTED — Önceki eksik: PATCH’e bağlı olmasına rağmen ActionDialog, idempotency, busy, 409 yenileme ve 403 açıklaması yoktu; tamamlandı. |
| `GET /api/works/catalog` | Aktif ve seçilebilir katalog projeksiyonu; salt-okur. | Katalog → Editör görünümü. | TESTED — Ölü/yanlış bağ yok; API karşılığı olmayan yönetim kontrolü görünmüyor, editör yalnız gerçek aktif projeksiyonu okuyor. |

### Bilinçli yerel yüzey

Tema seçicisi `ThemeSelector` ile cihazda saklanır; `/api/settings` kapsamındaki sunucu ayarı değildir ve arayüz bunu açıkça “yerel cihaz tercihi” olarak belirtir. Bu nedenle platform ayarı gibi raporlanmaz ve sahte API başarısı üretmez.
