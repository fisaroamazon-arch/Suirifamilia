# Minha Jornada e contribuições da semana

A integração usa o projeto Família `apbqjbrqwulgohcjkxae`. A revisão de referência do Suíri Empresa é `b31d6d97678a30e46e095d5a8f5abd7267efeae0`. O aplicativo não hospeda nem intermedeia a página de login profissional. A autorização usa a página oficial [Vincular Família](https://fisaroamazon-arch.github.io/Suiri-empresa/vincular-familia.html). O Família confirma o vínculo consultando o servidor quando a pessoa fecha a aba e volta.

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

## Distribuição Android

O [APK 1.0.10](https://github.com/fisaroamazon-arch/Suirifamilia/releases/download/android-v1.0.10/suiri-familia-1.0.10.apk) foi publicado com o certificado do Família. O código correspondente está na [tag android-v1.0.10](https://github.com/fisaroamazon-arch/Suirifamilia/tree/android-v1.0.10). A versão inclui os recursos da linha 1.0.9 e a interface da Jornada no próprio aplicativo.

O site e o atualizador consultam o campo `lancamento` de `downloads/android.json`. Os campos da raiz descrevem o instalador legado que permanece em `downloads`. Para as próximas versões, use a base Android da tag publicada, confira o certificado e o SHA-256 do pacote distribuído e só então atualize o canal.
