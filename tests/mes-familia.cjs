const assert=require('node:assert/strict');
module.exports = async ({db,q,eu,ana,bia,fora,kid,lar,normalizar,id}) => {
  const mes = (m,u=bia,extra={}) => eu('ver',{mes_familiar:m+'-01',...extra},u);
  await db.exec("begin; create or replace function jornada.hoje() returns date language sql stable set search_path='' as $$ select date '2026-12-14' $$;");
  try {
    const origem=id(), v=id();
    await q("insert into jornada.vinculo(id,usuario,membro,lar,estado,origem,chave,campos,gerado,ultima,expira) values($1,$2,$2,$3,'ativo',$4,'test',array['contribuicoes'],now(),now(),now())",[v,ana,lar,origem]);
    const semanas=[
      {inicio:'2026-11-30',fim:'2026-12-06',parcial:false,missoes_concluidas:3,segundos_trabalhados:27000,
        por_mes:{'2026-11':{missoes_concluidas:1,segundos_trabalhados:6300,salario:333},'2026-12':{missoes_concluidas:2,segundos_trabalhados:20700},sigilo:1}},
      {inicio:'2026-12-07',fim:'2026-12-13',parcial:false,missoes_concluidas:0,segundos_trabalhados:0},
    ];
    const dados={versao:1,estado:'vinculado',origem,empresa:'Teste',gerado_em:'2026-12-14T20:00:00Z',hoje:'2026-12-14',desde:'2026-11-01T03:00:00Z',campos:['contribuicoes'],semanas};
    const linhas=normalizar(dados,null).linhas;
    assert(!/salario|sigilo/.test(JSON.stringify(linhas)));
    assert.equal(normalizar(dados,[]).linhas.length,0);
    for(const l of linhas)await q("insert into jornada.dados(vinculo,titular,origem,tipo,id,dia,valor) values($1,$2,$3,'semana',$4::text,$4::text::date,$5)",[v,ana,origem,l.id,l.valor]);
    const registro=(d,id)=>d.pessoas.find(x=>x.membro===id);
    let painel=await mes('2026-12');
    assert.equal(painel.pessoas.length,3);
    assert.equal(registro(painel,fora),undefined);
    assert.equal(registro(painel,bia).semanas[0].casa,0);
    assert.equal(registro(painel,ana).semanas[0].empresa,null);
    assert.equal(registro(painel,ana).semanas[0].casa,null);
    assert.equal(registro(await mes('2026-12',ana),ana).semanas[0].segundos,20700);
    await q("insert into jornada.preferencia(lar,membro,casa,trabalho) values($1,$2,'2026-12-07','2026-11-23')",[lar,ana]);
    painel=await mes('2026-12');
    const s=registro(painel,ana).semanas;
    assert.deepEqual(s.map(x=>[x.de,x.ate]),[['2026-12-01','2026-12-06'],['2026-12-07','2026-12-13'],['2026-12-14','2026-12-14']]);
    assert.equal(s[0].empresa,2);assert.equal(s[0].segundos,20700);
    assert.equal(s[0].casa,null);assert.equal(s[1].casa,0);
    assert.equal(s[1].empresa,0);assert.equal(s[1].segundos,0);
    const fim=registro(await mes('2026-11'),ana).semanas.at(-1);
    assert.equal(fim.empresa,1);assert.equal(fim.segundos,6300);
    assert(!/titulo|financeiro|entrada|saida|salario|sigilo|empresa_id/.test(JSON.stringify(painel)));
    await q('update jornada.vinculo set falhas=1 where id=$1',[v]);
    assert.equal(registro(await mes('2026-12'),ana).semanas[0].segundos,null);
    await q('update jornada.vinculo set falhas=0 where id=$1',[v]);
    await q('update jornada.preferencia set trabalho=null where membro=$1',[ana]);
    assert.equal(registro(await mes('2026-12'),ana).semanas[0].empresa,null);
    console.log('Resumo do mês OK. Permissões, zeros, dois lares, recortes, expiração, revogação e virada de mês.');
    for(const testar of [() => mes('2026-12',ana,{perfil:kid}), () => mes('2026-12',fora,{lar}),
      () => mes('2026-12',ana,{sessao:id()}), () => mes('2027-01'), () => mes('2026-08')]){
      await db.exec('savepoint acesso');
      await assert.rejects(testar);
      await db.exec('rollback to acesso');
    }
  } finally { await db.exec('rollback'); }
};
