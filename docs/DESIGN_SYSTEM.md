# Tasarım sistemi — Mürekkep Masası

## Yön

Çalışma merkezi bir pazarlama sitesi değil, yoğun kullanılan bir masaüstü operasyon
uygulamasıdır. Koyu patlıcan navigasyon rayı, kâğıt zemin, mürdüm birincil aksiyon
ve sarı vurgu birlikte kullanılır. Renkler CSS değişkenlerinde tek kaynaktır:
`backend/src/app/globals.css`.

## Tema token sözleşmesi

Tematik değerler `:root` (açık) ve `:root[data-theme="dark"]` (koyu) bloklarında
aynı token kümesiyle tanımlıdır. Tema seçimi sunucuya yazılmaz; `editorbakis-theme`
anahtarıyla cihazın `localStorage` alanında `system`, `light` veya `dark` olarak tutulur.

Tam token kümesi:

`--ink`, `--soft`, `--faint`, `--paper`, `--surface`, `--line`, `--plum`, `--dark`,
`--plum-soft`, `--yellow`, `--yellow-soft`, `--sage`, `--sage-soft`, `--sky`,
`--sky-soft`, `--red`, `--shadow`, `--shadow-deep`, `--color-plum`,
`--color-plum-deep`, `--color-plum-soft`, `--color-yellow`, `--color-yellow-soft`,
`--color-sage`, `--color-sage-soft`, `--color-sky`, `--color-sky-soft`,
`--color-error`, `--color-error-soft`, `--color-error-text`, `--focus-ring`,
`--focus-outline`, `--focus-offset`, `--font-display`, `--font-ui`, `--font-data`,
`--control-disabled-opacity`, `--control-surface`, `--control-ink`, `--muted-surface`,
`--on-plum`, `--on-dark`, `--on-error`, `--success-text`, `--warning-text`,
`--sidebar-ink`, `--sidebar-muted`, `--sidebar-caption`, `--sidebar-border`,
`--sidebar-surface`, `--overlay`, `--stat-translucent`.

Koyu tema metin/yüzey çiftleri WCAG AA için seçilmiştir: normal metin ve yardımcı metin
4.5:1 oranının, büyük metin 3:1 oranının altına düşmez. `color-scheme` seçili temayla
eşleşir; `layout.tsx` içindeki erken script ilk boyamadan önce `data-theme` değerini
uygular ve tema yanıp sönmesini önler.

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
