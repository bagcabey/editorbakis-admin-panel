# Hata ve risk takipçisi

| Kimlik | Öncelik | Belirti | Kök neden / çözüm | Durum |
|---|---|---|---|---|
| EB-001 | P1 | İş ve atölye audit sekmesi bilgi göstermiyor | Resource-scoped güvenli audit fonksiyonları, route'lar, UI bağlantısı ve 029 hardening eklendi | TESTED; yerel PostgreSQL |
| EB-002 | P1 | Gerçek DB/RLS kanıtı alınamıyor | Yerel PostgreSQL release gate, RLS, sahiplik ve audit senaryoları çalıştırıldı | TESTED local; production UNVERIFIED |
| EB-003 | P1 | Davet mailinin gerçek teslimi kanıtlanamıyor | SMTP hosting değişkenleri testte yok | UNVERIFIED |
| EB-004 | P2 | Bazı işlemler native prompt/confirm kullanıyor | ActionDialog/PromptDialog, focus trap ve geri odak akışı eklendi | TESTED |
| EB-005 | P2 | Eski ve Enhanced UI bileşenleri aynı dosyada; kullanıcı teması eksikti | Aktif route import grafiği kontratla kilitlendi; kullanılmayan `Shell`, `Home`, `LegacyHome`, `Works`, `Calendar` ve `Workshops` kaldırıldı. Ayarlar ekranına cihaz-başına `system/light/dark` seçimi, erken SSR uygulaması ve eksiksiz koyu token eşlemesi eklendi | TESTED |
| EB-006 | P2 | Canlı görsel smoke kanıtı yok | `qa:visual:db` taze PostgreSQL, rastgele bellek-içi kimlik bilgileri, gerçek login, 23/22 aktif route, 4 hesap, 2 tema ve 3 genişlikte Playwright taramasıyla 534/534 PASS ve 534 screenshot üretiyor | TESTED local; production UNVERIFIED |
| EB-007 | P1 | Yönetici onayı olmadan delivery ilerleyebiliyor | Transaction içindeki approved approval kapısı ve negatif test eklendi | TESTED; yerel PostgreSQL |
| EB-008 | P1 | Eser dosyası upload rotası manuscript sınıfını kabul ediyor | EB-017 kapsamında tüm work-file yüzeyi fail-closed kapatıldı | SUPERSEDED; EB-017 VERIFIED |
| EB-009 | P1 | Ayarlar UI API ayarlarını göstermiyordu | Kişisel ve CEO ayar formları `/api/settings` PATCH'e bağlandı | TESTED; DB UNVERIFIED |
| EB-010 | P1 | Belgelerim listesinde temiz dosyaya indirme yoktu | API'nin güvenli download policy href'i UI'a bağlandı | TESTED; storage UNVERIFIED |
| EB-011 | P1 | Bildirim merkezi dış tıklama, focus geri dönüşü ve retry yarışını yönetmiyor | Dış tıklama, Escape, açılış/kapanış odağı, retry busy kilidi ve hata yeniden dene eylemi eklendi; kontrat testi geçti | TESTED; canlı browser UNVERIFIED |
| EB-012 | P2 | View-as grant'i eski üyelik/rol durumunu taşıyabiliyordu | Aktif üyelik, kullanıcı durumu, hedef rolü ve grant kapsamı yeniden doğrulanıyor | TESTED; yerel kontrat ve PostgreSQL view-as testi |
| EB-013 | P2 | Audit endpoint cevapları cache politikasını açıkça sınırlamıyordu | `Cache-Control: no-store` ve `Vary: cookie` eklendi | TESTED |
| EB-014 | P2 | Mesaj, yardım, duyuru ve kütüphane formlarında hızlı çift tıklama yinelenen istek üretebiliyordu | Senkron busy ref, disabled/aria-busy durumları, hata sonrası tekrar deneme ve okundu işlemlerinde kayıt başına kilit eklendi | TESTED; canlı browser UNVERIFIED |
| EB-015 | P2 | Profil uygunluk aralıklarında etiket, pasifleştirme ve çakışma/versiyon hataları kullanıcıya yeterince açık değildi | Etiket, aktif/pasif kontrolü, erişilebilir adlandırma, 24:00 gösterimi ve sınıflandırılmış Türkçe hata mesajları eklendi | TESTED; canlı browser UNVERIFIED |
| EB-016 | P1 | JS responsive sınırı CSS drawer sınırıyla uyuşmuyordu; 821–900 px aralığında sidebar erişilemez kalabiliyordu | `EnhancedShell` media query 820 px ile CSS drawer sınırına hizalandı; keyboard/inert kontratı eklendi | TESTED; canlı browser UNVERIFIED |
| EB-017 | P1 | Proje kapsamı eser dosyası yüklemeyi tamamen yasaklarken work files POST rotası `internal` sınıfını hâlâ destekliyor | Ortak fail-closed kapsam kapısı tüm work-file upload/metadata/download/scan route'larına uygulandı; Dosyalar sekmesi kaldırıldı; `/api/documents` ayrımı kontratla korunuyor | VERIFIED; route/UI/test kontratları |
| EB-018 | P1 | Hizmet kataloğu yalnızca okunabiliyor, yönetici yaşam döngüsü yoktu | 030 migration, manager RLS politikaları, `/api/admin/catalog` CRUD uçları, audit/sürüm çakışması ve CEO/baş editör yönetim formu eklendi | TESTED local; production DB UNVERIFIED |
| EB-019 | P1 | Arşivlenen iş/atölye kayıtları için güvenli, sürüm kontrollü geri alma akışı yoktu | 031 migration, archive action kilidi, owner/admin restore route'ları, idempotency, ayrı audit olayları, nested guard'lar ve iş/atölye filtre-drawer yönetim UI'sı eklendi | TESTED local; production DB ve canlı browser UNVERIFIED |
| EB-020 | P1 | URL görünümü ve drawer kimliği SSR ilk render'ında tarayıcıya bağlı state başlatıyordu | `view`/`openId` sabit başlangıca alındı; URL senkronu hydration sonrası effect'e taşındı; kaynak kontratı eklendi | TESTED; canlı browser UNVERIFIED |
| EB-020 | P2 | Yazar yaşam döngüsü duplicate kayıt ve arşivli kayıt mutasyonu açısından fail-closed değildi | Duplicate isim 409'a sınıflandırıldı; arşivleme DELETE ile soft-archive, geri alma ayrı version/idempotency kontrollü route, arşivli kayıt PATCH ile değiştirilemiyor; kontrat testi eklendi | TESTED contract; production DB/browser UNVERIFIED |
| EB-021 | P1 | Yazarlar ekranı API yaşam döngüsünün düzenleme, arşiv ve filtre yüzeylerini sunmuyordu | Sürüm kontrollü düzenleme drawer'ı, 409 yenileme akışı, Action/Prompt dialog ile zorunlu arşiv gerekçesi, idempotent restore, Aktif/Arşiv/Tümü URL filtresi, 403 açıklaması ve busy/focus erişilebilirlik akışları eklendi | TESTED contract; production DB/browser UNVERIFIED |
| EB-022 | P2 | Görevler ekranı filtreli sorguda PostgreSQL `text = task_status` 500 hatası üretiyordu | `editor_task` text projeksiyonu ile enum parametresi açıkça `::text` sınırında karşılaştırıldı; görsel QA kontratı eklendi | FIXED; local visual QA |
| EB-023 | P2 | Mesajlar ekranı thread/member RLS politikaları birbirini çağırarak sonsuz özyineleme hatası veriyordu | 046 göçünde güvenilir SECURITY DEFINER üyelik/sahiplik yardımcıları ve karşılıklı policy döngüsünü kesen politikalar eklendi; RLS kontratı eklendi | FIXED; local visual QA |
| EB-024 | P2 | Avatarı olmayan kullanıcıda kabuk ve profil koşulsuz `/api/profile?asset=avatar` isteğiyle 404 üretiyordu | Workspace profile avatar varlığını taşıyor; kabuk, profil ve fotoğraf paneli yalnız kayıtlı avatar URL’si varsa `<img>` oluşturuyor; kontrat eklendi | FIXED; local visual QA |

Kapatma kuralı: her kayıt için değişiklik, otomatik test ve mümkünse gerçek
ortam kanıtı olmadan `VERIFIED` yazılamaz.
