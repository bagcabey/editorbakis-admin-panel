# Profil / avatar / workshop CSRF QA kanıtı

Tarih: 17 Aralık 2026

## Kök nedenler

### `profile-availability` 400

Profil route'unda 400, geçersiz veri dalları için bilinçli sonuçtur:
`INVALID_TIMEZONE`, `PROFILE_PATCH_INVALID`, `AVAILABILITY_INVALID` ve benzeri
girdiler `errorResponse` tarafından 400'e çevrilir. Entegrasyon testindeki geçerli
müsaitlik gövdesi bu sınıfa girmiyor; ancak test helper'ı tarayıcının otomatik
gönderdiği `Origin` başlığını göndermediği için strict CSRF sınırında valid akışa
ulaşamıyordu. Bu nedenle helper artık `http://local.test` origin'ini hem request
başlığına hem de test worker'ının `EDITORBAKIS_APP_ORIGIN` değerine kuruyor.

### `profile-avatar` 403

Avatar PATCH/DELETE cookie tabanlı mutation'dır. `authenticateRequest` bütün
state-changing isteklerde `assertSameOrigin` çağırır. Test helper'ı `Origin`
göndermediği için istek ya `CSRF_ORIGIN_NOT_CONFIGURED` (uygulama origin'i yoksa)
ya da `CSRF_PROVENANCE_REQUIRED` ile 403'e düşüyordu. Avatar payload ve sahiplik
kontrolleri bu aşamaya hiç ulaşmıyordu.

### QA workshop `UNKNOWN_FIELD` testi

Workshop POST helper'ı `http://local/api/workshops` adresini kullandığı halde
`Origin` başlığı üretmiyordu. `EDITORBAKIS_APP_ORIGIN`/`EDITORBAKIS_PUBLIC_URL`
test worker'ında yoksa CSRF bilinçli olarak `CSRF_ORIGIN_NOT_CONFIGURED` döndürüyor;
`UNKNOWN_FIELD` allow-list regresyonu route'a ulaşmadan maskeleniyordu. Helper
adresini `http://local.test` ile hizaladım ve aynı origin başlığını ekledim.

## Uygulanan düzeltmeler

- `tests/helpers/csrf-test.mjs`: deterministik same-origin test helper'ı eklendi.
- `tests/profile-availability.integration.mjs`: profile GET/PATCH istekleri helper'ı kullanıyor.
- `tests/profile-avatar.integration.mjs`: avatar GET/PATCH/DELETE istekleri helper'ı kullanıyor.
- Avatar asset GET'i artık açıkça `/api/profile?asset=avatar` URL'sini kullanıyor; profil JSON URL'si ile binary asset URL'si birbirine karışmıyor.
- `tests/qa.unknown-field.regression.integration.mjs`: workshop POST helper'ı origin gönderiyor.
- `tests/csrf.unit.test.mjs`: CSRF'nin konfigürasyon yokken fail-closed, doğru origin varken geçer olduğu kanıtlandı.

Üretim CSRF politikası gevşetilmedi; eksik origin konfigürasyonu hâlâ 403'tür.

## Test kanıtı

Komut:

```text
npm test
```

Sonuç: **155 test, 137 başarılı, 0 hatalı, 18 skip**.

Hedefli profil/avatar/CSRF/UNKNOWN_FIELD kümesi: **8 başarılı, 0 hatalı, 3
PostgreSQL entegrasyon testi skip**. Skip nedeni bu çalışma ortamında
`EDITORBAKIS_DATABASE_URL` bulunmamasıdır; gerçek PostgreSQL sonucu olarak
değerlendirilmemelidir.

Avatar URL düzeltmesi sonrası hedefli avatar komutu:

```text
node --test tests/profile-avatar.contract.test.mjs tests/profile-avatar.integration.mjs
```

Sonuç: **2 başarılı, 0 hatalı, 1 PostgreSQL entegrasyon testi skip**.
