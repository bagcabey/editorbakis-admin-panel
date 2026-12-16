# Backend release gate 02 — bağımsız kanıt kontrolü

**Kontrol tarihi:** 16 Aralık 2026  
**Kapsam:** Route/policy/repository/test kanıtı, SQL migration, gerçek session, PostgreSQL ve append-only DB enforcement.  
**Kod değişikliği:** Yok.

## Karar: VETO / NO-GO DEVAM EDİYOR

İlk dikey dilimin domain kanıtı eklenmiş ve sentetik testler geçmiştir; ancak dört üretim kanıtının hiçbiri tamamlanmamıştır. Bu nedenle önceki CEO/mimar veto kararı kaldırılmamıştır.

## 1. Bağımsız kontrol özeti

| Kanıt | Sonuç | Bağımsız bulgu |
|---|---|---|
| Route + policy bağlantısı | Kısmi / domain seviyesi | `http.ts` handler’ları `task-service` ve `transition-service` çağırıyor; policy update kararına bağlanmış. Gerçek uygulama adapter’ı ve read route’u yok. |
| Repository | Kısmi / test adapter’ı | Yalnız `MemoryEditorTaskRepository` var. PostgreSQL adapter’ı, `SELECT ... FOR UPDATE` ve gerçek transaction yok. |
| Test | Geçti, kapsam yetersiz | `npm test`: build + 7 test geçti. Testlerin tamamı memory repository ve sabit `authenticate` callback’i kullanıyor; DB/session integration kanıtı değil. |
| SQL migration | Kanıtlanmadı | `README.md` migration’ların execute edilmediğini söylüyor; `psql`, `pg_isready` ve `docker` bulunamadı. Temiz PostgreSQL migration çıktısı yok. |
| Gerçek session | Yok | Session, `http.ts` dependency olarak dışarıdan veriliyor; cookie/JWT/OIDC doğrulama, revocation, expiry veya kullanıcı durum sorgusu yok. |
| PostgreSQL | Yok | `package.json` yalnız TypeScript ve Node tiplerine sahip; PostgreSQL sürücüsü/ORM/migration runner yok. |
| Append-only DB enforcement | Yok | SQL’de yalnız yorum var; `REVOKE`, trigger, RLS veya ayrı audit writer rolü yok. Memory audit dizisi de DB enforcement değildir. |

## 2. Kanıtlanan olumlu kısım

Domain seviyesinde aşağıdaki davranışlar gerçekten çalışıyor:

- PATCH alanları `progress` ve `progressNote` ile sınırlı.
- `owner_id`, `status` ve benzeri alan enjeksiyonları reddediliyor.
- `If-Match` zorunlu; eski sürüm 409 conflict döndürüyor.
- Başka editör güvenli 404 alıyor ve denial audit memory adapter’a yazılıyor.
- Durum geçişi genel PATCH’ten ayrılmış.
- `in_progress → ready_for_review`, çıktı/DoD kanıtı bağlanana kadar kapalı.
- Kimliksiz istek repository mutation’a ulaşmıyor.

`npm test` sonucu: **7 test geçti, 0 başarısız**. Bu sonuç yalnızca domain contract testidir; üretim release kanıtı değildir.

## 3. Üretim gate’ini bozan somut bulgular

### 3.1 Policy görünür alanları response’a uygulanmıyor — P0

`policy.ts` owner için `visibleFields` listesi döndürüyor; ancak `http.ts` başarılı PATCH ve transition yanıtlarında doğrudan `result.task` serialize ediliyor. Bu nedenle policy’nin izin vermediği alanlar response’a giriyor.

Çalıştırılmış kontrol sonucu owner response anahtarları:

`assigneeId, blocker, dataClass, id, progress, progressNote, projectId, projectOwnerId, reviewerId, status, version, workspaceId`

Bu, `visibleFields` sözleşmesini fiilen bozan bir veri sızıntısıdır. En azından `workspaceId`, `dataClass`, `reviewerId`, `projectOwnerId` ve policy’de listelenmeyen diğer alanlar response’tan çıkarılmalı; read/update response serializer’ı merkezi policy projection kullanmalıdır. Bu düzeltme ve regression test olmadan gate geçemez.

### 3.2 Gerçek session yerine dependency injection var — P0

`http.ts` yalnız `authenticate(request): Promise<Session | null>` portunu tanımlıyor. Testlerde bu fonksiyon her istekte sabit session döndürüyor. Gerçek session adapter’ı:

- imza/cookie/token doğrulaması,
- expiry ve revocation,
- `app_user.status` kontrolü,
- workspace membership’in kaynaktan okunması,
- role değişiminden sonra eski session’ın etkisizleşmesi,
- audit correlation/session ID

kanıtlarını sağlamıyor. “401 testi geçti” gerçek authentication kanıtı değildir.

### 3.3 Memory transaction gerçek atomicity sağlamıyor — P0

Memory adapter `Map` üzerinde mutation yapıp audit’i ayrı `push` ediyor. Mutation başarılı, audit yazımı başarısız olursa rollback yok; iki eşzamanlı çağrının DB kilitleme davranışı da ölçülmüyor. `repository.ts` içindeki PostgreSQL ve `SELECT ... FOR UPDATE` ifadesi yalnız yorum/port beklentisi.

Zorunlu kanıt: gerçek PostgreSQL transaction içinde `SELECT ... FOR UPDATE`, mutation ve audit aynı commit sınırında çalışmalı; herhangi bir hata tüm işlemi geri almalı. Audit yazılamıyorsa domain mutation commit edilmemeli.

### 3.4 SQL çalıştırılmamış — P0

`backend/README.md` migration’ların uygulanmadığını zaten ilan ediyor. Bu incelemede ayrıca `psql`, `pg_isready` ve `docker` bulunmadı; PostgreSQL servisi de tespit edilmedi. Dolayısıyla aşağıdakiler bilinmiyor:

- SQL syntax ve temiz kurulum sonucu,
- FK döngüsü ve deferred constraint davranışı,
- enum/constraint/index planı,
- migration’ın tekrar çalıştırma davranışı,
- rollback ve veri kaybı etkisi,
- gerçek DB rol izinleri.

Migration execute çıktısı, schema dump/checksum ve rollback provası olmadan release kanıtı üretilemez.

### 3.5 Append-only DB enforcement yok — P0

`001_core.sql` audit tablosu için yalnız “UPDATE/DELETE deny edilmeli” yorumu içeriyor. Uygulama rolü, audit writer rolü, trigger, `REVOKE`, RLS veya DB-level policy oluşturulmuyor. `MemoryEditorTaskRepository.auditEvents` public mutable dizi olduğundan testte dışarıdan değiştirilebilir.

Zorunlu kanıt:

1. Uygulama rolünün `audit_event` UPDATE/DELETE yetkisi yok.
2. Ayrı writer rolü veya güvenilir DB trigger’ı append-only yazımı zorluyor.
3. Doğrudan SQL UPDATE/DELETE denemesi reddediliyor.
4. Retention/imha istisnası ayrı rol, prosedür ve kendi audit olayıyla çalışıyor.
5. Audit payload allowlist’i hassas plaintext taşımıyor.

## 4. Bu gate için zorunlu test paketi

### PostgreSQL migration

- Temiz ephemeral PostgreSQL’de 001 + 002 uygulanır.
- Aynı migration tekrar çalıştırma ve checksum testi yapılır.
- Schema dump release artifact olarak saklanır.
- Down migration veya expand/contract rollback tatbikatı yapılır.
- İki workspace, iki editör, bir kohort, private takvim, dosya ve audit seed’i sentetik olarak yüklenir.

### Gerçek session

- Geçersiz imza, expired token, revocation ve suspended/deactivated kullanıcı test edilir.
- Workspace membership değişiminden sonra eski session’ın erişimi reddedilir.
- Session actor/correlation bilgisi audit’te doğru görünür.
- Sabit test callback’i yerine gerçek session adapter’ı ile route integration testi çalışır.

### PostgreSQL repository

- Owner PATCH, transition ve conflict gerçek DB’de çalışır.
- İki eşzamanlı mutation’dan yalnız biri beklenen version ile kazanır.
- Mutation başarısız olursa task ve audit birlikte rollback olur.
- Cross-workspace task ID ile GET/PATCH reddedilir.
- Repository’nin tüm SQL sorguları policy scope’u taşır; memory filtresiyle sonradan gizleme yapılmaz.

### Response projection

- Her başarılı response, policy `visibleFields` ile karşılaştırılır.
- Owner, lead/coordinator ve güvenli özet rolleri için ayrı response contract testleri vardır.
- `workspaceId`, `dataClass`, reviewer, owner ve private alanların istemeden dönmediği assertion ile kanıtlanır.
- Arama, dashboard, notification ve export için aynı projection testi uygulanır.

### Append-only audit

- Uygulama DB rolüyle UPDATE/DELETE doğrudan denenir ve reddedildiği kanıtlanır.
- İzinli mutation, denied mutation, conflict, auth failure ve projection denial audit’e doğru reason/correlation ile yazılır.
- Audit yazma hatasında domain mutation commit olmaz.
- Audit satırındaki before/after payload hassas alanları içermez.

## 5. Veto kaldırma sırası

1. Response projection P0 sızıntısı kapatılır ve test eklenir.
2. Gerçek session adapter’ı ve kullanıcı/membership revocation kontrolü eklenir.
3. PostgreSQL driver/repository/transaction adapter’ı eklenir.
4. Migration temiz PostgreSQL’de çalıştırılır; schema dump ve rollback kanıtı alınır.
5. DB-level append-only audit enforcement uygulanır ve doğrudan saldırı testi geçer.
6. Aynı test paketi gerçek session + gerçek PostgreSQL ile çalıştırılır.
7. Bağımsız reviewer, dört kanıtı ve release checklist’ini imzalar.

**Son hüküm:** Route/policy/repository/test kanıtı domain düzeyinde ilerlemiş ve 7 test geçmiştir; fakat gerçek session, PostgreSQL migration, gerçek repository transaction’ı ve append-only DB enforcement yoktur. Üstelik response projection doğrulanmış bir P0 veri sızıntısı taşımaktadır. CEO/mimar veto kararı kesin olarak devam eder.
