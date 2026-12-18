# Rol ve yetki dilimi denetimi

## Kanıtlanan yüzey

- `workspace-app.tsx` içindeki `Ekip & yetki` ekranı yalnız CEO için davet, rol seçimi,
  askıya alma/etkinleştirme ve üyelikten çıkarma kontrollerini açar.
- API karşılığı `/api/team/invitations` ve `/api/team/members/[memberId]` route'larıdır.
  `admin` hedef rolü yalnız aktif CEO tarafından verilebilir; kişi kendi rolünü değiştiremez,
  kendisini çıkaramaz ve son CEO düşürülemez.
- Baş editör ve editör ortak ekip özetini okuyabilir; bu UI işlemleri görünmez ve API'de
  `requireRole(..., ['admin'])` ile reddedilir.
- `/api/admin/security` kullanıcı, platform rolü, izin ve güvenli audit özetini okur.
  `platform_role*` tabloları `eb_owner`/trusted migration alanında tutulur; uygulama rolüne
  doğrudan platform rolü veya izin yazma yetkisi verilmez.
- `/api/admin/roles` ve `/api/admin/roles/[roleId]/permissions` güvenli, tenant-scoped özel rol
  yönetimini sağlar. Özel rol yalnız aktif ve güvenli izin allow-list'inden yetki alır; finans,
  öğrenci ayrıntısı ve platform yetkisi custom role'a açılamaz.
- `customRoleId`, `customRoleCode` ve `customRoleLabel` ekip projeksiyonunda güvenli özet olarak
  görünür. Davet kabulü ve üyelik ataması aynı tenant ve aktif rol koşulundan geçer.

## Uygulanan kök düzeltme

- `032_role_authority_concurrency.sql`, `workspace_membership` için sürüm token'ı ekler.
- Rol/durum mutasyonu stale sürümde `MEMBER_VERSION_CONFLICT` ile durur ve değişiklik
  `version + 1` ile atomik ilerler.
- RLS'teki eski `admin + coordinator` yazma politikası kaldırıldı; üyelik mutasyonu artık
  yalnız aktif `admin` rolüne açık. Güvenli ekip okuması korunur.
- `041–045` migration'ları özel rol atama RLS'sini, duyuru izin köprüsünü, ekip projeksiyonunu
  ve deaktive üyelerin eşzamanlı admin okumasını ileriye dönük migration olarak ekler. Optimistic
  version gönderilmiş stale yazım, satır RLS okumasında geçici olarak gizlense bile 404 yerine
  `MEMBER_VERSION_CONFLICT` ile kapanır.

## Bilinçli açık

Platform rol/izin tanımlarını yöneten ayrı CRUD ekranı yoktur; bu tabloların uygulama rolüne
kapalı olması güvenlik kararıdır. Mevcut UI çalışma alanı üyelik rollerini ve güvenli custom
rolleri yönetir; platform scope yetkileri yalnız trusted migration alanında kalır.

## Test kapsamı

`backend/tests/role-authority.contract.test.mjs`, `custom-roles.contract.test.mjs`,
`custom-role-assignment.integration.mjs` ve `team-membership.authority.integration.mjs`
UI/API eşleşmesini, normal/boş/loading/hata/yetkisiz/eşzamanlı durumları, migration kayıt zincirini
ve RLS fail-closed kontratını doğrular. Yerel PostgreSQL kanıtı TESTED; production smoke
`UNVERIFIED`.
