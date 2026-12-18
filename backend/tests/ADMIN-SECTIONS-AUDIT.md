# İşler · Ekip · Profilim · Ayarlar — route/API/contract audit

Denetim kapsamı: owner scoping, ekipte salt-okunur görünürlük, form payload alanları, hata/boş durumları ve refresh sonrası state. Bu çalışma uygulama, route veya migration dosyası değiştirmez; yalnızca audit testi ekler.

## Sonuç özeti

| Önem | Bulgular |
|---|---|
| P0 | Yok. Ortak adminler arasında özel takvim, öğrenci kaydı veya iş operasyonu sızıntısı kanıtlanmadı. |
| P1 | Takvimde mevcut etkinlikler için owner edit/delete arayüzü yok. KAPATILDI — güncel `Calendar` akışı sahibine düzenle/iptal eylemlerini, salt-okunur ekip özetine ise yalnız güvenli görünümü sunuyor; route sahiplik ve version kontrolüyle korunuyor. |
| P1 | İşler ekranı mevcut iş için detay/düzenleme/arşiv akışını kullanmıyor. KAPATILDI — güncel `Works` akışı iş detay drawer'ı, owner düzenleme ve durum/arşiv eylemlerini kullanıyor; API owner-scoped PATCH/DELETE ile korunuyor. |
| P2 | Ekip kartı `member.email` ve `member.headline` okuyor; `/api/workspace` ve `/api/team` güvenlik gereği bu alanları döndürmüyor. Sonuç: e-posta boş, başlık sürekli fallback metni oluyor. |
| P2 | Profil availability API’si `label` ve `isActive` kabul ediyor; Profilim formunda bunları düzenleyen kontrol yok. Kullanıcı aralığı pasifleştiremiyor veya etiketleyemiyor. |
| P2 | `loadWorkspace()` non-401 refresh hatasında eski `data` değerini temizlemiyor. Global hata gösteriliyor; retry yapılana kadar bellekteki state stale kalıyor. |
| P2 | Works ve team invitation route’ları unknown field için ortak `assertAllowedFields` kullanmıyor; bilinmeyen alanlar sessizce yok sayılıyor. Server-owned alanların etkilenmediği mevcut integration testleriyle doğrulandı, ancak contract davranışı diğer route’larla tutarsız. |

## Güncel doğrulama notu

Bu belgenin ilk P1 bulguları tarihsel olarak kaydedilmişti. Takvim ve işler
akışları artık kaynakta mevcut olduğu için yukarıdaki iki kayıt kapatılmıştır.
Kalan P2 bulguları (`availability` etiket/pasif kontrolü, stale refresh temizliği
ve unknown-field sözleşmesi) ayrı iyileştirme kuyruğundadır.

## Doğrulanan güvenlik davranışları

- Profil GET/PATCH sorgusu `workspace_id + user_id` ile self-only. Availability’de timezone, saat aralığı, duplicate/overlap ve optimistic version kontrolleri mevcut.
- Özel takvim kaydı ekip özetinde görünmüyor; `team_summary/workspace` kayıtlarında başlık tür etiketine, açıklama/owner ayrıntıları owner’a indirgeniyor. Peer PATCH/DELETE owner hatasıyla reddediliyor.
- İş projeksiyonu peer için genel `Çalışma` başlığı, null author/primaryEditorId ve operasyon dışı özet döndürüyor. Operasyonlar yalnız `canManage` sahibine açılıyor; peer yazma `WORK_OWNER_REQUIRED`.
- Atölye projeksiyonu peer için öğrenci, konum, açıklama ve yaş grubu ayrıntılarını vermiyor. Öğrenci kaydı owner-only; peer atölye detayı salt okunur.
- Ekip özeti e-posta, bio ve timezone döndürmüyor; davet oluşturma `admin/coordinator` rol sınırıyla korunuyor.
- Dört bölümün oluşturma/profil/davet akışlarında başarılı işlem sonrası `refresh()` çağrısı, hata/boş durum metinleri ve global retry kancası mevcut.

## Kanıt ve test

Yeni statik audit testi: `backend/tests/admin-sections.audit.contract.test.mjs`

Mevcut integration kanıtları: `workspace.visibility.integration.mjs`, `works.services.integration.mjs`, `calendar.ownership.integration.mjs`, `profile-availability.integration.mjs`, `auth.multiuser.integration.mjs`.

DB bağlantısı olmayan ortamlarda integration testleri bilinçli olarak skip edilir; bu, statik audit testinin sonucunu etkilemez.
