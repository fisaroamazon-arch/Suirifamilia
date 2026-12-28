# Revisão visual Suíri Família 7.7

## Diagnóstico da base

A inspeção das páginas Família, Feminino e Masculino encontrou várias camadas visuais adicionadas em versões diferentes, cartões principais e cartões internos com a mesma força visual, além de superfícies translúcidas e bordas sobrepostas. Isso aumenta a quantidade de contornos que competem com o conteúdo e dá peso desnecessário a telas já cheias de informações.

O app Android apresenta essas mesmas páginas dentro do WebView. Por isso, o ajuste visual compartilhado precisa carregar pelos mesmos HTML, CSS e cache que alimentam o site, sem manter uma segunda aparência separada.

## Princípios adotados

- Dar prioridade ao nome da seção, ao resumo útil e à ação principal.
- Agrupar informações relacionadas com espaço e títulos claros, usando linhas divisórias quando uma caixa completa não acrescenta contexto.
- Manter as superfícies sólidas e os temas existentes, removendo o efeito de vidro nesta camada.
- Usar bordas e sombras discretas nos cartões de primeiro nível e reduzir a decoração repetida nos cartões internos.
- Preservar movimento suave dos cartões, respeitar a preferência do sistema por movimento reduzido e não alterar jogos.
- Manter contraste, foco de teclado visível e alvos de toque confortáveis em telas pequenas.
- Usar os mesmos estilos no site, no app Android e no modo offline, com atualização do cache da PWA.

## Medicamentos e estoque

A tela diária agora expõe as decisões “Tomei” e “Não tomei” diretamente em cada horário vencido ou já registrado. O toque grava o estado sem abrir uma etapa intermediária. Uma dose futura continua identificada como programada. Não há ação separada para manter uma dose aberta, pois a falta de registro já representa esse estado.

O estoque permanece uma estimativa: cada registro mais recente por horário conta uma única vez; apenas doses ingeridas subtraem a quantidade configurada para a revisão daquela dose. Doses não tomadas e sem confirmação não subtraem unidades. Alterar o estoque físico reinicia a referência temporal. Testes cobrem a subtração e a não subtração.

## Referências

- Material Design 3, hierarquia, fluxo, espaçamento e densidade. https://m3.material.io/foundations/designing/structure e https://m3.material.io/m3/pages/grids-spacing/density
- GOV.UK Design System, layout responsivo e uso de cartões apenas quando ajudam a organizar conteúdo. https://design-system.service.gov.uk/styles/layout/ e https://design-system.service.gov.uk/components/summary-list/
- WCAG 2.2, reflow para telas estreitas e tamanho mínimo de alvos. https://www.w3.org/TR/WCAG22/
