# Yetki ve görünürlük matrisi

| Alan | Editör | Baş editör | CEO / admin |
|---|---|---|---|
| Kendi işini oluşturma/güncelleme | Evet | Evet | Evet |
| Başkasının işini okuma | Güvenli özet | Güvenli özet | Güvenli özet + denetim |
| Başkasının işini değiştirme/silme | Hayır | Grant yoksa hayır | Politika kapsamında |
| Kendi takvimini değiştirme | Evet | Evet | Evet |
| Ortak takvim | Salt okunur | Salt okunur | Salt okunur |
| Kendi atölyesi/öğrencileri | Evet | Evet | Evet |
| Başkasının atölyesi | Güvenli özet | Güvenli özet | Güvenli özet |
| Öğrenci özel verisi | Kendi atölyesi | Sahiplik/grant varsa | Yetkili yönetim politikası |
| Mesajlaşma | Ekip üyeleriyle | Ekip üyeleriyle | Ekip üyeleriyle |
| Kurumsal duyuru/kütüphane yazma | Hayır | Politika/grant | Evet |
| Kendi hak edişi/belgesi | Evet | Evet | Evet |
| Başkasının finans/belgesi | Hayır | Hayır | Yetkili yönetici |
| Teslim onayı | Talep edebilir | Talep edebilir | Karar verir |
| Üye daveti/rol değişimi | Hayır | Yetki verilirse | Evet |
| Geçici yetki | Kendine veremez | CEO grant’i gerekir | Oluşturur/iptal eder |
| Audit/işlem geçmişi | Kendi izin verilen görünümü | Yetki kapsamı | Tam yönetim görünümü |

## Sunucu zorunlulukları

Menüde görünmeyen bir alan da API’de aynı kurala uymalıdır. Her mutasyon tenant,
rol, sahiplik, optimistic version, idempotency ve audit sınırlarından geçer.
Finans, kişisel belge, öğrenci ve özel not alanları ortak arama/notification/cache
projeksiyonlarına sızdırılamaz.
