# Brif B (24 Ara gece): Yazar yönetimi UI (yaşam döngüsü tamamlama)

Depo: bu klasör. Önce AGENTS.md, docs/WORK_STATE.md ("Yazar API yaşam döngüsü" satırı), docs/FEATURE_MATRIX.md, docs/PERMISSION_MATRIX.md oku.

Durum: Yazar API'si (manager-only listeleme/oluşturma/güncelleme, duplicate 409, version kontrollü soft-archive DELETE, ayrı restore POST, idempotency, audit) var; UI'da düzenleme ve arşiv filtreleri yok.

## Yapılacak
- Yazarlar ekranında: düzenleme drawer'ı (sürüm kontrollü PATCH; 409'da "kayıt başka biri tarafından değişti, yenile" akışı), arşivle (ActionDialog ile gerekçe), arşivden geri al, filtre (Aktif / Arşiv / Tümü) URL'de kalıcı.
- Durumlar: normal, boş, loading, hata (yeniden dene), yetkisiz (editör rolü yazar yönetemez: düğmeler değil sunucu 403 esas; UI 403'ü anlaşılır gösterir), eşzamanlı değişiklik.
- Çift tıklama kilidi (mevcut busy ref deseni), erişilebilirlik (odak geri dönüşü, aria-busy).
- Mevcut Enhanced bileşen ve token'ları kullan; yeni tasarım dili icat etme.

## Kabul
- Kontrat testleri (UI kaynağı API uçlarına doğru bağlanıyor, 409/403 ele alınıyor, filtre URL'de), `npm test`, `npm run typecheck`, `npm run next:build` geçer.
- docs/FEATURE_MATRIX.md, BUG_TRACKER (yeni kayıt EB-021), CHANGELOG, WORK_STATE güncel. Ayrı commit, Türkçe mesaj, push YOK.
- Başka ajan aynı anda shell/legacy temizliği yapıyor: `Shell`/legacy dosyalarına ve tema/CSS token dosyalarına DOKUNMA; yalnız yazar ekranı ve ilgili test/doküman.
