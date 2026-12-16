# Cycle 6 — Editoryal editör retesti

**Tarih:** 16 Aralık 2026  
**Persona:** 8 yıllık kitap editörü; yalnız kendi eser/proje görevlerini düzenler, diğer editörlerin iş yoğunluğu ve güvenli ekip özetini görür.  
**Ortam:** `http://127.0.0.1:4173/`, canlı `prototype/index.html`, Chrome, masaüstü ve CSS mobil kırılımı  
**Kapsam:** Yeni marka dili; Çalışma Masası → Eserler & İşler → iş detayı; çoklu editoryal hizmet; özel not; sahiplik sınırı; filtre/boş durum; mobil.

## Kısa karar

Arayüz, editörün kendi işini bulup detaylandırmasını ve başkasının işinde düzenleme/durum değişikliğinin engellenmesini anlaşılır biçimde destekliyor. Çoklu hizmet ekleme, özel not modalı, Escape ile modal kapatma, `Bana ait` filtresi ve boş durum bu turda çalıştı.

**Karar: NO-GO.** Bu hâliyle sistemle gerçek bir işi baştan sona yürütemem; yapılan hizmet ve özel not değişiklikleri yenilemede kayboluyor. Prototype’ta API, kalıcı veri katmanı ve kanonik dosya/görev/review/teslim zinciri yok. Bu, UX’ten bağımsız blocker’dır.

## Akış kanıtı ve geçen kontroller

| Akış | Sonuç | Kanıt |
|---|---|---|
| Çalışma Masası → Eserler & İşler | Geçti | Dashboard’dan `#/isler` açıldı; 6 iş, hızlı filtreler ve sahiplik filtresi görünür. |
| `Bana ait` / Ömer kuyruğu | Geçti | `Ömer B.` seçilince `1 iş gösteriliyor`; `Kayıp Zaman Atlası` ve sorumlu `Ömer B.` kaldı. |
| Filtre boş durumu | Geçti | Sahip `Ömer B.` + durum `Planlandı` ile `0 iş gösteriliyor` ve `Bu filtreyle eşleşen iş bulunamadı.` görüldü. |
| İş 6 detayı | Geçti | `#/isler/6`: `Kayıp Zaman Atlası`, `Sorumlu ÖB Ömer B.`, `Düzenle`, `Durumu değiştir`, hizmet rail’i ve sekmeler görünür. |
| Çoklu hizmet ekleme | Geçti — yalnızca geçici UI state | Mevcut işe `İlk okuma / eser değerlendirme` ve `Gelişim editörlüğü` birlikte seçilip eklendi; rail’de `Sırada` ve `Planlandı` olarak göründü. |
| Özel not | Geçti — yalnızca geçici UI state | `Notlar → ＋ Not ekle` modalı açıldı; açıklama notun yalnız editör alanında kaldığını söylüyor; not girilip kaydedildi ve listede göründü. |
| Modal klavye davranışı | Geçti | Özel not modalı `Escape` ile kapandı. |
| İş 2 sahiplik sınırı | Geçti | `#/isler/2`, sahibi `Ali Demir`; `Düzenle` ve `Durumu değiştir` denemelerinde `Salt okunur iş` modalı açıldı. Özel alan butonu disabled ve `Yalnızca sorumlu editör düzenleyebilir` açıklaması var. |
| Yeni marka dili | Geçti | Sarı çalışma bandı, mürdüm aktif durum, koyu sidebar, siyah kontur, serif başlık + sans gövde ve Türkçe editoryal metinler tutarlı. Kaynakta `Newsreader`, `--yellow`, aktif nav ve focus stilleri mevcut. |
| Mobil menü ve detay | Geçti | Mobil kırılımda hamburger sidebar’ı açtı; alt hızlı gezinme `Masa / İşler / Takvim / Atölye`; detay kartları ve hizmet rail’i dikey/iki kolon düzene geçti. |

## Bulgular

### EB-C6-01 — API ve kalıcı veri katmanı yok — BLOCKER

- **Route:** `#/isler/6`
- **Adımlar:** İş 6’da hizmet picker açıldı; iki editoryal hizmet seçildi ve `Hizmetleri ekle` basıldı. Rail’de iki yeni kalem görüldü. Ardından sayfa yenilendi. Aynı şekilde özel not modalında not girilip kaydedildi; not listede göründü, sonra sayfa yenilendi.
- **Beklenen:** Hizmet kalemleri ve özel not, yenileme sonrası ve yetkili oturumlarda korunmalı; hata/loading/başarısız kayıt durumu görünür olmalı.
- **Gerçekleşen:** Yenileme sonrası hizmet rail’i yalnız başlangıçtaki `Yayına hazırlık` kalemine döndü; eklenen iki hizmet kayboldu. Not da yenileme sonrası kaybolacak şekilde yalnız runtime state’te tutuluyor.
- **Kanıt:** `prototype/index.html` içinde `const state = {` ile in-memory fixture/state kullanılıyor (yaklaşık satır 518); bu dosyada `fetch`, `XMLHttpRequest`, `localStorage` veya `sessionStorage` entegrasyonu yok. Form submit handler’ları doğrudan `job.items = ...` ve `job.privateNote = ...` yazıyor (yaklaşık satır 800).
- **Önem:** **blocker**
- **Önerilen düzeltme:** İş, hizmet kalemi ve özel not için gerçek API sözleşmesini bağla; yetki kontrolünü backend’de de uygula; kayıt öncesi/sonrası loading, başarı ve hata durumlarını göster; optimistic state’i ancak API onayından sonra kalıcı kabul et.
- **Kabul testi:** Hizmet ve özel not ekle → sayfayı yenile → veriler korunur. Başka bir yetkili oturumda izin verilen özet görünür; yetkisiz kullanıcı değişiklik yapamaz. API hatasında veri sessizce kaybolmaz, açık hata ve retry görünür.

### EB-C6-02 — Mobil iş tablosunda sağ sütunlar görünür biçimde kesiliyor — MEDIUM

- **Route:** `#/isler` (mobil CSS kırılımı)
- **Adımlar:** Mobil görünümde hamburger → `Eserler & İşler` açıldı; filtreler ve 6 iş listesi incelendi.
- **Beklenen:** Mobilde iş başlığı, sahip, durum ve teslim tarihi ya kart düzeninde okunmalı ya da yatay kaydırma olduğu açıkça anlaşılmalı.
- **Gerçekleşen:** Sol tarafta başlık/servis bilgisi görünür; sahip, durum ve teslim gibi sağ sütunlar viewport dışında kesiliyor. Yatay kaydırma affordance’ı veya mobil kart dönüşümü belirgin değil.
- **Önem:** **medium**
- **Önerilen düzeltme:** Mobilde tabloyu kart listesine dönüştür veya ilk sütunu sabitleyip yatay kaydırmayı açıkça işaretle; her satırın başlık, sahip, durum ve teslim bilgisini tek ekranda erişilebilir tut.
- **Kabul testi:** 390 px genişlikte her işin başlığı, sahibi, durumu ve teslim tarihi ek işlem/yanlışlıkla gizli yatay kaydırma gerektirmeden okunur; tablo kullanılıyorsa kaydırma göstergesi ve erişilebilir isimlendirme vardır.

## Doğrulama sınırları

- Mobil kontrol, tarayıcıda efektif CSS mobil kırılımı oluşturan zoom ile yapıldı; gerçek cihaz emülasyonu yapılmadı.
- Satır tıklamasında bazı CUA accessibility node kimlikleri DOM yenilenmesi sonrası stale oldu. Bu otomasyon sınırlaması ürün bulgusu sayılmadı; dashboard → işler ve iş detayının güncel route çıktısı doğrulandı.
- Oturum başlığında kullanıcı `Ömer B. / Yönetici` görünüyor. İş 2’de sahiplik koruması doğrulansa da, gerçek üretim rolü `Kitap Editörü` ile ayrıca seed edilerek test edilmelidir.
- Bu rapor yalnız `agent_notes/cycle6-tester-01-editor.md` dosyasına yazıldı; prototype kodu değiştirilmedi.

## Son hüküm

**Görsel dil ve temel editoryal UX kullanılabilir; fakat bu sistemle gerçek bir işi baştan sona yürütemem.** Kalıcı API/veri katmanı ve dosya → görev → review → teslim zinciri bağlanmadan yayın/operasyon kabulü verilmemeli.
