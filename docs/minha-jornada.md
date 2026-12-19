# Jornada e histórico familiar

A integração usa o projeto Família `apbqjbrqwulgohcjkxae`. A revisão de referência do Suíri Empresa é `b31d6d97678a30e46e095d5a8f5abd7267efeae0`. O aplicativo não hospeda nem intermedeia a página de login profissional. A autorização usa a página oficial [Vincular Família](https://fisaroamazon-arch.github.io/Suiri-empresa/vincular-familia.html). O Família confirma o vínculo consultando o servidor quando a pessoa fecha a aba e volta.

## Minhas semanas

Em **Visão geral** e **Profissional**, o painel abre na semana de calendário atual (segunda a domingo, até hoje). Use as setas para semanas anteriores, **Mês** para meses de calendário ou **Outro período** para intervalos personalizados. O gráfico conta conclusões detalhadas por dia/semana; as horas de ponto são exibidas separadas do tempo em missões. O histórico inteiro fica fechado por padrão, agrupado por dia e pesquisável. As estatísticas avançadas e o XP acumulado também ficam recolhidos.

## Resumo mensal

Em **Meu perfil → Jornada e histórico familiar → Família**, o mês atual abre com as tarefas de casa, as tarefas da empresa e o tempo trabalhado na empresa. O botão **Semana** apresenta os totais da semana de calendário, consultando as duas partes quando cruza meses, sem estimar ou duplicar dados. A lista ordena as pessoas pela soma das tarefas visíveis. Em caso de empate, considera as horas trabalhadas e depois o nome. Toque em alguém para abrir as semanas, de segunda a domingo, limitadas aos dias do mês e aos 90 dias de histórico. As datas seguem o horário de São Paulo.

Em **Configurações → Vincular Suíri Empresa**, autorize a categoria Contribuições no perfil profissional. Em **O que compartilhar**, cada pessoa escolhe o que os demais podem ver. O zero indica uma contagem disponível. O traço indica um dado privado ou indisponível. O resumo coletivo usa somente totais, sem salários, horários de ponto ou nomes de tarefas. As tarefas pessoais ficam em **Minhas tarefas em casa**.

A função do Empresa envia os totais de cada parte da semana em `por_mes` quando a semana atravessa dois meses. O Família valida as somas. Uma semana antiga sem divisão aguarda a sincronização para entrar no mês correto. As migrações de 18/12/2026 são `contribuicoes_por_mes` no Empresa e `resumo_familiar_mensal` no Família. A função `minha-jornada` aceita os dois formatos.

## Operação

1. As migrações de 13/12/2026 identificadas por `192214`, `192257` e `194312` já constam no histórico do projeto. Ao preparar outro ambiente, crie as tabelas do Família e confira os pré-requisitos de Auth, Vault, pgcrypto, pg_net e pg_cron. Adapte os endereços e as verificações do projeto no ambiente isolado antes de qualquer chamada externa.
2. A função pública `suiri-empresa` aceita apenas a conferência de pedido. A função `minha-jornada` autentica a conta em Auth e verifica a sessão no banco. A rotina tem assinatura efêmera própria. As duas não dependem da validação de JWT legado do gateway. Nunca habilite leitura direta do esquema jornada.
3. Para rotacionar o JWT público anon legado do Empresa, use o Vault do Família, entrada `jornada_anon_empresa`. Não coloque o valor no SQL versionado, em variáveis do aplicativo, em comandos de diagnóstico nem em capturas de tela. Preserve as chaves de cifragem de vínculos existentes.
4. O agendador `suiri-jornada-v1` verifica a fila a cada minuto. Uma conexão ativa volta à fila em cerca de 15 minutos. A entrega de avisos Android depende da internet, da permissão de notificações e do agendamento do sistema. Revogar offline suspende o acesso local e marca a solicitação no aparelho. O servidor deixa de importar ao receber a revogação.
5. Para conferir a saúde do serviço, consulte somente contagens de pendências, o estado da última execução e o horário da última sincronização. Em erro, cartões coletivos deixam de mostrar o trabalho até nova confirmação. Não copie corpos de requisições para logs.

## Validação

- Execute `npm ci` com Node 24 e depois `npm test`. O teste `tests/jornada-db.cjs` aplica SQL em PostgreSQL local com usuários fictícios. A autenticação, o Vault, a rede e os retratos enviados pelo outro servidor são simulados.
- Para exercitar o desbloqueio sem conectar as contas, a variável opcional `SUIRI_PORTAL_TESTE` deve apontar para uma cópia local da raiz da revisão indicada. O teste lê o HTML, a configuração e os três scripts do portal para conferir o pedido e o desafio. Não inclua a cópia no repositório.
- Com o Chromium instalado, execute `CHROME_BIN=/caminho/do/chromium npm run test:jornada-mobile`. As páginas locais usam perfis fictícios e respostas interceptadas. O teste avalia contraste, árvore de acessibilidade, busca, largura a partir de 320 pixels, texto a 150%, privacidade e revogação offline.
- Para concluir a validação real, confirme que a página oficial e seus scripts são os da revisão esperada. A função verifica os arquivos no servidor antes de criar o pedido e mantém o acesso indisponível se houver divergência. Se o portal mudar, revise o contrato antes de atualizar os resumos SHA-256.
- Em um aparelho de teste, confira TalkBack, retorno da aba do sistema, perda de rede, rotação, troca de perfil, poupança de bateria, horário de silêncio e retirada de avisos. Faça a primeira autorização em contas adultas de teste. Confira que um segundo morador só consegue ver os totais selecionados.
- O APK 1.0.12 inclui o resumo semanal no topo da janela. A compilação em `codex/semanas-android-1-0-12` verifica o certificado oficial. Antes de atualizar `downloads/android.json`, confira se o link do lançamento entrega o APK assinado e se o SHA-256 coincide.
