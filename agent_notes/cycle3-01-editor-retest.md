# Döngü 3 editoryal retest

Tarih: 16 Aralık 2026  
Test edilen route’lar: `http://127.0.0.1:4173/#/isler/6`, `http://127.0.0.1:4173/#/isler/2`, `#/isler`  
Persona: Ömer B. / editör; kendi işini düzenler, başkasının işini ve özel alanını değiştiremez.  
Yöntem: Chrome’da gerçek tıklama, form açma, Escape ve klavye ile satır açma. Kod değiştirilmedi.

## Son karar

**Yönetici karşı kontrolü sonrası P0 sahiplik, temel klavye ve iki modal akışı çalışıyor; editoryal uçtan uca kabul hâlâ yok.**

İş 6’da düzenleme ve durum modalı birbirinden ayrılmış, iş 2’de iki mutation da salt-okunur sınıra düşüyor, Escape ve Enter ile satır açma çalışıyor. İlk retestte görülen özel not ve mevcut işe hizmet ekleme sorunları yönetici karşı kontrolünde düzeltilmiş kabul edildi. Prototype hâlâ backend sözleşmesine bağlı değil ve kanonik service/operation/review/teslim zinciri yok.

## Canlı kabul testleri

### C3-01 — İş 6 sahiplik ve düzenleme modalı

- Sonuç: **Geçti.**
- `#/isler/6` açıldı; başlık `Kayıp Zaman Atlası`, sorumlu `ÖB Ömer B.` olarak göründü.
- `Düzenle` tıklanınca `İşi düzenle` modalı açıldı.
- Modalda mevcut iş adı, yazar/müşteri ve teslim tarihi alanları doğru dolu geldi.
- `Escape` basılınca modal kapandı; detay görünümüne dönüldü.
- Düzenleme ve durum modalı aynı anda görünmedi; iki eylem ayrı modal akışına sahip.

### C3-02 — İş 6 durum değiştirme ayrımı

- Sonuç: **Geçti — açılma ve ayrım doğrulandı.**
- `Durumu değiştir` tıklanınca ayrı `Durumu değiştir` modalı açıldı.
- `Yeni durum` select’i `Planlandı`, `Devam ediyor`, `Kontrolde`, `Revizyonda`, `Tamamlandı` seçeneklerini gösterdi.
- `Escape` modalı kapattı; iş durumu değişmedi.
- Açık nokta: Modal geçerli durumları gösteriyor fakat backend sözleşmesindeki DoD/output kapılarını uyguladığı canlı bir API akışı yok.

### C3-03 — İş 6 hizmet kalemleri

- İlk retest sonucu: **Başarısız.**
- Güncel durum: **Superseded by manager fix — yönetici karşı kontrolünde geçti.**
- Detayda `Yayına hazırlık` hizmeti `Aktif` olarak görünür.
- İlk retestte `＋ Hizmet kalemi / Projeye ekle` yanlışlıkla `Yeni editoryal iş` formu açıyordu.
- Yönetici karşı kontrolü: `Projeye ekle` artık mevcut işe hizmet picker açıyor; bulgu **superseded by manager fix** olarak kapatıldı.
- İlk önerilen kabul testi korunur: İş 6’da hizmet seçilip kaydedildiğinde aynı işin service rail’inde yeni kalem görünmeli; yeni iş listesine satır eklenmemeli.

### C3-04 — İş 6 özel not

- İlk retest sonucu: **Başarısız.**
- Güncel durum: **Superseded by manager fix — yönetici karşı kontrolünde geçti.**
- `Notlar` sekmesine geçildi; “Bu alan yalnızca yetkili editörün özel notlarını gösterir” metni göründü.
- İlk retestte `＋ Not ekle` no-op kaldı.
- Yönetici karşı kontrolü: `Not ekle` artık modal açıyor; bulgu **superseded by manager fix** olarak kapatıldı.
- İlk önerilen kabul testi korunur: Ömer iş 6’ya özel not ekleyip görebilmeli; iş 2’de not metni görünmemeli ve disabled salt-okunur kontrol kalmalı.

### C3-05 — İş 2 düzenleme salt-okunur

- Sonuç: **Geçti.**
- `#/isler/2` açıldı; sorumlu `AD Ali Demir` olarak göründü.
- `Düzenle` tıklanınca düzenleme formu yerine `Salt okunur iş` modalı açıldı.
- Modal açıkça “yalnızca sorumlu editör düzenleyebilir”, “Sahibi: Ali Demir” ve “değişiklik yetkin yok” diyor.

### C3-06 — İş 2 durum değiştirme salt-okunur

- Sonuç: **Geçti.**
- Salt-okunur uyarısı kapatıldıktan sonra `Durumu değiştir` tıklandı.
- Aynı salt-okunur modalı yeniden açıldı; durum select’i veya kaydetme formu açılmadı.
- `Notlar` sekmesindeki kontrol de `(disabled) Özel alan · salt okunur` olarak göründü.

### C3-07 — İşler tablosunda klavye ile satır açma

- Sonuç: **Geçti — canlı doğrulandı.**
- `#/isler` açıldı.
- `TAB` ile filtreler ve iş satırları arasında ilerlenerek `Kayıp Zaman Atlası` bağlantısına odaklanıldı.
- `ENTER` basılınca `#/isler/6` açıldı.
- Açık nokta: Bu turda `SPACE` varyantı ayrıca çalıştırılmadı; kaynakta Enter ve Space ikisi de ele alınıyor.

### C3-08 — Modal Escape

- Sonuç: **Geçti — canlı doğrulandı.**
- İş 6 düzenleme modalı Escape ile kapandı.
- İş 6 durum modalı Escape ile kapandı.
- İş 6 hizmet picker’ın açtığı yeni iş modalı Escape ile kapandı.
- Form kaydedilmeden kapandığı için detay state’i değişmedi.

### C3-09 — Yeni iş formu yalnız editoryal hizmetler

- Sonuç: **Geçti — canlı doğrulandı.**
- Hizmet picker üzerinden açılan `Yeni editoryal iş` formunda açıklama, eğitim ve atölye kayıtlarının ayrı akışta olduğunu söylüyor.
- Sorumlu editör varsayılanı `Ömer B. (ben)`.
- Tam yedi checkbox görünüyor: `İlk okuma / eser değerlendirme`, `Gelişim editörlüğü`, `Akış ve üslup çalışması`, `Redaksiyon`, `Son okuma / tashih`, `Yayına hazırlık`, `Yazar danışmanlığı`.
- `Birebir yazarlık dersi`, grup atölyeleri ve Yayın Yolu/Moderasyon hizmetleri formda görünmüyor.
- Kalan risk: Form başka editörleri sorumlu olarak seçmeye izin veriyor; bunun Yönetici rolü için bilinçli olup olmadığı contract’ta ayrıca netleştirilmeli.

## Backend sözleşmesi ve test gözden geçirmesi

### Sözleşme bulguları

`backend/EDITORIAL-SLICE-CONTRACT.md` sürüm `0.1 / 16 Aralık 2026` ve açıkça domain portu/contract testleriyle sınırlı olduğunu söylüyor. Release hükmü **NO-GO**.

Sözleşmenin UI için bağlayıcı açıkları:

- UI henüz `PATCH /api/editor-tasks/{taskId}` veya `POST /api/editor-tasks/{taskId}/transition` çağırmıyor; prototype state’i memory’de değiştiriyor.
- Sözleşme `assigneeId`, `ownerId`, `projectOperationId`, `workspaceId` ve `reviewerId` ayrımını zorunlu kılıyor; UI hâlâ `job.owner` string’i üzerinden çalışıyor.
- `status` genel PATCH alanı olamaz; UI ayrı status modalı açıyor, fakat sunucu geçiş matrisi/`If-Match`/409 DoD kapısı canlı bağlı değil.
- `in_progress → ready_for_review` için çıktı dosyası ve DoD gerekiyor; UI’da dosya, review request, reviewer kararı ve teslim komutu yok.
- Sözleşmenin “UI’da loading, empty, permission, API error ve conflict durumları” kabul kapısı henüz prototype mutation’larında görünür değil; permission var, API/conflict/loading yok.

### Test sayısı

- Sözleşme dosyası “şu an ... **10 contract testi** geçmiştir” diyor.
- `backend/tests/vertical-slice.test.mjs` içinde gerçek `test(` vakası sayısı **13**.
- Çalıştırılan komut: `node --test tests/vertical-slice.test.mjs`.
- Sonuç: **13 passed, 0 failed, 0 skipped**.
- Bu, sözleşmedeki test sayısı ifadesinin güncel olmadığını gösteriyor. Sözleşme veya test envanteri tek kaynaktan güncellenmeli.

## Yönetici karşı kontrolü addendum

Yönetici tarafından 16 Aralık 2026’da 4173 üzerinde taze sekmede yapılan karşı kontrolde:

- `#/isler/6 → Notlar → Not ekle`: modal açıldı; C3-04’ün ilk başarısız gözlemi superseded.
- `#/isler/6 → Projeye ekle`: mevcut işe hizmet picker açıldı; C3-03’ün ilk başarısız gözlemi superseded.
- Backend contract testleri: **13/13 geçti**. Sözleşme metnindeki “10 contract testi” ifadesi güncel değil.

## Kalan açıklar

- Frontend yetkisi isim eşleşmesine dayanıyor; backend contract’ın ID tabanlı assignee/workspace policy’sine bağlı değil.
- Manager fix’in açtığı not ve service picker akışlarının kaydetme sonucunu kanonik backend mutation’ına bağlayan canlı entegrasyon doğrulanmadı.
- Service picker’ın kanonik `ProjectService` / `ProjectOperation` ilişkisini koruduğu doğrulanmadı.
- İş detayındaki görev checkbox’ları ve özet kontrol alanları API progress PATCH’ine bağlı değil.
- Dosya yükleme, immutable FileVersion, requestReview, decideReview ve teslim akışı yok.
- Contract testleri yeşil olsa da ilk dilim release hükmü sözleşmede doğru biçimde NO-GO kalıyor; kalan blocker server entegrasyonu ve kanonik service/operation/review zinciridir.
