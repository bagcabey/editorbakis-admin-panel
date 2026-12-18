-- Editör Bakış — yönetici üye ayrıntısı için daraltılmış son giriş erişimi.
-- Üye ayrıntısı route'u yalnızca admin rolüyle çalışır; uygulama rolüne
-- doğrudan geniş app_user okuması verilmez. RLS mevcut üyelik sınırını korur.

grant select (last_login_at) on public.app_user to eb_app;

