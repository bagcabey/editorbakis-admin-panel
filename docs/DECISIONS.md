# Mimari kararlar

## D-001 — Ortak takvim ayrı salt-okunur görünüm

Ortak takvim, kişisel takvim formu yeniden kullanılmadan `SharedCalendarView` ile
render edilir. Böylece ortak görünümde POST/PATCH/DELETE yüzeyi bulunmaz; kişisel
notlar backend projection'ından sonra da görünmez.

## D-002 — Başarı yerine güvenli blokaj

Backend kanıtı bulunmayan audit, dosya veya kalite adımı başarı gibi gösterilmez.
Kullanıcıya neden ve gerekli sonraki bağımlılık açıklanır.

## D-003 — Hizmet kataloğu eser içinde seçilir

Hizmetler ayrı sidebar menülerine bölünmez. İş veya atölye oluştururken katalogdan
birden çok hizmet seçilir; bu seçim operasyon kapsamını belirler.

## D-004 — Sunucu yetkisi tek gerçek kaynak

UI menü gizleme yalnızca ergonomidir. Sahiplik, tenant, rol, grant, version,
idempotency ve audit sınırları route/domain katmanında uygulanır.
