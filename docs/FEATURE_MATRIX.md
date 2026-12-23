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
| Platform ayarları / arşiv-kurtarma | NEEDS_IMPROVEMENT | Kişisel/CEO ayar formları ve work/atölye için owner/admin, sürüm kilitli, idempotent archive/restore API'leri ile iş/atölye filtre-drawer yönetim UI'sı var; production DB/browser ve platform ayarlarının tam yönetim CRUD'u eksik |
| Teslim onayı kapısı | TESTED | Transaction içi approved approval kontrolü ve negatif kontrat testi |
| Eser dosyası yasağı | TESTED | Work-file collection/metadata/download/scan route'ları ortak fail-closed kapsam kapısından 403 döndürüyor; tüm upload sınıfları parse/storage/audit öncesinde reddediliyor, Dosyalar sekmesi kaldırıldı; kişisel/kurumsal belgeler `/api/documents` altında kaldı |
| Gerçek PostgreSQL/RLS | TESTED local | Temiz veritabanında 001–046 migration, RLS, trusted audit, auth, sahiplik, özel rol ve concurrency geçti; production Neon/Vercel kanıtı UNVERIFIED |
| SMTP davet teslimi | UNVERIFIED | kod ve fail-closed kontratı var; gerçek hosting SMTP doğrulanmadı |
| Canlı deploy smoke | UNVERIFIED | `EDITORBAKIS_SMOKE_URL` yok |
