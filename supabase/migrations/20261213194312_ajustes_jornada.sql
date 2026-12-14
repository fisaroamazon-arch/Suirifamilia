-- Revalidar antes de cada entrega e retirar o aviso genérico em todos os aparelhos.
create function jornada.exibir_aviso(f uuid,u uuid,tipo_aviso text) returns boolean language plpgsql stable set search_path='' as $$
declare d date:=jornada.hoje(); p jornada.preferencia;
begin
 select * into p from jornada.preferencia where lar=f and membro=u;
 if not found then return false;end if;
 if tipo_aviso='semana' and p.semanal then
  d:=jornada.segunda(d)-7;
  return exists(select from jornada.destaque where lar=f and inicio=d)
   and exists(select from jornada.cartoes(f,d)) and not exists(select from jornada.recibo where lar=f and membro=u and dia=d and tipo='leitura');
 elsif tipo_aviso='folga' and p.folga then
  return exists(select 1 from jornada.vinculo v join jornada.dados a on a.vinculo=v.id
   where v.membro=u and v.lar=f and jornada.valido(v) and v.gerado>=d::timestamp at time zone 'America/Sao_Paulo'
    and a.tipo='folga' and a.dia=d);
 end if;
 return false;
end $$;
revoke all on function jornada.exibir_aviso(uuid,uuid,text) from public,anon,authenticated,service_role;

create or replace function jornada.aviso(f uuid,u uuid,tipo_aviso text) returns boolean language plpgsql set search_path='' as $$
declare p jornada.preferencia; h time:=(now() at time zone 'America/Sao_Paulo')::time; d date:=jornada.hoje();
begin
 select * into p from jornada.preferencia where lar=f and membro=u;
 if not found or h<p.hora or (case when p.silencio_de>p.silencio_ate then h>=p.silencio_de or h<p.silencio_ate
 else h>=p.silencio_de and h<p.silencio_ate end) then return false;end if;
 if not jornada.exibir_aviso(f,u,tipo_aviso) then return false;end if;
 if tipo_aviso='semana' then d:=jornada.segunda(d)-7; end if;
 insert into jornada.recibo values(f,u,d,tipo_aviso) on conflict do nothing;
 return found;
end $$;

create or replace function jornada.pessoal(acao text,u uuid,a jsonb) returns jsonb language plpgsql set search_path='' as $$
declare
 m public.membros; titular public.membros; v jornada.vinculo; pref jornada.preferencia; f uuid; alvo uuid;
 seg date:=jornada.segunda(jornada.hoje()); s date; previa date; compartilhar date; escolha text;
 visivel boolean; r jsonb; p jornada.previsao; itens jsonb; k text; t uuid;
begin
 select * into titular from public.membros where id=u for share;
 f:=titular.familia_id;
 if f is null or f is distinct from (a->>'lar')::uuid or not exists(select 1 from public.familias where id=f)
   or not exists(select 1 from auth.sessions where user_id=u and id=(a->>'sessao')::uuid and (not_after is null or not_after>now()))
   then raise insufficient_privilege;end if;
 select * into m from public.membros where id=(a->>'perfil')::uuid and familia_id=f;
 if not found or (m.id<>u and (jornada.adulto(m) or not jornada.adulto(titular))) then raise insufficient_privilege;end if;
 if acao in ('coletiva','agradecer','aviso','destaque','preferencias','criancas') and
  (titular.permissoes->>'familia'='false' or m.permissoes->>'familia'='false') then raise insufficient_privilege;end if;
 if acao in ('coletiva','agradecer','destaque') then
  s:=coalesce((a->>'inicio')::date,seg-7);
  if s<>jornada.segunda(s) or s>=seg or s+6<jornada.hoje()-89 then raise exception 'Semana indisponível';end if;
  perform jornada.destacar(f);
  if acao='destaque' then
   return jsonb_build_object('mostrar',exists(select from jornada.destaque where lar=f and inicio=seg-7)
     and exists(select from jornada.cartoes(f,seg-7)) and not exists(
      select from jornada.recibo where membro=m.id and lar=f and dia=seg-7 and tipo='leitura'));
  end if;
  if acao='agradecer' then
   alvo:=(a->>'destino')::uuid;
   if alvo=m.id or a->>'confirmar' is distinct from 'true' or not exists(
    select from jornada.cartoes(f,s) c where c->>'membro'=alvo::text) then raise insufficient_privilege;end if;
   insert into jornada.obrigado values(f,s,m.id,alvo) on conflict do nothing;
   return '{"ok":true}';
  end if;
  select coalesce(jsonb_agg(c),'[]') into r from jornada.cartoes(f,s) c;
  if jsonb_array_length(r)>0 then insert into jornada.recibo values(f,m.id,s,'leitura') on conflict do nothing;end if;
  return jsonb_build_object('inicio',s,'fim',s+6,'mais_recente',seg-7,'primeira',jornada.segunda(jornada.hoje()-89),'cartoes',r);
 end if;
 if m.id<>u or not jornada.adulto(titular) then raise insufficient_privilege;end if;
 perform pg_advisory_xact_lock(hashtext('jornada'),hashtext(u::text));
 select * into v from jornada.vinculo where membro=u and lar=f and estado<>'revogar' for update;
 if v.estado='pendente' and v.expira<=now() then
  perform jornada.limpar(v.id,true);v:=null;
  if acao='ver' then return jornada.minha(v,m)||jsonb_build_object('estado','expirado','admin',m.papel='adm');end if;
  if acao in ('sincronizar','estado') then return '{"estado":"expirado"}';end if;
 end if;
 if acao='iniciar' then
  if v.id is not null then return '{"erro":"existente"}';end if;
  if not jornada.permitir('criar:'||u,3) or (select count(*) from jornada.vinculo where usuario=u and expira>now())>=5 then return '{"erro":"limite"}';end if;
  if jornada.segredo('anon_empresa') is null then return '{"erro":"indisponivel"}';end if;
  if a->>'cnpj' !~ '^[A-Z0-9]{12}[0-9]{2}$' or a->>'chave' !~ '^[a-f0-9]{64}$' or a->>'pedido' !~ '^[a-f0-9]{64}$'
   or a->>'pedido'=a->>'chave' then raise exception 'Formato inválido'; end if;
  insert into jornada.vinculo(usuario,membro,lar,estado,pedido,cnpj,destino,desafio,chave,expira)
  values(u,u,f,'pendente',encode(sha256(convert_to(a->>'pedido','utf8')),'hex'),a->>'cnpj',
   left(coalesce(nullif(left(trim(m.nome),1),''),'•')||'*** • '||left(a->>'email',1)||'***@'||left(split_part(a->>'email','@',2),1)||'***',80),
   encode(sha256(convert_to(a->>'chave','utf8')),'hex'),extensions.pgp_sym_encrypt(a->>'chave',jornada.segredo('cofre'),'cipher-algo=aes256'),now()+interval '10 minutes');
  return jsonb_build_object('pedido',a->>'pedido');
 elsif acao='desvincular' then
  if v.id is not null and v.id=(a->>'geracao')::uuid then perform jornada.limpar(v.id,true);return jsonb_build_object('revogar',v.id);end if;
  return '{"ok":true}';
 elsif acao='sincronizar' then
  if not jornada.permitir('sync:'||u,16) then return '{"erro":"limite"}';end if;
  return jsonb_build_object('id',v.id);
 elsif acao='estado' then
  return jsonb_build_object('estado',coalesce(v.estado,'livre'),'geracao',v.id,'expira',case when v.estado='pendente' then v.expira end,
    'pronto',jornada.segredo('anon_empresa') is not null,'ultima',v.ultima,'falha',coalesce(v.falhas>0,false),
    'avisos',exists(select from jornada.preferencia where lar=f and membro=u and (folga or semanal)));
 elsif acao='aviso' then
  return jsonb_build_object('enviar',jornada.aviso(f,u,a->>'tipo'),
    'retirar',not jornada.exibir_aviso(f,u,a->>'tipo'));
 elsif acao='criancas' then
  if m.papel<>'adm' then raise insufficient_privilege;end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'nome',b.nome,'casa',pr.casa,
    'tarefas',(select count(*) from jornada.confirmadas h where h.lar=f and h.membro=b.id and h.fim>=seg::timestamp at time zone 'America/Sao_Paulo')))
    from public.membros b left join jornada.preferencia pr on pr.lar=f and pr.membro=b.id where b.familia_id=f and not jornada.adulto(b)
    and coalesce(b.permissoes->>'missoes','true')<>'false' and coalesce(b.permissoes->>'familia','true')<>'false'),'[]');
 elsif acao='preferencias' then
  alvo:=coalesce((a->>'kid')::uuid,u);
  if alvo<>u and (m.papel<>'adm' or not exists(select from public.membros b where b.familia_id=f and b.id=alvo
    and not jornada.adulto(b) and coalesce(b.permissoes->>'missoes','true')<>'false' and coalesce(b.permissoes->>'familia','true')<>'false')) then raise insufficient_privilege;end if;
  select * into pref from jornada.preferencia where lar=f and membro=alvo;
  compartilhar:=case when a->>'inteira'='true' then seg else seg+7 end;
  if a->>'inteira'='true' and (a->>'semana')::date is distinct from seg then raise exception 'Confira a semana';end if;
  if a->>'trabalho'='true' and (alvo<>u or not coalesce(jornada.valido(v) and 'contribuicoes'=any(v.campos),false)) then raise insufficient_privilege;end if;
  insert into jornada.preferencia as pr(lar,membro,casa,trabalho,semanal,folga,hora,silencio_de,silencio_ate,lazer)
  values(f,alvo,case when a->>'casa'='true' then coalesce(pref.casa,compartilhar) end,
   case when a->>'trabalho'='true' then coalesce(pref.trabalho,compartilhar) end,
   coalesce(alvo=u and a->>'semanal'='true',false),coalesce(alvo=u and a->>'folga'='true' and 'folgas'=any(v.campos),false),
   coalesce((a->>'hora')::time,'09:00'),coalesce((a->>'silencio_de')::time,'22:00'),coalesce((a->>'silencio_ate')::time,'08:00'),
   array(select distinct z from jsonb_array_elements_text(a->'lazer') z where z in ('livre','descanso','casa','familia')))
  on conflict(lar,membro) do update set casa=excluded.casa,trabalho=excluded.trabalho,semanal=excluded.semanal,
   folga=excluded.folga,hora=excluded.hora,silencio_de=excluded.silencio_de,silencio_ate=excluded.silencio_ate,lazer=excluded.lazer;
  return '{"ok":true}';
 elsif acao='pagamento' then
  if m.permissoes->>'gastos'='false' or a->>'confirmar' is distinct from 'true' then raise insufficient_privilege;end if;
  k:=a->>'item'; escolha:=a->>'escolha';
  perform pg_advisory_xact_lock(hashtext(f::text),hashtext('suiri:v7:finance'));
  if escolha='excluir' then
   update jornada.livro set excluido=true where membro=u and lar=f and item=k and not manual returning lancamento into t;
   delete from public.transacoes where id=t and membro_id=u and familia_id=f and suiri_jornada;
   delete from jornada.previsao where item=k and vinculo=v.id;
   return '{"ok":true}';
  end if;
  select * into strict p from jornada.previsao where item=k and vinculo=v.id;
  if not jornada.valido(v) or v.gerado is distinct from (a->>'gerado')::timestamptz then raise exception 'Atualize o pagamento';end if;
  if escolha='confirmar' and p.dados->>'tipo'='folha' and p.dados->>'pago'='false'
   and not exists(select from jornada.previsao z where z.vinculo=v.id and z.dados->>'grupo'=p.dados->>'grupo' and z.revisao) then
   insert into jornada.livro(lar,membro,item,confirmado) select f,u,z.item,true from jornada.previsao z
    where z.vinculo=v.id and z.dados->>'grupo'=p.dados->>'grupo' on conflict(item) do update set confirmado=true;
  elsif escolha='conciliar' and p.existente is not null then
   insert into jornada.livro(lar,membro,item,lancamento,manual) select f,u,k,b.id,true from public.transacoes b
    where b.id=p.existente and b.familia_id=f and b.membro_id=u and b.valor*100=(p.dados->>'centavos')::bigint;
   if not found then raise exception 'Revisar pagamento';end if;
  elsif (escolha in ('associar','substituir') and p.sugestao is not null and p.existente is null) or escolha='separado' then
   update jornada.previsao set escolha=a->>'escolha' where item=k;
  else raise exception 'Revisar pagamento'; end if;
  select jsonb_agg(z.dados) into itens from jornada.previsao z where z.vinculo=v.id;
  perform jornada.financeiro(v,itens);
  return '{"ok":true}';
 elsif acao='ver' then
  return jornada.minha(v,m)||jsonb_build_object('geracao',v.id,'gerado',v.gerado,'admin',m.papel='adm');
 end if;
 raise insufficient_privilege;
end $$;

create or replace function jornada.reter() returns void language plpgsql set search_path='' as $$
declare corte date:=jornada.hoje()-89;
begin
 delete from jornada.casa where fim < (corte::timestamp at time zone 'America/Sao_Paulo');
 delete from jornada.recibo where dia<corte-6;
 delete from jornada.destaque where inicio<corte-6;
 delete from jornada.obrigado where inicio<corte-6;
 delete from jornada.limite where janela<now()-interval '20 minutes';
 delete from jornada.previsao where (dados->>'data')::date<corte;
 -- Neutralizar apenas folgas reconfirmadas no próprio dia, sem inferir ausências.
 update jornada.dados d set tipo='descanso',valor='{}'::jsonb from jornada.vinculo v
 where d.tipo='folga' and d.vinculo=v.id and d.dia between corte and jornada.hoje()-1
 and v.falhas=0 and 'folgas'=any(v.campos) and (v.gerado at time zone 'America/Sao_Paulo')::date=d.dia;
 -- Somente totais, nunca texto, folha, ponto semanal ou valores monetários.
 with retirados as (delete from jornada.dados d where
  case d.tipo when 'semana' then d.dia+6<corte when 'folga' then d.dia<jornada.hoje() else d.dia<corte end returning *)
 insert into jornada.mensal as a
 select r.vinculo,r.titular,r.origem,date_trunc('month',r.dia)::date,
 count(*) filter(where tipo='missao'),sum(coalesce(jsonb_array_length(valor->'subtarefas'),0)),
 sum((valor->>'segundos')::bigint) filter(where tipo='dia'),sum((valor->>'xp_centesimos')::bigint) filter(where tipo='dia')
 from retirados r join jornada.vinculo v on r.vinculo=v.id
 where 'estatisticas'=any(v.campos) and tipo in ('dia','missao')
 group by 1,2,3,4
 on conflict(titular,origem,mes) do update set tarefas=a.tarefas+excluded.tarefas,partes=a.partes+excluded.partes,
 segundos=coalesce(a.segundos,0)+coalesce(excluded.segundos,0),xp=coalesce(a.xp,0)+coalesce(excluded.xp,0);
end $$;

create or replace function jornada.importar(v jornada.vinculo,r jsonb) returns void language plpgsql set search_path='' as $$
declare ger timestamptz:=(r->>'gerado_em')::timestamptz; orig uuid:=(r->>'origem')::uuid;
 autorizados text[]:=array(select jsonb_array_elements_text(r->'campos')); inicio timestamptz:=(r->>'desde')::timestamptz;
begin
 if v.gerado is not null and ger<=v.gerado then
  update jornada.vinculo set reserva=null,bloqueio=null,proxima=now()+interval '1 minute' where id=v.id;return;
 end if;
 if ger is null or orig is null or inicio is null or r->>'estado'<>'vinculado' or r->>'versao'<>'1'
    or ger>now()+interval '1 minute' or ger<now()-interval '10 minutes'
    or (r->>'hoje')::date<>jornada.hoje() or (v.origem is not null and orig<>v.origem)
    or (v.campos is not null and not autorizados<@v.campos) then raise exception 'Retrato inválido'; end if;
 if not exists(select 1 from public.membros m where m.id=v.usuario and m.familia_id=v.lar and jornada.adulto(m)
   and m.id=v.membro) then perform jornada.limpar(v.id,true);return;end if;
 perform jornada.reter();
 update jornada.vinculo set estado='ativo',pedido=null,destino=null,desafio=null,cnpj=null,reserva=null,bloqueio=null,
  origem=orig,empresa=left(r->>'empresa',120),campos=autorizados,desde=inicio,gerado=ger,ultima=now(),falhas=0,
  proxima=now()+interval '15 minutes' where id=v.id returning * into v;
 if not ('contribuicoes'=any(autorizados)) then
  update jornada.preferencia set trabalho=null where membro=v.usuario and lar=v.lar;
 end if;
 if not ('folgas'=any(autorizados)) then update jornada.preferencia set folga=false where membro=v.usuario and lar=v.lar; end if;
 if not ('estatisticas'=any(autorizados)) then delete from jornada.mensal where vinculo=v.id;
 else
  update jornada.mensal set xp=case when 'xp'=any(autorizados) then xp end,
   segundos=case when 'tempo'=any(autorizados) then segundos end,
   tarefas=case when 'missoes'=any(autorizados) then tarefas else 0 end,partes=case when 'missoes'=any(autorizados) then partes else 0 end
   where vinculo=v.id;
 end if;
 delete from jornada.dados where vinculo=v.id and
  (tipo<>'descanso' or not ('folgas'=any(autorizados)) or dia<(inicio at time zone 'America/Sao_Paulo')::date);
 insert into jornada.dados(vinculo,titular,origem,tipo,id,dia,valor)
 select v.id,v.membro,orig,t.tipo,t.id,t.dia,t.valor from jsonb_to_recordset(r->'linhas') t(tipo text,id text,dia date,valor jsonb)
 where case t.tipo when 'semana' then 'contribuicoes'=any(autorizados) and t.dia+6>=greatest(jornada.hoje()-89,(inicio at time zone 'America/Sao_Paulo')::date)
  and t.dia<=jornada.hoje() and t.dia=jornada.segunda(t.dia)
 when 'folga' then 'folgas'=any(autorizados) and t.dia between jornada.hoje() and jornada.hoje()+30
 else t.dia between greatest(jornada.hoje()-89,(inicio at time zone 'America/Sao_Paulo')::date) and jornada.hoje()
 and ((t.tipo='dia' and autorizados&&array['xp','tempo']) or (t.tipo='missao' and 'missoes'=any(autorizados))) end;
 perform jornada.financeiro(v,case when 'financeiro'=any(autorizados) then r->'itens' end);
end $$;
