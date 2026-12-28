# Medicamentos e tratamentos — implantação e verificação

## Escopo
- Cadastro de tratamentos contínuos ou temporários, inclusive anticoncepcionais, sem imagens ou receitas anexadas.
- Agenda calculada a partir da prescrição registrada: horários fixos, intervalo de horas, de dias, semanal, mensal, ciclos de uso/pausa e registro avulso. A previsão não é instrução para tomar doses atrasadas.
- Home com atalho apenas quando houver tratamento ativo. Espaço Pessoal e Espaço Feminino/Masculino com acesso permanente; controle de anticoncepcional por agenda prescrita, não por inferência de fases menstruais.
- Doses pendentes mostram duas ações diretas na agenda: “Tomei” e “Não tomei”. Não existe uma terceira ação para deixar pendente, pois a ausência de confirmação já é o estado padrão. O toque registra a hora atual; correções ficam disponíveis pelo próprio histórico. Diário, estoque estimado a partir das unidades de cada dose ingerida, renovação da receita e exportação de PDF.
- Agenda familiar: horários privados aparecem somente ao titular. Compartilhamento voluntário concede a adultos do lar apenas horários e título genérico (nome do remédio opcional), sem estado da ingestão, dosagem, observações ou diagnóstico.
- O botão Lembrar envia aviso neutro ao espaço pessoal do titular, com limite por remetente/tratamento. Não autoriza que familiares registrem doses. O aviso de familiar aparece na sincronização seguinte; não é push remoto.
- Banco com tabelas separadas e RLS, restrição aos adultos, compartilhamento revogado ao mudar de lar, exclusão em cascata junto ao membro. Sem uso de XP, missões, mural ou agenda financeira.

## Operação offline e notificações
- O navegador mantém uma cópia local por conta autenticada, sem compartilhamento automático; será eliminada ao sair. A cópia usa armazenamento local do navegador (não oferece criptografia independente em repouso). Não é recomendável deixar sessões abertas em dispositivos compartilhados.
- Alterações são sincronizadas em ordem, com ID idempotente; edições concorrentes não sobrescrevem uma versão mais recente. Em conflito, a fila local é mantida para revisão, sem confirmação falsa.
- O Android solicita permissões de notificação e, facultativamente, alarmes exatos. Sem elas, não há garantia de pontualidade. Agenda local neutra para até 90 dias/4.000 horários, renovada ao abrir e sincronizar o app; sistema mantém os próximos alarmes ativos e repõe ao disparar. O lembrete extra é cancelado quando a dose for confirmada neste aparelho. Confirmações feitas em outro aparelho dependem de sincronização.
- Alarmes não revelam nome de remédio, dosagem, perfil ou sintoma. Reinício do aparelho restaura horários ainda futuros; forçar parada, permissões revogadas, economia de bateria e dispositivo desligado podem impedir ou atrasar alarmes.
- Não há implementação nativa iOS neste repositório. No navegador, somente a agenda e registros funcionam; precisa app Android novo para alarmes com a tela fechada.
- O estoque é uma estimativa. Ao informar o estoque físico, o sistema passa a descontar somente as unidades de doses marcadas como ingeridas após o horário desse ajuste, considerando a quantidade configurada para a revisão vigente em cada dose. “Não tomei” e pendências não reduzem o estoque. Ajustar o estoque para o valor físico atual reinicia a base de cálculo. O total é limitado a zero e não representa orientação de dose. O calendário mensal pula meses que não contêm o dia escolhido. O fuso fica associado à agenda registrada; alterações de fuso devem ser conferidas pelo titular.

## Publicação
1. Revisar migração `supabase/migrations/*_medicamentos_tratamentos.sql` em projeto de teste; executar testes e verificar advisors.
2. Aplicar migração ao projeto Família (não Empresa) somente após revisão; verificar políticas, funções e permissões. Não reutilizar tabelas financeiras.
3. Publicar frontend e testar login, perfis e fluxo real em dois adultos do mesmo lar e um de outro lar.
4. Atualizar `versionCode/versionName` do manifesto para a próxima versão disponível; gerar APK no workflow oficial com a chave de assinatura cadastrada. Não substituir APK publicado sem verificar o certificado e hash. Atualizar `downloads/android.json` de forma compatível.
5. Validar Android real: instalar por cima da versão atual, autorizar notificações/alarmes, cadastrar agenda fictícia, fechar app, aguardar aviso, registrar dose, confirmar que a repetição foi cancelada, repetir sem internet e após reinício. Testar saída/troca de perfil, lembrete familiar e exportação PDF.
6. Confirmar que a política de privacidade descreve tratamento de dados sensíveis e o cache offline antes do lançamento público. Não usar dados de saúde nos logs técnicos ou testes.

## Testes
`node tests/medicamentos.cjs` verifica os horários, atravessamento da meia-noite, frequências, ciclos, preservação de revisões, registro direto de dose, estoque por unidades ingeridas e isolamento do perfil.
`node tests/medicamentos-db.cjs` executa a migração em PostgreSQL isolado via PGlite e verifica RLS, administração, Kids, outro lar, revogação e limites do lembrete familiar, além da exclusão em cascata.
`npm test` inclui os dois testes e as verificações antigas.
