# Brif G2 — G reddedildi: 3 kusur ekranda duruyor, dedektör bunları kaçırıyor

Claude denetimi (24 Ara 04:50): `reports/visual/20261224-012546.942Z` 534/534 PASS verdi ama koyu tema 390'da gözle:
1. **Belgeler kartı** (`admin-1-dark-documents-390.png`): dosya adı sütunu ~40 px'e sıkışmış; "qa-belge-ceo.pdf" üç satıra, meta "Kişisel · 4 B · 24 Ara 2026" kelime kelime alt alta. Brif G'de adıyla geçen kusur, düzelmemiş.
2. **Eserler / İşlerim tablo başlığı** (`*-dark-works-390.png`, `*-dark-my-work-390.png`): gri (#a09a9a civarı) şerit üstünde "ESER / HİZMET KAPSAMI" neredeyse görünmüyor.
3. **Mesajlar "Editör seç"** (`*-dark-messages-390.png`): select koyu temada beyaz zemin, yer tutucu metin görünmüyor.

## Dedektör eksikleri (önce bunlar; eski kodda bu 3 kusur FAIL vermeli)
- Dikey akış ölçütü yalnız `width < fontSize*0.9` arıyor. Ek ölçüt: çok kelimeli metin satır sayısı ≥ kelime sayısının %60'ı ise (kelime başına satır) ya da metin kutusu genişliği < 6 em iken ≥ 3 satır ise FAIL. Kapsayıcı sütun genişliği < 72 px ve içinde metin varsa da FAIL.
- Kontrast: arka plan yarı saydamsa üst üste katmanları alfa karışımıyla birleştir (şu an yalnız a≥0.99 zemin aranıyor, gri şerit büyük ihtimalle yarı saydam/karışım). `input, select, textarea` ve `::placeholder` rengi de denetlensin (placeholder için getComputedStyle(el,'::placeholder')).
- Koyu temada form kontrolünün zemini sayfa zemininden çok açıksa (göreli parlaklık farkı > 0.6) "tema dışı kontrol" FAIL.
- Taban çizgisi: düzeltmeden önce bu 3 ekranın FAIL verdiğini rapora yaz.

## Kabul
- 3 kusur giderilmiş; güçlü dedektör 0 FAIL; `npm test`, `npm run test:db`, `npm run typecheck`, `npm run next:build` 0.
- Commit at, push YOK. Rapor yolu ve önce/sonra FAIL sayıları yaz.
