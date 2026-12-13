create extension if not exists pg_net with schema extensions;
create function jornada.rotina() returns void language plpgsql security definer set search_path='' as $$
declare f uuid;
begin
 perform jornada.reter();
 perform jornada.limpar(v.id,true) from jornada.vinculo v where v.estado='pendente' and v.expira<=now();
 for f in select distinct lar from jornada.preferencia where casa is not null or trabalho is not null loop
  perform jornada.destacar(f);
 end loop;
 if exists(select 1 from jornada.vinculo where proxima<=now() and coalesce(bloqueio,'-infinity')<now()) then
  perform net.http_post(url:='https://apbqjbrqwulgohcjkxae.supabase.co/functions/v1/minha-jornada',
    headers:=jsonb_build_object('Content-Type','application/json','x-suiri-rotina',
    encode(extensions.hmac(floor(extract(epoch from now())/60)::text,jornada.segredo('rotina'),'sha256'),'hex')),
    body:='{"acao":"lote"}'::jsonb,timeout_milliseconds:=65000);
 end if;
end $$;
revoke all on function jornada.rotina() from public,anon,authenticated,service_role;
select cron.schedule('suiri-jornada-v1','* * * * *','select jornada.rotina()');
