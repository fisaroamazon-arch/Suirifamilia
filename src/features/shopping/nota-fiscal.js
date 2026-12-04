/* NFC-e: o QR identifica a nota. XML e foto podem preencher os dados para revisão. */
(() => {
    const S = window.Suiri;
    const formatoChave = /^[0-9]{6}[0-9A-Z]{14}65[0-9]{22}$/;
    const nomeModal = 'modal-nota-fiscal';
    const campo = id => document.getElementById('nfce-' + id);
    const modal = document.getElementById(nomeModal);
    if (!modal) return;
    campo('abrir-xml').hidden = !!window.SuiriAndroid;

    let revisao = null;
    let contexto = null;
    let imagem = null;
    const mesmaConta = atual => atual && atual.dono === window.usuarioAtual?.id
        && atual.dono === obterUsuarioId() && atual.familia === window.familiaAtualId;
    const aberto = atual => contexto === atual && mesmaConta(atual) && !modal.classList.contains('oculto');

    function lerCodigo(bruto) {
        const texto = bruto.trim();
        if (formatoChave.test(texto)) return { chave: texto, link: texto.startsWith('42') ? 'https://sat.sef.sc.gov.br/nfce/consulta' : '' };
        const url = new URL(texto);
        if (!['https:', 'http:'].includes(url.protocol) || !url.hostname.endsWith('.gov.br') || url.username || url.password || url.port) {
            throw new Error('Use o QR Code de consulta oficial de uma NFC-e.');
        }
        const [chave, versao, ambiente, dia, total] = (url.searchParams.get('p') || '').split('|');
        if (!formatoChave.test(chave) || !['2', '3'].includes(versao) || ambiente !== '1') {
            throw new Error('O QR Code não identifica uma NFC-e de produção.');
        }
        url.protocol = 'https:';
        const contingencia = versao === '3' && chave[34] === '9' && /^\d{2}$/.test(dia) && /^\d+(\.\d{2})?$/.test(total);
        return { chave, link: url.href, ...(contingencia ? {
            total: Number(total), data: '20' + chave.slice(2, 4) + '-' + chave.slice(4, 6) + '-' + dia
        } : {}) };
    }

    function lerXML(conteudo) {
        if (conteudo.length > 2_000_000 || /<!DOCTYPE|<!ENTITY/i.test(conteudo)) throw new Error('Arquivo XML inválido ou muito grande.');
        const xml = new DOMParser().parseFromString(conteudo, 'application/xml');
        const tags = (pai, tag) => [...(pai?.getElementsByTagNameNS('*', tag) || [])];
        const primeiro = (pai, tag) => tags(pai, tag)[0];
        const valor = (pai, tag) => primeiro(pai, tag)?.textContent.trim() || '';
        const dados = primeiro(xml, 'infNFe');
        const chave = dados?.getAttribute('Id')?.replace(/^NFe/, '');
        const ide = primeiro(dados, 'ide');
        const protocolo = primeiro(xml, 'infProt');
        if (tags(xml, 'parsererror').length || !formatoChave.test(chave || '') || valor(ide, 'mod') !== '65'
            || valor(ide, 'tpAmb') !== '1' || (protocolo && (valor(protocolo, 'chNFe') !== chave
                || !['100', '150'].includes(valor(protocolo, 'cStat'))))) throw new Error('Escolha o XML de uma NFC-e de produção.');
        const itens = tags(dados, 'det').map(det => {
            const prod = primeiro(det, 'prod');
            return {
                nome: valor(prod, 'xProd'),
                quantidade: Number(valor(prod, 'qCom')),
                valor_unitario: Number(valor(prod, 'vUnCom')),
                total: Number(valor(prod, 'vProd'))
            };
        });
        const total = Number(valor(primeiro(dados, 'ICMSTot'), 'vNF'));
        if (!itens.length || !total || itens.some(i => !i.nome || i.quantidade <= 0 || !Number.isFinite(i.valor_unitario))) {
            throw new Error('O XML não contém o total e a lista de produtos.');
        }
        return { chave, total, itens, loja: valor(primeiro(dados, 'emit'), 'xNome'), data: valor(ide, 'dhEmi').slice(0, 10) };
    }

    function mostrarItens(lista, itens) {
        lista.replaceChildren(...itens.map(item => {
            const linha = document.createElement('li');
            const nome = document.createElement('strong');
            nome.textContent = item.nome;
            const valor = document.createElement('small');
            const qtd = Number(item.quantidade).toLocaleString('pt-BR', { maximumFractionDigits: 4 });
            valor.textContent = [item.categoria, qtd + ' × ' + S.money(item.valor_unitario), S.money(item.total ?? item.quantidade * item.valor_unitario)]
                .filter(Boolean).join(' · ');
            linha.append(nome, valor);
            return linha;
        }));
    }

    function preparar(dados) {
        const anterior = revisao?.chave === dados.chave ? revisao : null;
        const itens = dados.itens?.map(item => ({ ...item, categoria: S.categoriasMercado.resolver(item.nome) })) || anterior?.itens || [];
        revisao = { ...anterior, ...dados, itens };
        campo('chave').textContent = dados.chave;
        campo('revisao').hidden = false;
        campo('loja').value = dados.loja || (anterior ? campo('loja').value : '');
        const hoje = S.today();
        const esteMes = hoje.slice(2, 7).replace('-', '') === dados.chave.slice(2, 6);
        campo('data').value = dados.data || (anterior ? campo('data').value : '') || (esteMes ? hoje : '');
        campo('total').value = Number.isFinite(dados.total) ? dados.total.toFixed(2).replace('.', ',') : (anterior ? campo('total').value : '');
        const link = campo('consulta');
        link.hidden = !revisao.link;
        if (revisao.link) link.href = revisao.link;
        else link.removeAttribute('href');
        mostrarItens(campo('itens'), itens);
        campo('itens').hidden = !itens.length;
        campo('ler-foto').hidden = !imagem;
        campo('status').textContent = itens.length ? 'Confira os dados da nota antes de lançar o débito.'
            : 'Para preencher os produtos, importe o XML ou leia a foto completa da nota.';
    }

    window.abrirNotaFiscal = () => {
        const atual = { dono: window.usuarioAtual?.id, familia: window.familiaAtualId };
        if (!mesmaConta(atual) || !atual.familia || window.perfilAtual?.permissoes?.gastos === false) return;
        S.closeModal('modal-escolha-origem-cupom');
        contexto = atual;
        revisao = imagem = null;
        campo('form').reset();
        campo('codigo').value = '';
        campo('revisao').hidden = true;
        campo('status').textContent = '';
        S.openModal(nomeModal);
    };
    window.fecharNotaFiscal = () => {
        revisao = imagem = contexto = null;
        S.closeModal(nomeModal);
    };
    window.lerCodigoNotaFiscal = () => {
        if (!aberto(contexto)) return;
        try {
            const texto = campo('codigo').value.trim();
            const dados = texto.startsWith('<') ? lerXML(texto) : lerCodigo(texto);
            if (texto.startsWith('<')) campo('codigo').value = dados.chave;
            preparar(dados);
        } catch (error) {
            campo('status').textContent = error instanceof TypeError ? 'Informe o link ou a chave de acesso da NFC-e.' : error.message;
        }
    };

    async function abrirImagem(arquivo) {
        if (!arquivo || arquivo.size > 15_000_000) throw new Error('Escolha uma imagem de até 15 MB.');
        const url = URL.createObjectURL(arquivo);
        try {
            const foto = new Image();
            foto.src = url;
            await foto.decode();
            const escala = Math.min(1, 1600 / Math.max(foto.naturalWidth, foto.naturalHeight));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(foto.naturalWidth * escala));
            canvas.height = Math.max(1, Math.round(foto.naturalHeight * escala));
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            ctx.drawImage(foto, 0, 0, canvas.width, canvas.height);
            return { canvas, pixels: ctx.getImageData(0, 0, canvas.width, canvas.height) };
        } finally {
            URL.revokeObjectURL(url);
        }
    }

    async function lerImagem(arquivo) {
        const atual = contexto;
        if (!arquivo || !aberto(atual)) return;
        campo('status').textContent = 'Lendo o QR Code…';
        try {
            const { canvas, pixels } = await abrirImagem(arquivo);
            if (!aberto(atual)) return;
            const leitura = window.jsQR(pixels.data, pixels.width, pixels.height);
            if (!leitura) throw new Error('QR Code ilegível. Aproxime a câmera ou cole o link da nota.');
            const dados = lerCodigo(leitura.data);
            const foto = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .9));
            if (!aberto(atual)) return;
            imagem = foto;
            campo('codigo').value = dados.link || dados.chave;
            preparar(dados);
        } catch (error) {
            if (aberto(atual)) campo('status').textContent = error.message || 'Não foi possível ler a imagem.';
        }
    }

    window.capturarQrNotaFiscal = () => window.SuiriAndroid
        ? window.fotografarCupomAndroid(lerImagem) : campo('camera').click();

    window.lerImagemNotaFiscal = async (event, xml = false) => {
        const arquivo = event.target.files[0];
        event.target.value = '';
        if (!arquivo) return;
        if (!xml) return lerImagem(arquivo);
        const atual = contexto;
        try {
            if (arquivo.size > 2_000_000) throw new Error('Escolha um XML de até 2 MB.');
            const dados = lerXML(await arquivo.text());
            if (!aberto(atual)) return;
            if (revisao && revisao.chave !== dados.chave) throw new Error('O XML pertence a outra nota.');
            preparar(dados);
        } catch (error) {
            if (aberto(atual)) campo('status').textContent = error.message;
        }
    };

    window.escolherFotoCompletaNotaFiscal = () => {
        const atual = contexto;
        if (!aberto(atual)) return;
        if (window.SuiriAndroid) {
            window.fotografarCupomAndroid(arquivo => { if (aberto(atual)) window.lerFotoCompletaNotaFiscal(arquivo); });
        } else campo('foto-nota').click();
    };

    window.enviarFotoCompletaNotaFiscal = event => {
        const arquivo = event.target.files[0];
        event.target.value = '';
        if (arquivo) window.lerFotoCompletaNotaFiscal(arquivo);
    };

    window.lerFotoCompletaNotaFiscal = (arquivo = imagem) => {
        const atual = contexto;
        const nota = revisao;
        if (!arquivo || !nota || !aberto(atual)) return;
        if (!navigator.onLine) {
            campo('status').textContent = 'Conecte-se para ler os produtos por foto.';
            return;
        }
        window.lerFotoCupomFiscal(arquivo, cupom => {
            if (!aberto(atual) || revisao !== nota) return;
            preparar({ chave: nota.chave, total: Number(cupom.total), loja: cupom.estabelecimento, itens: cupom.itens });
        });
    };

    campo('form').addEventListener('submit', event => {
        event.preventDefault();
        S.once('registrar-nfce', async () => {
            const atual = contexto;
            if (!aberto(atual) || !revisao) return;
            if (!navigator.onLine) {
                campo('status').textContent = 'Conecte-se para registrar o débito da nota.';
                return;
            }
            const total = parseValorFinanceiro(campo('total').value);
            const data = campo('data').value;
            const loja = campo('loja').value.trim();
            if (!(total > 0) || !loja || !data) {
                campo('status').textContent = 'Confira o estabelecimento, a data e o valor total pago.';
                return;
            }
            const botao = campo('confirmar');
            botao.disabled = true;
            campo('status').textContent = 'Registrando nota…';
            try {
                const resultado = S.check(await window.cliente.rpc('suiri_importar_nfce', {
                    p_chave: revisao.chave, p_data: data, p_loja: loja, p_total: total, p_itens: revisao.itens
                }));
                if (!resultado?.ok) throw new Error('O banco não confirmou o lançamento.');
                if (!mesmaConta(atual)) return;
                if (aberto(atual)) window.fecharNotaFiscal();
                window.mostrarToast(resultado.repetida ? 'Esta nota já está registrada na família.' : 'Nota registrada na sua carteira.');
                await Promise.allSettled([window.carregarCarteiraIndividual?.(), window.carregarExtratoPeriodo?.()]);
            } catch (error) {
                if (aberto(atual)) campo('status').textContent = error.message;
            } finally { botao.disabled = false; }
        });
    });

    window.verItensNotaFiscal = async id => {
        const atual = { dono: window.usuarioAtual?.id, familia: window.familiaAtualId };
        if (!mesmaConta(atual)) return;
        try {
            const nota = S.check(await window.cliente.from('transacoes')
                .select('descricao,valor,suiri_nfce_itens').eq('familia_id', atual.familia).eq('id', id).maybeSingle());
            if (!mesmaConta(atual) || !nota) return;
            campo('historico-loja').textContent = nota.descricao + ' · ' + S.money(nota.valor);
            mostrarItens(campo('historico-itens'), nota.suiri_nfce_itens || []);
            campo('historico-vazio').hidden = !!nota.suiri_nfce_itens?.length;
            S.openModal('modal-itens-nota-fiscal');
        } catch (error) { if (mesmaConta(atual)) S.notifyError(error); }
    };
})();
