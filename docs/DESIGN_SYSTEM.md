# Tasarım sistemi — Mürekkep Masası

## Yön

Çalışma merkezi bir pazarlama sitesi değil, yoğun kullanılan bir masaüstü operasyon
uygulamasıdır. Koyu patlıcan navigasyon rayı, kâğıt zemin, mürdüm birincil aksiyon
ve sarı vurgu birlikte kullanılır. Renkler CSS değişkenlerinde tek kaynaktır:
`backend/src/app/globals.css`.

## Temel kurallar

- Başlıklar serif, gövde ve arayüz metinleri sans-serif kullanır.
- Birincil eylem `button-primary`, ikincil eylem `button-soft`, tehlikeli eylem
  `button-danger` ile gösterilir.
- Kartlar yalnız bilgi gruplamak için kullanılır; her kayıt için tablo, liste veya
  drawer tercih edilir.
- Uzun sol menü içerikten bağımsız dikey kayar; dar ekranda drawer olur.
- Focus-visible, disabled, loading, empty, error ve blocked durumları görünürdür.
- Renk tek başına anlam taşımaz; etiket, ikon veya metinle desteklenir.
- `prefers-reduced-motion`, yüksek kontrast ve forced-colors kuralları korunur.

## Durum sözleşmesi

Her veri modülü normal, yükleniyor, boş, hata, yetkisiz ve eşzamanlı değişiklik
durumlarını göstermelidir. Backend kanıtı yoksa başarı mesajı gösterilmez; alan
`blocked` veya `unverified` olarak açıklanır.

## Doğrulama

Kaynak kontratları `tests/visual-qa.contract.test.mjs` ve `tests/ui-regression.matrix.test.mjs`
içindedir. Canlı tarayıcı görüntüsü ve deploy smoke testi ortam URL'si olmadan
`UNVERIFIED` kabul edilir.
