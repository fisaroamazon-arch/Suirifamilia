-- Leitura de uma única credencial pelo servidor de notificações.
create function public.suiri_push_config() returns text
language sql stable security definer set search_path='' as $$
 select decrypted_secret from vault.decrypted_secrets where name='SUIRI_FCM_SERVICE_ACCOUNT'
$$;
revoke all on function public.suiri_push_config() from public,anon,authenticated;
grant execute on function public.suiri_push_config() to service_role;
