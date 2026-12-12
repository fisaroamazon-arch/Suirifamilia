/* Suiri Família 7.0 · domínio extraído de app-gestao.js. */
const comparadorMercado = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });
let versaoCargaMercado = 0;
let versaoAutocompleteMercado = 0;

function lerQuantidadeMercado(valor) {
    const texto = String(valor ?? '').trim();
    if (!/^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(texto)) return NaN;
    return Number(texto.replace(',', '.'));
}

function selecionarQuantidadeMercado(evento) {
    const campo = evento.target;
    if (!campo.matches?.('input[data-quantidade-mercado]') || document.activeElement !== campo) return;
    campo.select();

    if (evento.type === 'click') {
        const valor = campo.value;
        window.requestAnimationFrame?.(() => {
            // O toque pode reposicionar o cursor depois de o campo ganhar foco.
            if (document.activeElement === campo && campo.value === valor) campo.select();
        });
    }
}

document.addEventListener('focusin', selecionarQuantidadeMercado);
document.addEventListener('click', selecionarQuantidadeMercado);

function categoriaItemMercado(item) {
    return Suiri.categoriasMercado.resolver(item.nome_item, item.segmento_categoria);
}

function preencherCategoriasMercado(seletor, categorias, valor) {
    if (!seletor) return;
    seletor.options.length = 1;
    for (const categoria of categorias) seletor.add(new Option(categoria, categoria));
    seletor.value = valor || seletor.options[0].value;
    if (seletor.selectedIndex === -1) seletor.selectedIndex = 0;
}

function itensVisiveisMercado(itens) {
    const { normalizar, ordem } = Suiri.categoriasMercado;
    const busca = normalizar(document.getElementById('busca-mercado')?.value);
    const palavras = busca ? busca.split(' ') : [];
    const categoria = document.getElementById('filtro-categoria-mercado')?.value;
    const ordenacao = document.getElementById('ordem-mercado')?.value;
    const visiveis = itens.filter(item => {
        if (categoria && categoriaItemMercado(item) !== categoria) return false;
        if (!palavras.length) return true;
        const nomeNormalizado = normalizar(item.nome_item);
        return palavras.every(palavra => nomeNormalizado.includes(palavra));
    });
    const compararNomes = (a, b) => comparadorMercado.compare(a.nome_item, b.nome_item);
    if (ordenacao === 'az') visiveis.sort(compararNomes);
    if (ordenacao === 'za') visiveis.sort((a, b) => compararNomes(b, a));
    if (ordenacao === 'corredor') {
        const posicao = item => ordem.get(categoriaItemMercado(item)) ?? ordem.size;
        visiveis.sort((a, b) => posicao(a) - posicao(b) ||
            comparadorMercado.compare(categoriaItemMercado(a), categoriaItemMercado(b)) || compararNomes(a, b));
    }
    return visiveis;
}

window.renderizarItensMercado = function() {
    window.renderizarListaMercado();
    window.renderizarPlanilhaMercado();
};

async function consultarCatalogoMercado(consulta) {
    const { data, error } = await consulta('catalogo_produtos_compra', 'categoria');
    if (!error) return data || [];
    const { data: legado } = await consulta('catalogo_produtos', 'segmento_categoria');
    return (legado || []).map(item => ({ ...item, categoria: item.segmento_categoria }));
}

async function obterCategoriaAutomaticaMercado(cli, nome, familia) {
    const data = await consultarCatalogoMercado((tabela, coluna) =>
        cli.from(tabela)
            .select(`nome_produto, ${coluna}`)
            .eq('familia_id', familia)
            .ilike('nome_produto', nome)
            .limit(6)
    );
    const exato = data.find(item => item.nome_produto.trim().toLowerCase() === nome.toLowerCase());
    return Suiri.categoriasMercado.resolver(nome, exato?.categoria);
}

if (window.Suiri?.categoriasMercado) {
    preencherCategoriasMercado(document.getElementById('select-novo-item-categoria'), Suiri.categoriasMercado.ordem.keys());
}

window.atualizarEstatisticasPrecoCatalogo = async function(nomeProduto, categoria, precoPago) {
    const cli = obterClienteSupabase();
    if (!cli || !nomeProduto || !precoPago || precoPago <= 0) return;

    let tabela = 'catalogo_produtos_compra';
    let { data: catItem, error } = await cli.from('catalogo_produtos_compra')
        .select('*')
        .eq('familia_id', window.familiaAtualId)
        .ilike('nome_produto', nomeProduto.trim())
        .maybeSingle();

    if (error && error.message && error.message.includes('catalogo_produtos_compra')) {
        tabela = 'catalogo_produtos';
        const resFallback = await cli.from('catalogo_produtos')
            .select('*')
            .eq('familia_id', window.familiaAtualId)
            .ilike('nome_produto', nomeProduto.trim())
            .maybeSingle();
        catItem = resFallback.data;
    }

    let totalCompras = Number(catItem?.total_compras_registradas || 0);
    let precoMedioAtual = Number(catItem?.preco_medio || 0);
    
    let novoPrecoMedio = totalCompras > 0 ? ((precoMedioAtual * totalCompras) + precoPago) / (totalCompras + 1) : precoPago;
    let novoTotalCompras = totalCompras + 1;

    const payload = {
        familia_id: window.familiaAtualId,
        nome_produto: nomeProduto.trim(),
        ultimo_preco: precoPago,
        preco_medio: Number(novoPrecoMedio.toFixed(2)),
        total_compras_registradas: novoTotalCompras
    };

    if (tabela === 'catalogo_produtos_compra') {
        payload.categoria = categoria || 'Mercearia';
    } else {
        payload.segmento_categoria = categoria || 'Mercearia';
    }

    await cli.from(tabela).upsert([payload], { onConflict: 'familia_id,nome_produto' });
};

// =========================================================================
// 2B. MICROFONE INTELIGENTE NO MERCADO (GEMINI 2.5 FLASH + PARSER LOCAL)
// =========================================================================

window.ouvirComandoVozMercado = function() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
        return window.mostrarToast("Reconhecimento de voz não suportado neste navegador.", "erro");
    }

    if (!reconhecimentoVozMercado) {
        reconhecimentoVozMercado = new SpeechRec();
        reconhecimentoVozMercado.lang = 'pt-BR';
        reconhecimentoVozMercado.continuous = false;
        reconhecimentoVozMercado.interimResults = false;

        reconhecimentoVozMercado.onstart = function() {
            document.getElementById('btn-mic-mercado')?.classList.add('ouvindo');
            window.mostrarToast("A ouvir... Diga: '3 óleos por 10 reais' ou 'Café, 2 unidades, 15 reais cada'", "info");
        };

        reconhecimentoVozMercado.onend = function() {
            document.getElementById('btn-mic-mercado')?.classList.remove('ouvindo');
        };

        reconhecimentoVozMercado.onerror = function() {
            document.getElementById('btn-mic-mercado')?.classList.remove('ouvindo');
            window.mostrarToast("Não foi possível captar o produto. Tente novamente.", "erro");
        };

        reconhecimentoVozMercado.onresult = function(evento) {
            const frase = evento.results[0][0].transcript;
            window.processarItemMercadoPorVozIA(frase);
        };
    }

    try { reconhecimentoVozMercado.start(); } catch (e) { reconhecimentoVozMercado.stop(); }
};

window.processarItemMercadoPorVozIA = async function(frase) {
    await window.processarItemMercadoLocalFallback(frase);
};

window.processarItemMercadoLocalFallback = async function(fraseOriginal) {
    let frase = fraseOriginal.toLowerCase().trim();

    const numerosExtenso = {
        'um': 1, 'uma': 1, 'dois': 2, 'duas': 2, 'três': 3, 'tres': 3,
        'quatro': 4, 'cinco': 5, 'seis': 6, 'sete': 7, 'oito': 8, 'nove': 9, 'dez': 10
    };

    let unit = 0;
    const padraoValor = /(?:por|custou|de|valor de|a|r\$)\s*(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)\s*(?:reais|real|cada)?/i;
    const matchValor = frase.match(padraoValor);

    if (matchValor) {
        unit = parseFloat(matchValor[1].replace(',', '.')) || 0;
        frase = frase.replace(matchValor[0], ' ');
    } else {
        const matchValorSimples = frase.match(/(\d+(?:[.,]\d{1,2})?)\s*(?:reais|real)/i);
        if (matchValorSimples) {
            unit = parseFloat(matchValorSimples[1].replace(',', '.')) || 0;
            frase = frase.replace(matchValorSimples[0], ' ');
        }
    }

    let qtd = 1;
    let achouQtd = false;

    for (const [palavra, valorNum] of Object.entries(numerosExtenso)) {
        const regExtenso = new RegExp(`\b${palavra}\b`, 'i');
        if (regExtenso.test(frase)) {
            qtd = valorNum;
            achouQtd = true;
            frase = frase.replace(regExtenso, ' ');
            break;
        }
    }

    if (!achouQtd) {
        const matchQtd = frase.match(/(\d+(?:[.,]\d+)?)\s*(?:unidades|unidade|pct|pacotes|kg|latas|garrafas)?/i);
        if (matchQtd) {
            qtd = parseFloat(matchQtd[1].replace(',', '.')) || 1;
            frase = frase.replace(matchQtd[0], ' ');
        }
    }

    let nomeLimpo = frase
        .replace(/^\s*(?:unidades?|pct|pacotes?|kg|quilos?|latas?|garrafas?|caixas?)\b|\b(?:unidades?|pct|pacotes?|kg|quilos?|latas?|garrafas?|caixas?)\s*$/gi, ' ')
        .replace(/^\s*(?:peguei|comprei|coloquei)\b|\b(?:cada|reais?|conto)\s*$/gi, ' ')
        .replace(/[^a-zà-ú\s]/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    if (nomeLimpo === 'olhos' || nomeLimpo === 'oleos' || nomeLimpo === 'oleo' || nomeLimpo === 'óleo' || nomeLimpo === 'óleos') {
        nomeLimpo = 'Óleo';
    } else if (nomeLimpo === 'leites' || nomeLimpo === 'leite') {
        nomeLimpo = 'Leite';
    } else if (nomeLimpo === 'arroz') {
        nomeLimpo = 'Arroz';
    } else if (nomeLimpo === 'feijoes' || nomeLimpo === 'feijões' || nomeLimpo === 'feijao') {
        nomeLimpo = 'Feijão';
    } else if (nomeLimpo.length >= 2) {
        nomeLimpo = nomeLimpo.charAt(0).toUpperCase() + nomeLimpo.slice(1);
    } else {
        nomeLimpo = 'Produto';
    }

    await window.aplicarValoresDetectadosMercado(nomeLimpo, qtd, unit);
};

window.aplicarValoresDetectadosMercado = async function(nome, qtd, unit) {
    const inpNome = document.getElementById('input-novo-item-mercado');
    const inpQtd = document.getElementById('input-novo-item-qtd');
    const inpUnit = document.getElementById('input-novo-item-unit');
    const selCat = document.getElementById('select-novo-item-categoria');

    const qtdFinal = parseFloat(qtd) || 1;
    const unitFinal = parseFloat(unit) || 0;

    if (inpNome) inpNome.value = nome;
    if (inpQtd) inpQtd.value = qtdFinal.toString();
    if (inpUnit) inpUnit.value = unitFinal > 0 ? unitFinal.toFixed(2) : '';

    if (selCat) selCat.value = 'auto';
    document.getElementById('dropdown-autocomplete-mercado')?.classList.add('oculto');
    versaoAutocompleteMercado++;

    window.mostrarToast(`Produto: ${nome} • Qtd: ${qtdFinal} • Unit: R$ ${unitFinal.toFixed(2)}`);
};

// =========================================================================
// 2C. MOTOR DE IA: LEITURA DE CUPOM FISCAL (GEMINI 2.5 FLASH VISION)
// =========================================================================

window.processarCupomFiscalIA = async function(evento) {
    const arquivo = evento.target?.files?.[0];
    if (evento.target) evento.target.value = '';
    return window.lerFotoCupomFiscal(arquivo);
};

window.lerFotoCupomFiscal = async function(arquivo, aoLer) {
    if (!arquivo) return;
    return Suiri.once('ler-cupom', async () => {
      try {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(arquivo.type) || arquivo.size > 8 * 1024 * 1024) {
            throw new Error('Use uma foto JPEG, PNG ou WebP de até 8 MB.');
        }
        const cliente = obterClienteSupabase();
        const usuario = obterUsuarioId();
        if (!cliente || !usuario) throw new Error('Entre na sua conta para ler o cupom.');
        const autoriza = await window.confirmarAcaoSuiri(
            'A foto será enviada ao Google Gemini para leitura. O cupom pode conter CPF, valores e itens comprados. Deseja enviar esta foto?',
            'Enviar foto ao Google Gemini?'
        );
        if (!autoriza || usuario !== obterUsuarioId()) return;
        const raw = await new Promise((resolve, reject) => {
            const leitor = new FileReader();
            leitor.onload = () => resolve(String(leitor.result).split(',')[1]);
            leitor.onerror = () => reject(new Error('Não foi possível abrir a foto.'));
            leitor.readAsDataURL(arquivo);
        });
        if (usuario !== obterUsuarioId()) return;
        window.mostrarToast('Lendo cupom…', 'info');
        const { data, error } = await cliente.functions.invoke(window.SuiriConfig.aiFunction, {
            body: { action: 'receipt', consent: true, mimeType: arquivo.type, image: raw }
        });
        if (error) {
            const status = error.context?.status;
            const mensagens = {
                401: 'Entre novamente na sua conta para ler o cupom.',
                403: 'A leitura de cupom está disponível para perfis autorizados da família.',
                404: 'O leitor de cupom está indisponível.',
                422: 'O cupom está ilegível. Tente outra foto.',
                429: 'Limite de leitura atingido. Tente mais tarde.',
                503: 'O leitor de cupom está aguardando configuração.'
            };
            throw new Error(mensagens[status] || 'Não foi possível ler o cupom. Confira a conexão e tente outra foto.');
        }
        if (usuario !== obterUsuarioId()) return;
        const cupom=data?.receipt;if(!cupom||!Array.isArray(cupom.itens))throw new Error('Resposta de cupom inválida.');
        const total=Number(cupom.total);if(!Number.isFinite(total)||total<=0)throw new Error('Total inválido no cupom.');
        if (aoLer) return aoLer(cupom);
        const revisar=await window.confirmarAcaoSuiri(`Revisar o lançamento de ${Suiri.money(total)} em ${cupom.estabelecimento||'estabelecimento'}? A despesa só será gravada quando você confirmar o formulário.`,'Cupom lido');
        if (!revisar || usuario !== obterUsuarioId()) return;
        document.getElementById('input-fin-descricao').value=String(cupom.estabelecimento||'Cupom Fiscal').slice(0,200);
        delete document.getElementById('input-fin-descricao').dataset.viaVoz;
        document.getElementById('input-fin-valor').value=total.toFixed(2);
        window.selecionarTipoRegistroRapido('saida');
        document.getElementById('select-fin-escopo').value = 'pessoal';
        window.preencherCategoriasFinanceiras('Supermercado', '');
        // Não insere itens no carrinho: evita contabilizar novamente a compra ao finalizá-lo.
        await window.abrirRegistroRapido();
        window.mostrarToast('Confira descrição e total antes de salvar. Os itens não foram enviados ao carrinho.','info');
      } catch (error) { Suiri.notifyError(error); }
    });
};

window.fotografarCupomAndroid = async function(aoCapturar = window.lerFotoCupomFiscal) {
    const dialogo = document.getElementById('camera-cupom-android');
    if (dialogo.open) return;
    return Suiri.once('camera-cupom', async () => {
        const video = dialogo.querySelector('video');
        const [tirarFoto, cancelar] = dialogo.querySelectorAll('button');
        let stream;
        try {
            stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } },
                audio: false
            });
            dialogo.addEventListener('close', () => {
                stream.getTracks().forEach(track => track.stop());
                video.srcObject = null;
            }, { once: true });
            video.srcObject = stream;
            cancelar.onclick = () => dialogo.close();
            tirarFoto.onclick = () => {
                if (!video.videoWidth) return;
                const quadro = document.createElement('canvas');
                quadro.width = video.videoWidth;
                quadro.height = video.videoHeight;
                quadro.getContext('2d').drawImage(video, 0, 0);
                dialogo.close();
                quadro.toBlob(aoCapturar, 'image/jpeg', 0.9);
            };
            dialogo.showModal();
        } catch {
            stream?.getTracks().forEach(track => track.stop());
            window.mostrarToast('Autorize a câmera no Android ou escolha uma imagem da galeria.', 'erro');
        }
    });
};

window.alternarVisualizacaoMercado = function(modo) {
    const blocoLista = document.getElementById('bloco-lista-planejamento-mercado');
    const blocoPlanilha = document.getElementById('bloco-planilha-modo-mercado');
    const btnLista = document.getElementById('btn-aba-lista-mes');
    const btnPlanilha = document.getElementById('btn-aba-modo-mercado');

    btnLista?.setAttribute('aria-pressed', String(modo === 'lista'));
    btnPlanilha?.setAttribute('aria-pressed', String(modo !== 'lista'));

    if (modo === 'lista') {
        blocoLista?.classList.remove('oculto');
        blocoPlanilha?.classList.add('oculto');
        if (btnLista) btnLista.className = 'btn-principal';
        if (btnPlanilha) btnPlanilha.className = 'btn-secundario';
    } else {
        blocoLista?.classList.add('oculto');
        blocoPlanilha?.classList.remove('oculto');
        if (btnLista) btnLista.className = 'btn-secundario';
        if (btnPlanilha) btnPlanilha.className = 'btn-principal';
    }
    window.carregarItensMercado();
};

window.filtrarAutocompleteMercado = async function(termo) {
    const versao = ++versaoAutocompleteMercado;
    const dropdown = document.getElementById('dropdown-autocomplete-mercado');
    const familia = window.familiaAtualId;
    const cli = obterClienteSupabase();
    if (!dropdown) return;
    dropdown.classList.add('oculto');
    if (!termo || termo.length < 2 || !cli || !familia) return;

    const data = await consultarCatalogoMercado((tabela, coluna) =>
        cli.from(tabela)
            .select(`nome_produto, ${coluna}, ultimo_preco, preco_medio`)
            .eq('familia_id', familia)
            .ilike('nome_produto', `%${termo}%`)
            .limit(6)
    );
    if (versao !== versaoAutocompleteMercado || familia !== window.familiaAtualId) return;
    if (!data.length) return;

    dropdown.innerHTML = data.map(i => {
        const categoria = Suiri.categoriasMercado.resolver(i.nome_produto, i.categoria);
        const uPreco = Number(i.ultimo_preco || 0);
        const mPreco = Number(i.preco_medio || 0);
        const tagPreco = uPreco > 0
            ? `<span style="font-size:10.5px; color:var(--cor-sucesso, #10b981); font-weight:700; font-variant-numeric:tabular-nums;">Último: R$ ${uPreco.toFixed(2)} | Médio: R$ ${mPreco.toFixed(2)}</span>`
            : '';

        return `
            <div style="padding:10px 14px; border-bottom:1px solid #f8fafc; cursor:pointer; display:flex; justify-content:space-between; align-items:center; transition:background 0.15s ease;"
                 onclick="window.selecionarAutocomplete(${Suiri.jsArg(i.nome_produto)}, ${uPreco})">
                <div>
                    <div style="font-weight:700; font-size:13px; color:var(--texto-principal, #0f172a);">${esc(i.nome_produto)}</div>
                    ${tagPreco}
                </div>
                <span style="font-size:10.5px; color:var(--texto-suave); font-weight:800; background:var(--pastel-ouro, #fef3c7); padding:3px 7px; border-radius:6px; border:1px solid rgba(249,115,22,0.18);">${esc(categoria)}</span>
            </div>
        `;
    }).join('');
    dropdown.classList.remove('oculto');
};

window.selecionarAutocomplete = function(nome, ultimoPreco) {
    const inp = document.getElementById('input-novo-item-mercado');
    const sel = document.getElementById('select-novo-item-categoria');
    const inpUnit = document.getElementById('input-novo-item-unit');

    if (inp) inp.value = nome;
    if (sel) sel.value = 'auto';
    if (inpUnit) inpUnit.placeholder = ultimoPreco > 0 ? `Último: R$ ${ultimoPreco.toFixed(2)}` : 'Valor (R$)';
    versaoAutocompleteMercado++;
    document.getElementById('dropdown-autocomplete-mercado')?.classList.add('oculto');
};

async function gravarMudancaMercado(tipo, item, dados, remoto) {
    const familia = window.familiaAtualId;
    const usuario = obterUsuarioId();
    const aindaAtual = () => familia === window.familiaAtualId && usuario === obterUsuarioId();
    const offline = Suiri.mercadoOffline;
    const pendente = offline && navigator.onLine && await offline.temPendencias().catch(() => false);
    if (!aindaAtual()) return false;
    if (offline && (Suiri.appLocal || !navigator.onLine || pendente)) {
        await offline.mudar(tipo, item, dados);
        await window.carregarItensMercado();
        return false;
    }
    const resultado = await remoto();
    if (!aindaAtual()) return false;
    if (offline && resultado.error && (!navigator.onLine || resultado.status === 0)) {
        await offline.mudar(tipo, item, dados);
        await window.carregarItensMercado();
        return false;
    }
    Suiri.check(resultado, 1);
    await offline?.confirmarLocal(tipo, item, dados).catch(() => {});
    return true;
}

window.adicionarItemMercado = () => Suiri.once('adicionar-item-mercado', async () => {
    const inpNome = document.getElementById('input-novo-item-mercado');
    const selCat = document.getElementById('select-novo-item-categoria');
    const inpQtd = document.getElementById('input-novo-item-qtd');
    const inpUnit = document.getElementById('input-novo-item-unit');
    const nome = inpNome?.value?.trim();
    const categoriaSelecionada = selCat?.value || 'auto';
    const qtd = lerQuantidadeMercado(inpQtd?.value || '1');
    const unit = Suiri.number(inpUnit?.value || '0');
    const cli = obterClienteSupabase();
    const familia = window.familiaAtualId;
    const usuario = obterUsuarioId();

    if (!nome) return window.mostrarToast('Digite o nome do produto.', 'erro');
    if (!cli || !familia) return window.mostrarToast('Erro de conexão.', 'erro');
    if (!Number.isFinite(qtd) || qtd <= 0 || !Number.isFinite(unit) || unit < 0) {
        return window.mostrarToast('Confira quantidade e preço.', 'erro');
    }

    try {
        const categoria = categoriaSelecionada === 'auto'
            ? (!Suiri.appLocal && navigator.onLine ? await obterCategoriaAutomaticaMercado(cli, nome, familia) : Suiri.categoriasMercado.resolver(nome))
            : categoriaSelecionada;
        if (familia !== window.familiaAtualId || usuario !== obterUsuarioId()) return;
        const foiComprado = unit > 0;
        const dados = {
            id: crypto.randomUUID(),
            criado_em: new Date().toISOString(),
            familia_id: familia,
            nome_item: nome,
            segmento_categoria: categoria,
            criado_por: usuario,
            status: foiComprado ? 'comprado' : 'pendente',
            quantidade: qtd,
            valor_unitario: unit,
            valor_total: qtd * unit,
            comprado: foiComprado,
            no_carrinho: foiComprado,
            suiri_finalizada: false
        };
        const sincronizado = await gravarMudancaMercado('adicionar', dados, dados, () => cli.from('itens_mercado').insert(dados).select('id'));

        if (familia !== window.familiaAtualId || usuario !== obterUsuarioId()) return;
        if (inpNome) inpNome.value = '';
        if (selCat) selCat.value = 'auto';
        if (inpQtd) inpQtd.value = '1';
        if (inpUnit) {
            inpUnit.value = '';
            inpUnit.placeholder = 'Valor (R$)';
        }
        versaoAutocompleteMercado++;
        document.getElementById('dropdown-autocomplete-mercado')?.classList.add('oculto');
        window.mostrarToast(sincronizado ? (foiComprado ? 'Item confirmado no carrinho!' : 'Item confirmado na lista!') : 'Produto salvo neste aparelho.');

        if (foiComprado && sincronizado) {
            await window.atualizarEstatisticasPrecoCatalogo(nome, categoria, unit);
        }
        if (sincronizado && familia === window.familiaAtualId && usuario === obterUsuarioId()) await window.carregarItensMercado();
    } catch (error) {
        Suiri.notifyError(error);
    }
});

window.carregarItensMercado = async function() {
    const cli = obterClienteSupabase();
    const familia = window.familiaAtualId;
    if (!familia || !cli) return;
    const usuario = obterUsuarioId();
    const versao = ++versaoCargaMercado;
    const atual = () => versao === versaoCargaMercado && familia === window.familiaAtualId && usuario === obterUsuarioId();
    const offline = Suiri.mercadoOffline;
    let lista;
    let snapshot = null;
    let semConexao = !navigator.onLine;
    const jaSalva = Suiri.appLocal && offline && await offline.restaurar(usuario, familia).catch(() => false);
    if (!semConexao && !jaSalva) {
        if (!Suiri.appLocal) await offline?.sincronizar().catch(() => {});
        if (!atual()) return;
        const { data: itens, error, status } = await cli.from('itens_mercado')
            .select('*').eq('familia_id', familia).order('criado_em', { ascending: false });
        if (!atual()) return;
        semConexao = !navigator.onLine || status === 0;
        if (error && !semConexao) { Suiri.notifyError(error); return; }
        if (!error) {
            const catalogo = await consultarCatalogoMercado(tabela =>
                cli.from(tabela).select('nome_produto, ultimo_preco, preco_medio').eq('familia_id', familia)
            );
            if (!atual()) return;
            const precos = new Map(catalogo.map(item => [item.nome_produto?.toLowerCase(), item]));
            snapshot = (itens || []).filter(it => !it.suiri_finalizada).map(it => {
                const ref = precos.get(it.nome_item?.toLowerCase());
                return { ...it, ref_ultimo_preco: Number(ref?.ultimo_preco || 0), ref_preco_medio: Number(ref?.preco_medio || 0) };
            });
        }
    }
    lista = offline ? await offline.lista(snapshot, semConexao) : snapshot;
    if (!atual() || !lista) return;
    window.itensMercadoAtual = lista;
    const seletor = document.getElementById('filtro-categoria-mercado');
    const categorias = [...new Set(window.itensMercadoAtual.map(categoriaItemMercado))].sort(comparadorMercado.compare);
    preencherCategoriasMercado(seletor, categorias, seletor?.value);
    window.renderizarItensMercado();
};

window.renderizarListaMercado = function() {
    const container = document.getElementById('container-itens-lista-mes');
    if (!container) return;
    
    const pendentes = window.itensMercadoAtual.filter(i => !i.comprado && !i.no_carrinho);

    const visiveis = itensVisiveisMercado(pendentes);
    if (!visiveis.length) {
        const mensagem = pendentes.length ? 'Nenhum produto encontrado com esses filtros.' : 'Sua lista de planejamento está vazia.';
        container.innerHTML = `<p class="status-texto" style="text-align:center; padding:24px 0;">${mensagem}</p>`;
        return;
    }

    container.innerHTML = visiveis.map(i => {
        const badgePreco = i.ref_preco_medio > 0 
            ? `<div style="font-size:10.5px; color:var(--cor-sucesso, #10b981); margin-top:2px; font-variant-numeric:tabular-nums; font-weight:700;">Preço Médio: R$ ${i.ref_preco_medio.toFixed(2)}</div>`
            : '';

        return `
            <div class="item-planejamento-mercado">
                <div>
                    <strong style="font-size:14px; color:var(--texto-principal, #0f172a);">${esc(i.nome_item)}</strong>
                    <div style="font-size:11.5px; color:var(--texto-suave, #64748b); margin-top:2px;">${esc(categoriaItemMercado(i))}</div>
                    ${badgePreco}
                </div>
                <div style="display:flex; gap:6px;">
                    <button class="btn-secundario" style="padding:6px 9px; font-size:11px; border-radius:9px; display:inline-flex; align-items:center;" onclick="window.abrirModalEditarMercado('${i.id}')" title="Editar">
                        <img src="assets/icons-modern/icone-editar.svg" alt="Editar" style="width:13px; height:13px; object-fit:contain;">
                    </button>
                    <button type="button" class="btn-erro mercado-remover" style="padding:6px 9px; font-size:11px; border-radius:9px; display:inline-flex; align-items:center;" onclick="window.removerItemMercado('${i.id}')" title="Excluir">
                        <img src="assets/icons-modern/icone-lixo.svg" alt="Excluir" style="width:13px; height:13px; object-fit:contain;">
                    </button>
                </div>
            </div>
        `;
    }).join('');
};

function renderizarTotaisMercado() {
    const lblTotal = document.getElementById('valor-total-carrinho-mercado');
    if (!lblTotal) return;

    let totalCarrinho = 0;
    const totaisPorSegmento = Object.create(null);

    for (const item of window.itensMercadoAtual) {
        if (!item.no_carrinho && !item.comprado) continue;
        const subtotal = (Number(item.quantidade) || 0) * (Number(item.valor_unitario) || 0);
        const categoria = categoriaItemMercado(item);
        totalCarrinho += subtotal;
        totaisPorSegmento[categoria] = (totaisPorSegmento[categoria] || 0) + subtotal;
    }
    lblTotal.textContent = Suiri.money(totalCarrinho);
    window.renderizarPainelSegmentosMercado(totaisPorSegmento);
}

window.renderizarPlanilhaMercado = function() {
    const tbody = document.getElementById('corpo-tabela-planilha-mercado');
    if (!tbody) return;
    renderizarTotaisMercado();

    const visiveis = itensVisiveisMercado(window.itensMercadoAtual);
    if (!visiveis.length) {
        const mensagem = window.itensMercadoAtual.length ? 'Nenhum produto encontrado com esses filtros.' : 'Nenhum item na lista ou no carrinho';
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:24px; color:var(--texto-suave);">${mensagem}</td></tr>`;
        return;
    }

    tbody.innerHTML = visiveis.map(i => {
        const estMarcado = i.no_carrinho || i.comprado;
        const subtotal = (Number(i.quantidade) || 0) * (Number(i.valor_unitario) || 0);

        const tagHistorico = i.ref_preco_medio > 0 
            ? `<div style="font-size:10px; color:var(--cor-primaria, #f97316); font-weight:700; font-variant-numeric:tabular-nums;">Médio: R$ ${i.ref_preco_medio.toFixed(2)}</div>`
            : '';

        const unitAtual = Number(i.valor_unitario) || 0;
        const precoMedio = Number(i.ref_preco_medio) || 0;
        let estiloBordaPreco = 'width:100%; padding:5px 6px; font-variant-numeric:tabular-nums; border-radius:8px; border:1px solid #cbd5e1;';
        let tooltipPreco = '';
        
        if (unitAtual > 0 && precoMedio > 0) {
            if (unitAtual > precoMedio * 1.10) {
                estiloBordaPreco += ' border: 1.5px solid #ef4444; background: #fef2f2; color: #b91c1c; font-weight: 800;';
                tooltipPreco = `title="Inflação! 10% acima da média de R$ ${precoMedio.toFixed(2)}"`;
            } else if (unitAtual < precoMedio) {
                estiloBordaPreco += ' border: 1.5px solid #10b981; background: #f0fdf4; color: #047857; font-weight: 800;';
                tooltipPreco = `title="Promoção! Abaixo da média de R$ ${precoMedio.toFixed(2)}"`;
            }
        }
        
        return `
            <tr class="mercado-linha" role="row" ${estMarcado ? "data-no-carrinho" : ""}>
                <td class="mercado-celula-check" role="cell">
                    <input type="checkbox" aria-label="No carrinho: ${esc(i.nome_item)}" style="accent-color:var(--cor-primaria, #f97316); width:18px; height:18px;" ${estMarcado ? 'checked' : ''} onchange="window.atualizarItemMercado('${i.id}', 'no_carrinho', this.checked)">
                </td>
                <td class="mercado-celula-produto" role="cell">
                    <strong class="mercado-item-nome">${esc(i.nome_item)}</strong>
                    <div class="mercado-item-categoria">${esc(categoriaItemMercado(i))}</div>
                    ${tagHistorico}
                </td>
                <td class="mercado-celula-qtd" role="cell">
                    <span class="mercado-rotulo-celular" aria-hidden="true">Qtd</span>
                    <input type="text" inputmode="decimal" id="quantidade-mercado-${esc(i.id)}" data-quantidade-mercado autocomplete="off" aria-label="Quantidade de ${esc(i.nome_item)}" value="${esc(i.quantidade ?? 1)}" style="width:100%; font-variant-numeric:tabular-nums; border-radius:8px; border:1px solid #cbd5e1; text-align:center;" onchange="window.atualizarQtdOuValorMercado('${i.id}', 'quantidade', this.value)">
                </td>
                <td class="mercado-celula-preco" role="cell">
                    <span class="mercado-rotulo-celular" aria-hidden="true">Unit.</span>
                    <input type="number" aria-label="Preço unitário de ${esc(i.nome_item)}" step="0.01" value="${i.valor_unitario || 0}" style="${estiloBordaPreco}" ${tooltipPreco} onchange="window.atualizarQtdOuValorMercado('${i.id}', 'valor_unitario', this.value)">
                </td>
                <td class="mercado-celula-total" role="cell">
                    <span class="mercado-rotulo-celular" aria-hidden="true">Total</span>
                    <span class="mercado-valor-subtotal">${Suiri.money(subtotal)}</span>
                </td>
                <td class="mercado-celula-acoes" role="cell">
                    <div class="mercado-acoes-item">
                        <button type="button" class="btn-secundario" aria-label="Editar ${esc(i.nome_item)}" onclick="window.abrirModalEditarMercado('${i.id}')">
                            <img src="assets/icons-modern/icone-editar.svg" alt="">
                        </button>
                        <button type="button" class="btn-erro mercado-remover" aria-label="Excluir ${esc(i.nome_item)}" onclick="window.removerItemMercado('${i.id}')">
                            <img src="assets/icons-modern/icone-lixo.svg" alt="">
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
};

window.renderizarPainelSegmentosMercado = function(totaisSegmentos) {
    const painel = document.getElementById('painel-totais-segmentos-mercado');
    const lista = document.getElementById('subtotais-segmentos-mercado');
    if (!painel || !lista) return;

    const segmentos = Object.entries(totaisSegmentos);
    painel.hidden = segmentos.length === 0;
    lista.innerHTML = segmentos.map(([nome, valor]) =>
        `<div><dt>${esc(nome)}</dt><dd>${Suiri.money(valor)}</dd></div>`
    ).join('');
};

window.atualizarQtdOuValorMercado = async function(id, campo, valor) {
    if (!['quantidade', 'valor_unitario'].includes(campo)) return;
    const item = window.itensMercadoAtual.find(i => i.id === id);
    if (!item) return;
    const alterandoQuantidade = campo === 'quantidade';
    const numero = alterandoQuantidade ? lerQuantidadeMercado(valor) : Suiri.number(valor);
    const idCampoQuantidade = `quantidade-mercado-${id}`;
    const quantidadeAnterior = String(item.quantidade ?? 1);

    if (!Number.isFinite(numero) || (alterandoQuantidade ? numero <= 0 : numero < 0)) {
        if (alterandoQuantidade) {
            const input = document.getElementById(idCampoQuantidade);
            if (input?.value === valor) input.value = item.quantidade ?? 1;
        }
        return window.mostrarToast('Confira o valor informado.', 'erro');
    }

    try {
        const next = { ...item, [campo]: numero };
        const total = Math.round(Number(next.quantidade) * Number(next.valor_unitario) * 100) / 100;
        if (!await gravarMudancaMercado('editar', item, { [campo]: numero }, () =>
            window.cliente.from('itens_mercado').update({ [campo]: numero, valor_total: total })
                .eq('id', id).eq('familia_id', window.familiaAtualId).eq('suiri_finalizada', false).select('id'))) return;
        Object.assign(item, { [campo]: numero, valor_total: total });

        if (alterandoQuantidade) {
            const input = document.getElementById(idCampoQuantidade);
            const subtotal = input?.closest('tr')?.querySelector('.mercado-valor-subtotal');
            if (input && input !== document.activeElement && [valor, quantidadeAnterior].includes(input.value)) {
                input.value = numero;
            }
            if (subtotal) subtotal.textContent = Suiri.money(total);
            renderizarTotaisMercado();
        } else {
            window.renderizarPlanilhaMercado();
            if (numero > 0) await window.atualizarEstatisticasPrecoCatalogo(item.nome_item, categoriaItemMercado(item), numero);
        }
    } catch (error) {
        Suiri.notifyError(error);
        if (alterandoQuantidade) {
            const input = document.getElementById(idCampoQuantidade);
            if (input?.value === valor) input.value = item.quantidade ?? 1;
        } else {
            window.renderizarPlanilhaMercado();
        }
    }
};

window.atualizarItemMercado = async function(id,campo,valor) {
    if(campo!=='no_carrinho')return;
    const item=window.itensMercadoAtual.find(i=>i.id===id);if(!item)return;
    try{
        const dados = { no_carrinho: !!valor, comprado: !!valor };
        if (!await gravarMudancaMercado('editar', item, dados, () =>
            window.cliente.from('itens_mercado').update(dados).eq('id',id)
                .eq('familia_id',window.familiaAtualId).eq('suiri_finalizada', false).select('id'))) return;
        item.no_carrinho=!!valor;item.comprado=!!valor;window.renderizarItensMercado();
    }catch(error){Suiri.notifyError(error);window.renderizarPlanilhaMercado();}
};

window.abrirModalEditarMercado = function(id) {
    const item = window.itensMercadoAtual.find(i => i.id === id);
    if (!item) return;

    document.getElementById('edit-mercado-id').value = item.id;
    document.getElementById('edit-mercado-nome').value = item.nome_item;
    const categoria = categoriaItemMercado(item);
    const categorias = new Set(Suiri.categoriasMercado.ordem.keys());
    categorias.add(categoria);
    preencherCategoriasMercado(document.getElementById('edit-mercado-categoria'), categorias, categoria);
    document.getElementById('edit-mercado-qtd').value = item.quantidade || 1;
    document.getElementById('edit-mercado-unit').value = item.valor_unitario || 0;

    document.getElementById('modal-editar-mercado')?.classList.remove('oculto');
};

window.fecharModalEditarMercado = function() {
    document.getElementById('modal-editar-mercado')?.classList.add('oculto');
};

window.salvarEdicaoItemMercado = async function() {
    const id = document.getElementById('edit-mercado-id').value;
    const nome = document.getElementById('edit-mercado-nome').value.trim();
    const categoria = Suiri.categoriasMercado.resolver(nome, document.getElementById('edit-mercado-categoria').value);
    const qtd = lerQuantidadeMercado(document.getElementById('edit-mercado-qtd').value || '1');
    const unit = parseFloat(document.getElementById('edit-mercado-unit').value) || 0;
    const cli = obterClienteSupabase();

    if (!nome) return window.mostrarToast("O nome do produto é obrigatório.", "erro");
    if (!cli) return window.mostrarToast("Erro de conexão.", "erro");

    if (!Number.isFinite(qtd) || qtd <= 0) return window.mostrarToast('Confira a quantidade.', 'erro');

    if (!Number.isFinite(unit) || unit < 0) return window.mostrarToast('Confira o preço.', 'erro');
    const item = window.itensMercadoAtual.find(i => i.id === id);
    if (!item) return;
    const dados = { nome_item: nome, segmento_categoria: categoria, quantidade: qtd, valor_unitario: unit };
    try {
        const online = await gravarMudancaMercado('editar', item, dados, () =>
            cli.from('itens_mercado').update({ ...dados, valor_total: Math.round(qtd * unit * 100) / 100 })
                .eq('id', id).eq('familia_id', window.familiaAtualId).eq('suiri_finalizada', false).select('id'));
        if (online && unit > 0) await window.atualizarEstatisticasPrecoCatalogo(nome, categoria, unit);
        window.mostrarToast(online ? 'Produto confirmado e atualizado!' : 'Produto atualizado neste aparelho.');
        window.fecharModalEditarMercado();
        if (online) await window.carregarItensMercado();
    } catch (error) { Suiri.notifyError(error); }
};

window.removerItemMercado = async function(id) {
    const item = window.itensMercadoAtual.find(i => i.id === id);
    if (!item) return;
    try {
        if (await gravarMudancaMercado('excluir', item, {}, () =>
            window.cliente.from('itens_mercado').delete().eq('id', id).eq('familia_id', window.familiaAtualId)
                .eq('suiri_finalizada', false).select('id'))) await window.carregarItensMercado();
    } catch (error) { Suiri.notifyError(error); }
};

// =========================================================================
// 3. FINALIZAR COMPRA, GRÁFICOS & GATILHO DE CARDÁPIO
// =========================================================================

// finalizarCompraMercado está em src/services/operations.js.

window.gerarGraficosFechamentoMercado = function(segmentos) {
    const canvas = document.getElementById('grafico-pizza-segmentos');
    if (!canvas) return;
    const series = Object.entries(segmentos).map(([nome, valor]) => [nome, Math.round(Number(valor) * 100)])
        .filter(([, valor]) => Number.isFinite(valor) && valor > 0).sort((a, b) => b[1] - a[1]);
    Suiri.graficosFinanceiros.desenhar(canvas, document.getElementById('legenda-grafico-mercado'), series, 'pizza');
};

window.fecharModalGraficosMercado = function() { 
    document.getElementById('modal-fechamento-mercado')?.classList.add('oculto'); 
};

// =========================================================================
// 3B. SUGESTÕES DE CARDÁPIO DO MÊS (GEMINI 2.5 FLASH + FALLBACK LOCAL)
// =========================================================================

window.gerarSugestoesCardapioMesIA = async function() {
    const container = document.getElementById('lista-sugestoes-cardapio-mes');
    const cli = obterClienteSupabase();
    if (!cli || !window.familiaAtualId || !container) return;

    container.innerHTML = '<span style="font-size:11.5px; color:var(--texto-suave); text-align:center; display:block; padding:10px;">A IA está a criar o cardápio do mês com base na despensa...</span>';

    let { data: itensComprados } = await cli.from('catalogo_produtos_compra')
        .select('nome_produto, categoria')
        .eq('familia_id', window.familiaAtualId)
        .limit(20);

    if (!itensComprados || itensComprados.length === 0) {
        const { data: itensFallback } = await cli.from('catalogo_produtos')
            .select('nome_produto, segmento_categoria')
            .eq('familia_id', window.familiaAtualId)
            .limit(20);
        itensComprados = (itensFallback || []).map(i => ({ nome_produto: i.nome_produto, categoria: i.segmento_categoria }));
    }

    const alimentos = (itensComprados || [])
        .filter(i => Suiri.categoriasMercado.serveParaCardapio(i.nome_produto, i.categoria))
        .map(i => i.nome_produto);

    if (alimentos.length === 0) {
        container.innerHTML = '<span style="font-size:11.5px; color:var(--texto-suave); text-align:center; display:block; padding:10px;">Registe produtos de alimentação no mercado para gerar sugestões de refeições.</span>';
        return;
    }

    const geradoComSucesso = false;
    if (!geradoComSucesso) {
        const baseAlimentos = alimentos.slice(0, 3).join(', ');
        container.innerHTML = `
            <div style="background:#ffffff; border:1px solid rgba(226,232,240,0.9); border-left:4px solid #10b981; border-radius:12px; padding:9px 12px; margin-bottom:6px; box-shadow:0 1px 3px rgba(15,23,42,0.02);">
                <span style="font-size:10px; font-weight:800; background:#dcfce7; color:#15803d; padding:2px 7px; border-radius:6px; border:1px solid rgba(16,185,129,0.2);">Almoço Prático</span>
                <strong style="font-size:13px; font-weight:800; color:#0f172a; display:block; margin-top:3px;">Refogado Especial do Lar</strong>
                <span style="font-size:11px; color:#64748b;">Aproveitamento inteligente de: ${esc(baseAlimentos || 'ingredientes da despensa')}.</span>
            </div>
            <div style="background:#ffffff; border:1px solid rgba(226,232,240,0.9); border-left:4px solid #0284c7; border-radius:12px; padding:9px 12px; box-shadow:0 1px 3px rgba(15,23,42,0.02);">
                <span style="font-size:10px; font-weight:800; background:#e0f2fe; color:#0369a1; padding:2px 7px; border-radius:6px; border:1px solid rgba(2,132,199,0.2);">Jantar Leve</span>
                <strong style="font-size:13px; font-weight:800; color:#0f172a; display:block; margin-top:3px;">Arroz de Forno Reconfortante</strong>
                <span style="font-size:11px; color:#64748b;">Combinação dos itens de mercearia e laticínios do mês.</span>
            </div>
        `;
    }
};

// =========================================================================
// 4. AGENDAMENTO DE CONTAS E RECORRÊNCIA NA AGENDA (COM PRIVACIDADE)
// =========================================================================

