# OIDC / SSO Session Contract

**Durum:** Adapter ve Route Handler wiring tamam; gerçek sağlayıcı/DB doğrulaması bekliyor.

## Runtime değişkenleri

```text
EDITORBAKIS_DATABASE_URL
EDITORBAKIS_OIDC_ISSUER
EDITORBAKIS_OIDC_AUDIENCE
EDITORBAKIS_OIDC_JWKS_URL
```

Eksik değişkenlerde route fail-closed davranır ve güvenli `500 INTERNAL_ERROR`
ile request ID döndürür; anonim erişim veya sahte rol kabul edilmez.

## Doğrulama sırası

1. `Authorization: Bearer <JWT>` başlığı alınır.
2. Remote JWKS ile imza doğrulanır; yalnız `RS256`/`ES256` varsayılan algoritmaları kabul edilir.
3. `iss`, `aud`, `sub`, `exp`, saat toleransı ve token bütünlüğü doğrulanır.
4. JWT içindeki rol/workspace claim’leri yetki kaynağı olarak kullanılmaz.
5. `sub = app_user.external_subject` ile veritabanından aktif kullanıcı ve güncel workspace üyelikleri okunur.
6. Kullanıcı pasif/suspended/deactivated ise veya üyelik yoksa session yok sayılır.
7. Domain policy gerçek DB üyelik snapshot’ı ile karar verir.

Bu tasarım rol değişikliğinin token süresi dolana kadar beklemesini engeller; her
istekte aktif kullanıcı ve üyelik DB’den tekrar okunur. OIDC sağlayıcısı seçimi
adapter sınırında tutulduğu için uygulamaya parola/MFA sırrı gömülmez.

## Kabul testleri

- geçerli imzalı token + aktif kullanıcı + üyelik → session;
- yanlış imza, yanlış issuer/audience, expired, eksik sub → 401;
- aktif olmayan kullanıcı veya silinmiş üyelik → 401;
- JWT’ye eklenmiş sahte role/workspace claim’i → dikkate alınmaz;
- JWKS/DB hatası → güvenli 500, hassas ayrıntı yok;
- aynı token ile membership değişikliği sonrası yeni policy sonucu;
- correlation/request ID audit zincirinde korunur.

Şu an parser ve domain wiring testlidir; gerçek issuer/JWKS/PostgreSQL integration
kanıtı yoktur. Bu nedenle release gate kapanmış sayılmaz.
