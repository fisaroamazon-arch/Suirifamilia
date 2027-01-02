# Suíri Organizador Pessoal no Android

Esta etapa parte da versão 1.0.31. O identificador do pacote e os números da versão continuam iguais aos da base. O site publicado tem um ciclo de entrega independente.

## Como encontrar as mudanças

- **Navegação**. A barra inferior usa os destinos liberados pelo aplicativo. Ela reaproveita os símbolos de Perfil, Missões, Mercado, Painel, Finanças, Agenda e Configurações. A seção continua usando a função oficial de navegação para manter o histórico. Sem suporte ao canal AndroidX, a barra da página permanece disponível.
- **Meu Dia → Rotina rápida**. As seções Missões, Mercado e Agenda mostram os registros autorizados e pedem confirmação antes de agir. No Mercado, colocar um produto no carrinho e retirá-lo seguem o mesmo fluxo de edição e sincronização da lista completa. A Agenda considera o dia local. A rotina rápida limita a exibição a 120 registros e informa quando há mais.
- **Suíri IA → Modelos, voz e preferências → Diagnóstico do aparelho**. O diagnóstico usa o catálogo que acompanha a distribuição, a arquitetura do processo, a RAM utilizável, a RAM livre, o espaço e as condições atuais de energia e temperatura. Sem catálogo ou motor verificável, a avaliação fica indisponível. A avaliação não baixa modelos. O botão de atualizar mede novamente.
- **Bloqueio e reconexão**. A autenticação continua sob responsabilidade do Android. A tela de reconexão permite tentar novamente a mesma página do Suíri.

## Responsabilidades

| Componente | Responsabilidade |
| --- | --- |
| MainActivity e PersonalApp | Hospedar uma WebView por Activity, as telas Compose, o teclado, a navegação e o desbloqueio |
| NativePanels e ShellState | Manter o estado em memória, validar as mensagens e invalidar solicitações antigas |
| rotina-nativa.js | Revalidar perfil, família, permissão e dia, carregar os itens, conferir a ação e chamar os serviços existentes |
| DeviceAdvisor e ModelRouter | Apresentar os limites do catálogo e separar a sugestão de modelo da execução pelo LocalEngine |

A chave interna da conta permanece na página. A barra recebe um identificador aleatório temporário, os destinos e o tema. Cada solicitação da rotina usa um número distinto. A saída da tela, o bloqueio e as mudanças de sessão invalidam as respostas anteriores. Em caso de tempo esgotado, atualize a lista antes de repetir uma ação. Uma escrita já recebida pelo servidor pode ter sido concluída.

Os módulos completos de cadastro, finanças, agenda, espaços pessoais, jogos e conversa continuam no conteúdo web. O modelo não recebe as mensagens de navegação. O código C++ continua responsável pela inferência. As verificações do aplicativo dependem também das políticas de acesso no servidor.

## Verificação sem gerar instaladores

Na raiz do repositório, use Node 24, JDK 21, Gradle 8.13 e a plataforma Android 36.

```sh
npm ci
npm test
node tests/assistente-31.cjs --dom
gradle -p android --no-daemon :app:testDebugUnitTest :app:compileReleaseKotlin :app:lintDebug
```

Os testes Compose e de ciclo de vida usam Robolectric. O teste JNI depende dos dois caminhos locais SUIRI_SMOKE_LIB e SUIRI_SMOKE_MODEL. Sem ambos, esse teste é ignorado. O teste JNI confere a comunicação e registra as respostas. A qualidade das respostas deve ser avaliada separadamente.

## Antes de liberar uma versão de teste

1. Verificar em Android físico a abertura com e sem rede, o login Google, o bloqueio biométrico, a volta ao aplicativo e a rotação.
2. Conferir os sete destinos com os três temas, modo escuro, teclado aberto, texto ampliado e TalkBack. Testar o retorno dos jogos à tela anterior.
3. Alternar entre adulto e Kids, trocar de família e revogar acesso durante a leitura. Conferir que a tela anterior desaparece e nenhuma ação pendente é repetida.
4. Testar uma compra fictícia com duas pessoas, alteração concorrente e fila offline. Confirmar o resultado no formulário completo antes e depois da sincronização.
5. Medir tempo de abertura, memória, bateria e tamanho do pacote com e sem modelos. Validar o diagnóstico em ARM64 e em aparelho sem suporte ao motor.

## Próximas migrações sugeridas

Priorizar o formulário de Mercado, com um único contrato para revisão, centavos e quantidades fracionadas. Depois, migrar o painel Meu Dia e a conversa da IA. Avaliar Room para uma fila local segregada por conta e WorkManager para retomadas autorizadas. Migrar os pendentes do armazenamento atual com verificação de duplicidade antes de retirar a fila antiga.
