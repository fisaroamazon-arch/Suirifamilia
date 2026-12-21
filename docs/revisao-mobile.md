# Suíri Família · revisão do site e do Android

O Início dá prioridade ao que acontece hoje. A cena animada continua como identidade do Suíri. O painel mostra a data e o andamento das missões quando há tarefas. A agenda abre no dia atual, o mural abre na seção original e o registro de valor usa o formulário existente. Os itens fixados aparecem no Início conforme as permissões do perfil.

Família reúne o resumo e a gestão do lar. Preferências individuais e permissões de notificações ficam no Perfil. Nos espaços pessoais, os atalhos expandem a seção de destino. Saúde, jornada, bem-estar e entretenimento podem ser consultados separadamente. Os jogos ficam fora desta revisão.

O resumo da Jornada usa os mesmos componentes nas duas versões. O Android mantém os recursos locais, o tratamento do botão Voltar e a sincronização de dados. A verificação de paridade compara arquivos e referências. Cada versão mantém seu processo de publicação.

## Como validar

Com Node e Chromium instalados, execute em cada versão

- `node tests/static.cjs`
- `node tests/medicamentos.cjs`
- `node tests/temas.cjs`
- `CHROME_BIN=/caminho/do/chromium node tests/ux-mobile.cjs`
- `CHROME_BIN=/caminho/do/chromium node tests/jornada-mobile.cjs`
- `node tests/paridade-interface.cjs ../outra-versao` com o caminho para a outra cópia
- `node tests/dados-locais.cjs` somente no Android

A simulação usa dados fictícios. Antes de distribuir o APK, conferir no celular o botão Voltar com janelas abertas, o teclado em formulários, a troca de perfil e a retomada após ficar sem conexão.

## Referências de design

- [Hoje no Todoist](https://www.todoist.com/help/todoist/get-started/plan-your-day-with-the-today-view-UVUXaiSs)
- [Planejamento diário no Microsoft To Do](https://support.microsoft.com/pt-br/todo/plan-and-connect-with-microsoft-to-do)
- [Preferência por movimento reduzido no W3C](https://www.w3.org/WAI/WCAG22/Techniques/css/C39)
