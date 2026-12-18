-- Entradas no calendário de São Paulo. Só o caminho autenticado de leitura pode chamar este cálculo.
create function jornada.resumo_familiar_mes(f uuid, eu uuid, mes date)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare hoje date:=jornada.hoje(); data_de date; data_ate date; pessoas jsonb;
begin
 if mes is null or extract(day from mes)<>1 or mes>hoje or mes<date_trunc('month',(hoje-89)::timestamp)::date
    then raise exception 'Mês fora do histórico disponível';end if;
 data_de:=greatest(mes,hoje-89);
 data_ate:=least(hoje,(mes+interval '1 month')::date-1);
 with semanas as (
   select x::date seg,greatest(data_de,x::date) de,least(data_ate,x::date+6) ate
   from generate_series(jornada.segunda(data_de)::timestamp,data_ate::timestamp,interval '7 days') x
 ), familia as (
   select m.id,coalesce(nullif(trim(m.nome),''),'Familiar') nome,
     case when coalesce(m.permissoes->>'missoes','true')<>'false'
       then case when m.id=eu then data_de else p.casa end end casa_desde,
     case when m.id=eu then data_de else p.trabalho end trabalho_desde,
     v.id vinculo,v.origem,v.gerado
   from public.membros m
   left join jornada.preferencia p on p.lar=f and p.membro=m.id
   left join jornada.vinculo v on v.lar=f and v.membro=m.id and v.usuario=m.id
     and jornada.adulto(m) and jornada.valido(v) and 'contribuicoes'=any(v.campos)
   where m.familia_id=f and coalesce(m.permissoes->>'familia','true')<>'false'
 ), casa as (
   select c.membro,jornada.segunda((c.fim at time zone 'America/Sao_Paulo')::date) seg,count(*) n
   from jornada.confirmadas c join familia m on m.id=c.membro
   where c.lar=f and m.casa_desde is not null
      and c.fim >= (greatest(data_de,m.casa_desde)::timestamp at time zone 'America/Sao_Paulo')
      and c.fim < ((data_ate+1)::timestamp at time zone 'America/Sao_Paulo') and c.fim<=now()
   group by 1,2
 ), linhas as (
   select m.id,m.nome,s.*,
    case when s.ate>=m.casa_desde then coalesce(c.n,0) end casa,
    case when s.seg>=hoje-89 and s.seg>=mes and s.seg+6<mes+interval '1 month' then d.valor
         when d.valor->'por_mes' ? to_char(mes,'YYYY-MM') and s.seg>=hoje-89
           then d.valor->'por_mes'->to_char(mes,'YYYY-MM')
         when s.seg>=mes and s.seg>=hoje-89 and s.ate=hoje then d.valor
         -- Um pacote antigo sem a divisão não pode atribuir a semana inteira a um dos meses.
    end profissional,
    (s.seg+6>=hoje or (s.de=hoje-89 and s.seg<s.de) or coalesce((d.valor->>'parcial')::boolean,false)
     or (d.valor is not null and (m.gerado at time zone 'America/Sao_Paulo')::date<s.ate)) parcial
   from familia m cross join semanas s left join casa c on c.membro=m.id and c.seg=s.seg
   left join jornada.dados d on d.vinculo=m.vinculo and d.titular=m.id and d.origem=m.origem
     and d.tipo='semana' and d.dia=s.seg and d.id=s.seg::text and s.ate>=m.trabalho_desde
 ), resumo as (
   select id,nome,jsonb_agg(jsonb_build_object(
     'de',de,'ate',ate,'casa',casa,'empresa',(profissional->>'missoes_concluidas')::int,
     'segundos',(profissional->>'segundos_trabalhados')::bigint,'parcial',parcial
   ) order by de) semanas from linhas group by id,nome
 )
 select coalesce(jsonb_agg(jsonb_build_object('membro',id,'nome',nome,'semanas',semanas)
   order by nome,id),'[]'::jsonb) into pessoas from resumo;
 return jsonb_build_object('mes',mes,'de',data_de,'ate',data_ate,'pessoas',pessoas);
end $$;
revoke all on function jornada.resumo_familiar_mes(uuid,uuid,date) from public,anon,authenticated,service_role;

-- Inserir apenas uma variante de leitura após as verificações preexistentes de sessão, lar e titular.
do $migrar$
declare
 alvo regprocedure := 'jornada.pessoal(text,uuid,jsonb)'::regprocedure;
 trecho text := 'if m.id<>u or not jornada.adulto(titular) then raise insufficient_privilege;end if;';
 extra text := $novo$
 if acao='ver' and a ? 'mes_familiar' then
  if titular.permissoes->>'familia'='false' or coalesce(a->>'mes_familiar','') !~ '^[0-9]{4}-[0-9]{2}-01$'
     then raise insufficient_privilege;end if;
  return jornada.resumo_familiar_mes(f,u,(a->>'mes_familiar')::date);
 end if;$novo$;
 corpo text:=pg_get_functiondef(alvo);
begin
 if (select md5(prosrc) from pg_proc where oid=alvo) is distinct from '1c9c625998136c887f51687b1ebb03aa'
     or strpos(corpo,trecho)=0 then raise exception 'Revisar a função pessoal instalada';end if;
 execute replace(corpo,trecho,trecho||extra);
end $migrar$;
