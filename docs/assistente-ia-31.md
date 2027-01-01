# Suíri Organizador Pessoal 1.0.31

Versão para teste interno. Base 1.0.30, com a interface pessoal da 1.0.29 e motor Android adaptado do Empresa 4.4.60. A distribuição pela loja e a publicação do site são independentes.

## Como experimentar

Abra Meu Dia → Assistente Suíri com o perfil adulto da própria conta. As consultas e os cartões estão disponíveis sem baixar modelos. Para consultar ou confirmar dados do Supabase é necessário estar conectado. O piloto não enfileira gravações offline.

1. Digite “Paguei 42,90 no mercado, coloca dois leites na lista de casa e amanhã às três da tarde tenho dentista”. Revise três cartões, desmarque um e confirme somente os demais. O mercado é compartilhado. Agenda, finanças e missões são pessoais por padrão. Recados e missões para Kids começam desmarcados.
2. Experimente “quanto gastei no mercado ontem?”, “e hoje?”, “simule 2.300 em 10 vezes” e “meus cofres”. Compare com o extrato. A simulação considera a primeira parcela hoje, sem juros, e contas pessoais cadastradas até o horizonte exibido. Não realiza pagamentos.
3. Teste “me atrasei 40 minutos”, “fechar o dia”, “minhas notas”, “minha jornada”, “rodízio” e “rotina Kids”. A conclusão usa a operação usual da missão. Reagendar abre o editor. O rodízio usa nomes e disponibilidade informados pelo adulto. O resumo da jornada usa os totais disponíveis para o próprio usuário.
4. Experimente “compare 500g por 12 e 800g por 18”, “o que devo repor?” e “cardápio”. Reposição estima intervalos pelos registros finalizados, sem medir estoque físico.
5. No Android, abra Modelos, voz e preferências. Confira memória livre e espaço. Escolha um modelo compatível. O Essencial pode ser solicitado à Play. O download direto consulta o Hugging Face e verifica os arquivos pelo catálogo do pacote. Uma interrupção requer reiniciar o arquivo. A solicitação da Play pode continuar fora da tela.
6. Use Falar, confira a transcrição, toque em Organizar e escolha Ouvir resposta se quiser. Voz local depende do reconhecimento no aparelho e de voz pt-BR instalada. A opção online só vale na sessão atual e o serviço de voz pode transmitir áudio.
7. Em Foto, abra câmera ou galeria. Use Ler texto local ou Vision. Confira a imagem, corrija o texto e escolha Revisar despesa, Revisar aviso ou Conferir lista. Teste também o compartilhamento Android de texto e imagem. Não há leitura permanente de mensagens. Gemini é uma opção separada.
8. No Avançado, experimente extrair ações de um texto, dividir um objetivo em etapas e resumir o mural. Saídas de modelos podem conter erros. Rascunhos de extração começam desmarcados. A memória de conversa é temporária. Preferências locais podem ser apagadas. Os registros íntimos continuam no espaço do titular.

## Implementação e controle

- O mecanismo de regras prioriza cálculos e datas. Modelos locais não recebem credenciais, não escolhem permissões e não escrevem SQL. Conteúdo importado requer uma ação explícita.
- O motor ARM64 usa llama.cpp b12359. O pacote Essencial é sob demanda. Avançado e Vision são opcionais. Um modelo por vez. Calor, memória e energia podem impedir a execução. O aplicativo mantém funções convencionais em outras arquiteturas. Não há implementação nativa iOS nesta versão.
- O canal de denúncia depende de supabase/IA_DENUNCIAS_31.sql. Ele recebe o motivo redigido e o identificador da conta solicitante. O formulário não envia automaticamente imagem ou conversa. Teste as permissões com node tests/ia-denuncias.cjs em banco descartável.
- Execute npm ci, npm test, node tests/assistente-30.cjs e node tests/assistente-31.cjs --dom. O workflow play-aab.yml compila o código nativo e confere assinatura e conteúdo do pacote. Não distribua o AAB de uma compilação intermediária.
- Na bateria inicial de quatro verificações em Linux, o Essencial passou em duas por correspondência simples. O motor não deve definir valores, saldos ou datas de registros. A checagem de texto sintético não mede OCR em fotos nem qualidade da voz.

## Verificação física pendente

Em contas de teste, validar Poco F7 e aparelhos de 4 e 6 GB. Conferir entrega pela Play, espaço, cancelamento, 20 consultas seguidas, tempo de resposta, bateria, temperatura, queda de rede, retorno após bloquear o celular e troca de perfil durante captura e geração. Comparar 50 cupons com o original e 120 falas reais. Conferir dados sensíveis, moderação, exclusão de conta, declarações da loja e licenças antes de ampliar o teste. Não registrar fotos ou conversas nos relatórios de desempenho.
