# Revisão de uso no celular

Foram comparadas a página principal da web e a interface embarcada no Android 1.0.13. Cada uma continua com seus recursos próprios. O ambiente de teste usa perfis fictícios e bloqueia chamadas externas. Nenhum dado real é necessário.

## Problemas reproduzidos e mudanças

- A barra chamava o perfil de Início e destacava Missões ao entrar. Agora Perfil abre a área pessoal e Início reúne os atalhos do dia e as missões. Os quatro atalhos repetidos saíram do perfil. Desafixar todos identifica o que será removido.
- O sino ficava sobre o botão de troca de pessoa. Agora tem espaço próprio. As janelas abertas escondem a barra. Os menus de missão escolhem espaço acima ou abaixo do botão.
- A inicialização passava pelo carregamento do módulo e também navegava duas vezes para a seção inicial. A seleção inicial agora usa os painéis já carregados. O período financeiro é preparado antes da consulta do extrato.
- Gestos iniciados em listas horizontais e controles deixaram de trocar abas. Perfil, barra, histórico e gestos consultam a mesma lista de destinos. As permissões do banco continuam independentes.
- A Agenda cortava Novo compromisso em 320 px. A ação agora fica em linha própria. O Mercado mostrava a ação de descartar pendências mesmo quando marcada como oculta. Ações de recuperação ficam restritas ao estado correspondente.
- O retorno do Espaço Masculino passou para cima do player, como no Feminino. Ações da reflexão quebram linha em telas pequenas. Aumentaram as áreas de toque no ciclo, música, sorteio e desenho.
- O seletor de período da Jornada na web conflitou com o resumo familiar. A correção está na versão web que contém esse seletor. O Android tem uma implementação anterior de Jornada. A versão Android desta revisão trata Voltar em Medicamentos, Jornada, menus e janelas comuns antes de sair da tela.

## Verificação

Com as dependências instaladas, use CHROME_BIN apontando para Chromium e execute node tests/ux-mobile.cjs e node tests/jornada-mobile.cjs. O primeiro verifica seis abas, dois espaços pessoais, seleção de jogos e desenho em 320, 360 e 412 px, permissões, gestos e fechamento de janelas. O segundo verifica a Jornada com temas e dados simulados. A inspeção inicial de jogos e arte não cobre todas as fases. Validar em aparelho físico a tecla Voltar, o teclado virtual, rotação, alarmes e retorno de segundo plano antes de lançar um APK.

## Próximas decisões de produto

1. Oferecer em Início um resumo de hoje com doses, compromissos e tarefas pendentes. Usar os mesmos formulários existentes. Exibir apenas contagens de saúde até o titular tocar.
2. Separar em Família as tarefas comuns das opções administrativas. Priorizar mural, resumo semanal e membros. Agrupar convites e permissões em Gerenciar lar.
3. Abrir o Mercado na última lista utilizada por perfil. Mostrar pendências de sincronização e revisão dos itens antes de qualquer descarte.
4. Gerar os arquivos web e Android a partir do mesmo código de interface. Preservar o empacotamento local, a atualização diária e os recursos nativos. Comparar os fluxos nos dois destinos antes de cada lançamento.
