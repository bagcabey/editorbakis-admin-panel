# Brif G — Görsel QA'nın kaçırdığı gerçek UI kusurları + dedektör körlükleri

Claude, `reports/visual/20261223-232955.021Z` ekran görüntülerini (rapor: 534 PASS / 0 FAIL) gözle inceledi ve aşağıdaki kusurları gördü. "0 FAIL" kabul değildir; dedektör bunları yakalayamıyor.

## A. Dedektörü güçlendir (önce bu; aşağıdakilerin hepsini FAIL olarak yakalamalı)
1. **Kırpılma:** görünür bir öğenin (düğme, rozet, link, metin) dikdörtgeni, `overflow` değeri hidden/clip/auto olan en yakın atasının ya da görünüm alanının dışına taşıyorsa FAIL. `scrollWidth` yetmez.
2. **Ham tarih:** görünür metinde `\d{4}-\d{2}-\d{2}T\d{2}:\d{2}` ISO kalıbı varsa FAIL.
3. **Çevrilmemiş kod:** görünür metinde bilinen enum değerleri (`pending`, `published`, `open`, `active`, `completed`, `confirmed`, `personal`, `first_read`, `editorial.*`, `client_service` vb.) tek başına ya da `x: n` biçiminde geçiyorsa FAIL. Liste, kaynak koddaki enum tanımlarından türetilsin.
4. **Kontrast:** metin öğelerinde hesaplanan ön plan/arka plan kontrastı WCAG AA'nın altındaysa FAIL (normal metin 4.5, büyük metin 3). Arka plan, saydam olmayan ilk atadan alınır.
5. **Dikey harf akışı:** genişliği tek karakterden dar metin kutusu (harf harf satıra kırılma) FAIL.
6. **Uzun tanımlayıcı başlıkta:** başlık öğesinde e-posta ya da UUID görünürse FAIL.

## B. Düzeltilecek kusurlar (gözle görüldü; hepsi kökünden çözülecek)
1. **Takvim > Hafta görünümü (390):** etkinlik adı tek harf genişliğinde sütunda harf harf akıyor. Mobil hafta görünümü liste ya da yatay kaydırmalı ızgara olmalı.
2. **Ham ISO tarihler:** İzin yönetimi, Hak ediş, Raporlar, Yardım merkezi, Kurum kütüphanesi ve Belgelerim'de `2026-01-27T21:00:00.000Z` gibi metinler var. Tek bir ortak tarih biçimlendirici yaz (tr-TR, Europe/Istanbul; tarih aralıkları "27–28 Ocak 2027"), her yerde onu kullan.
3. **Ham durumlar:** "pending", "published", "open", "active: 1 · completed: 1", "personal", hizmet kodları (`editorial.first_read · client_service`). Türkçe etiket haritası tek yerde olsun; kod kullanıcıya görünmesin.
4. **Yazarlar satırı (390):** "Aktif" rozeti ve "Düzenle" düğmesi sağdan kırpılıyor; yazar adı koyu temada stilsiz gri düğme. Satır mobilde alt alta dizilsin, ad düğmesi tasarım sistemi stiline geçsin.
5. **Bildirimler paneli (390):** "Okundu" düğmesi sağdan taşıyor.
6. **Koyu tema kontrastı:** sarı vurgulu kartlarda (Atölyeler "Benim programım", Ekip "Salt-okunur view-as", Takvim/Katalog uyarı kartları) açık renkli metin okunmuyor. Filtre şeritleri (Eserler, Yazarlar) ve Mesajlar konuşma öğesi gri kutu; koyu tokenlara bağlansın. Koyu temada arama kutuları beyaz.
7. **Ayarlar (390):** kişisel tercihler başlığı ham e-posta adresi ve dev puntoyla taşıyor; görünen ad gösterilsin, e-posta küçük ikincil satıra insin, kırılsın.
8. **Belgelerim (390):** dosya kartında "personal", "0 KB" ve tarih satırları dar sütunda kırılıyor.
9. **Eserler (1440):** filtre düğmelerinden "Arşiv" ikinci satıra düşüyor; tek satır ya da tutarlı sarma.

## Kabul
- Güçlenen `npm run qa:visual:db` önce eski kodda bu kusurları FAIL olarak yakalasın (ilk çalıştırma raporunu WORK_STATE'e özetle), düzeltmeden sonra 0 FAIL versin.
- Her düzeltme için kontrat ya da regresyon testi.
- `npm test`, `npm run test:db`, `npm run typecheck`, `npm run next:build` 0.
- Push yok, production'a bağlantı yok. Commit at.
