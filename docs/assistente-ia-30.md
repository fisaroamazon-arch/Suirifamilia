# Suíri Família 1.0.30 — piloto parcial, não destinado à publicação
Base: codex/espacos-29. Implementado: assistente de regras, consultas autenticadas limitadas a registros próprios (agenda, missões, finanças) e lista compartilhada do mercado, rascunhos de formulários sem gravação automática, telemetria de bateria/memória/temperatura Android, catálogo dos quatro modelos, exemplos de Vision, atalho ao leitor de cupom que já existe. Não há LLM, downloads, OCR Vision ou geração local nesta revisão. Sem alterações de banco, políticas ou servidor. Não apresentar os modelos como instalados. A AAB, se compilada, é para validar a integração parcial em faixa interna; não deve ser submetida à produção como versão com Liquid AI.
## Próxima etapa bloqueante
Integrar llama.cpp (revisão fixa, NDK, JNI, cancelamento, limite de contexto e tokens, uma instância), licenças e pesos oficiais checksumados; validar Play AI Delivery beta, Essencial fast-follow, Plus/Avançado/Vision sob demanda. Validar download, verificação, troca após autoteste, remoção, retomada, Wi-Fi e armazenamento. Essencial como reserva econômica; Vision complemento, não perfil conversacional. Pausar no calor severo/memória crítica/bateria crítica, Essencial em economia de energia ou bateria baixa, histerese 20/25%. Validar OCR convencional/decodificação de códigos antes da Vision; confirmação obrigatória dos valores.
## Fontes oficiais
https://docs.liquid.ai/deployment/on-device/llama-cpp
https://developer.android.com/google/play/on-device-ai
https://www.liquid.ai/lfm-license
## Teste físico ainda não executado
Poco F7, aparelho 4 GB, aparelho 6 GB, modo sem conexão, troca de membros, bateria, fonte externa, perfil Kids, isolamento de dados, erros de rede, precisão em pt-BR. Não usar conta real para testar primeiro.
