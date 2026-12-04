/* Corredores de supermercado, na ordem usada pela opção “Por corredor”. */
(() => {
    const corredores = {
        'Hortifrúti e feira': `
            abacate|abacaxi|abóbora|abobrinha|acelga|acerola|agrião|aipim|alface|alho|alho poró|ameixa|banana|
            batata|batata doce|berinjela|beterraba|brócolis|caju|caqui|cebola|cebolinha|cenoura|chuchu|
            cheiro verde|coco verde|coentro|couve|couve flor|damasco fresco|espinafre|framboesa|fruta|goiaba|
            inhame|jabuticaba|jaca|jiló|kiwi|laranja|legume|lima|limão|maçã|mamão|mandioca|mandioquinha|
            manga|manjericão fresco|maracujá|melancia|melão|mexerica|milho|milho verde|milho na espiga|mirtilo|
            morango|nabo|nectarina|pepino|pera|pêssego|pimentão|pitaya|quiabo|rabanete|repolho|rúcula|
            salsão|salsinha|salsa fresca|taioba|tangerina|uva|vagem|verdura|cogumelo fresco|gengibre|hortelã|
            almeirão|escarola|chicória|bergamota|ponkan|graviola|carambola|figo|pitanga|romã|umbu`,
        'Padaria e bolos': `
            pão|pães|pão francês|pão de forma|pão integral|pão sírio|pão de queijo|pão doce|pão de hot dog|
            pão de hambúrguer|bisnaguinha|bolo|broa|brioche|ciabatta|croissant|baguete|rocambole|sonho|cuca|bolinho de padaria|
            panetone|chocotone|torrada|rosca doce|sanduíche natural|focaccia|donut`,
        'Açougue e aves': `
            carne|carne moída|carne seca|charque|frango|peito de frango|coxa|sobrecoxa|asa de frango|drumet|
            galeto|galinha|peru inteiro|chester|pato inteiro|alcatra|acém|bisteca|bacon|bife|cupim|contra filé|
            contrafilé|costela|coxão duro|coxão mole|filé mignon|fraldinha|lagarto|lombo|maminha|músculo|
            ossobuco|paleta bovina|paleta suína|panceta|patinho|pernil|picanha|rabo bovino|rabada|mocotó|fígado|linguiça`,
        'Peixaria e frutos do mar': `
            peixe|tilápia|salmão|atum|sardinha|bacalhau|merluza|pescada|cação|tainha|linguado|robalo|anchova|
            pargo|corvina|caranha|carapeba|garoupa|dourado|tainhota|pintado|pacu|truta|tambaqui|cavalinha|
            camarão|camarões|lula|polvo|mexilhão|marisco|ostra|vieira|caranguejo|siri|lagosta|sururu|vôngole|kani`,
        'Frios e embutidos': `
            presunto|apresuntado|mortadela|salame|blanquet|peito de peru|roast beef|pepperoni|pastrami|
            copa fatiada|salsicha|chouriço|patê|lombo canadense|linguiça calabresa`,
        'Laticínios e ovos': `
            leite|leite em pó|leite longa vida|leite condensado|creme de leite|leite fermentado|iogurte|
            iogurte grego|bebida láctea|coalhada|kefir|nata|chantilly|queijo|queijo ralado|minas frescal|
            muçarela|mussarela|mozzarella|parmesão|gorgonzola|catupiry|ricota|provolone|cottage|cheddar|
            brie|gouda|requeijão|manteiga|margarina|cream cheese|ovo|ovo de codorna|petit suisse|burrata|doce de leite`,
        'Congelados e gelo': `
            congelado|sorvete|picolé|gelo|açaí|polpa de fruta|nugget|hambúrguer|pizza|pizza congelada|
            batata pré frita|batata palito|batata frita congelada|legume congelado|mix de legumes|
            pão de queijo congelado|lasanha congelada|filé de peixe empanado|coxinha|kibe|quibe|esfiha|vegetal congelado`,
        'Arroz, feijão e grãos': `
            arroz|feijão|feijões|lentilha|grão de bico|grão|ervilha seca|soja em grão|quinoa|painço|
            cevadinha|trigo em grão|milho de pipoca|milho para pipoca|canjica|mungunzá|feijão fradinho|trigo para quibe`,
        'Massas e macarrão': `
            macarrão|macarrões|massa|espaguete|spaghetti|penne|fusilli|talharim|fettuccine|ravióli|capeletti|
            nhoque|lasanha|miojo|lámen|bifum|canelone|conchiglione|massa de pastel|massa folhada|massa de pizza|
            gnocchi|farfalle|parafuso integral`,
        'Molhos, temperos e condimentos': `
            molho|molho de tomate|molho de pimenta|molho de alho|molho de queijo|molho branco|extrato de tomate|
            polpa de tomate|passata|ketchup|catchup|mostarda|maionese|shoyu|tarê|pesto|barbecue|molho inglês|
            tahine|vinagre|tempero|sal grosso|sal|pimenta|pimenta do reino|páprica|orégano|cominho|canela|
            cúrcuma|açafrão|noz moscada|louro|chimichurri|alecrim|tomilho|manjericão seco|gengibre em pó|
            coentro em pó|alho em pó|alho frito|cebola em pó|colorau|caldo de carne|caldo de galinha|
            caldo de legumes|caldo de frango|tempero pronto|salsa desidratada|glutamato|missô|wasabi`,
        'Óleos e azeites': `
            óleo|azeite|banha de porco|banha|óleo de soja|óleo de milho|óleo de girassol|óleo de coco|
            óleo de canola|azeite de dendê|gordura vegetal|óleo de gergelim|óleo de abacate`,
        'Enlatados e conservas': `
            enlatado|conserva|atum em lata|atum lata|atum sólido|atum ralado|atum em óleo|atum ao natural|
            sardinha em lata|sardinha lata|sardinha em óleo|sardinha ao molho|milho em lata|milho enlatado|milho lata|
            ervilha|seleta de legumes|azeitona|palmito|picles|cogumelo em conserva|champignon|alcaparra|
            tomate pelado|tomate seco|abacaxi em calda|pêssego em calda|ovo de codorna em conserva|pepino em conserva`,
        'Farinhas e ingredientes para bolos': `
            farinha|fubá|amido|amido de milho|maisena|maizena|polvilho|goma de tapioca|tapioca|sêmola|semolina|flocão|
            farinha de rosca|farinha de milho|farinha de mandioca|farinha de trigo|farofa|trigo|açúcar|adoçante|fermento|mistura para bolo|mistura de bolo|cacau em pó|
            chocolate em pó|essência de baunilha|coco ralado|leite de coco|granulado|corante alimentício|
            glucose de milho|emulsificante|gelatina incolor|bicarbonato de sódio`,
        'Café, chá e cereais': `
            café|capuccino|cappuccino|cápsula de café|chá|chá em sachê|chá mate|erva mate|achocolatado|
            cevada solúvel|aveia|granola|cereal|muesli|flocos de milho|sucrilhos|corn flakes|pasta de amendoim|
            geleia|mel|melado|creme de avelã|café solúvel`,
        'Biscoitos e salgadinhos': `
            biscoito|biscoito de chocolate|biscoito de polvilho|bolacha|bolacha de chocolate|cracker|cream cracker|wafer|cookie|salgadinho|chips|batata chips|batata palha|
            amendoim japonês|pretzel|pipoca de micro ondas|pipoca pronta|nachos|doritos|cheetos|baconzitos|ruffles|fandangos`,
        'Doces e chocolates': `
            doce|chocolate|bombom|bombons|trufa|bala|chiclete|pirulito|paçoca|pé de moleque|maria mole|
            cocada|goiabada|marmelada|rapadura|gelatina|pudim|sobremesa|marshmallow|jujuba|brigadeiro|beijinho|
            ovo de páscoa|suspiro|pé de moça|barra de chocolate|nutella|leite condensado cozido`,
        'Bebidas sem álcool': `
            bebida|água|água mineral|água com gás|água de coco|suco|néctar|refresco|refrigerante|energético|
            isotônico|kombucha|chá gelado|chá pronto|mate gelado|suco de laranja|suco de uva|suco de maracujá|tônica|água tônica|soda|soda italiana|guaraná|
            coca cola|pepsi|sprite|fanta|h2oh|gatorade|red bull|cerveja sem álcool|cerveja zero álcool|
            cerveja 0 0|vinho sem álcool|bebida vegetal|leite de amêndoas|leite de aveia|leite de soja`,
        'Bebidas alcoólicas': `
            cerveja|chopp|chope|vinho|espumante|champanhe|champagne|sidra|cachaça|pinga|vodca|vodka|
            uísque|whisky|whiskey|gin|rum|tequila|licor|saquê|conhaque|aguardente|vermute|aperitivo alcoólico`,
        'Produtos naturais e integrais': `
            chia|linhaça|psyllium|semente de abóbora|semente de girassol|gergelim|amêndoa|noz|nozes|
            castanha|damasco seco|uva passa|fruta seca|amendoim|mix de castanhas`,
        'Mercearia geral': `sopa instantânea|sopa de legumes|sopa de cebola|purê instantâneo|refeição pronta|creme de cebola|sopa em pó|tabule pronto`,
        'Limpeza doméstica': `
            sabão|sabões|sabão em pó|lava roupas|lava louça|lava louças|detergente|amaciante|desinfetante|
            água sanitária|alvejante|cloro|esponja|bucha de pia|palha de aço|lã de aço|bombril|multiuso|limpador|
            desengordurante|limpa vidro|limpa vidros|limpa piso|tira manchas|saponáceo|lustra móveis|cera para piso|
            saco de lixo|saco para lixo|pano de chão|pano de limpeza|vassoura|rodo|balde|pá de lixo|mop|
            flanela|álcool|vinagre de limpeza|inseticida|desentupidor|espanta mofo|desodorizador|odorizador de ambiente|
            luva de limpeza|limpa forno|pedra sanitária|pastilha sanitária|água de lavadeira|omo|ariel|ypê|vanish|comfort`,
        'Higiene pessoal': `
            sabonete|shampoo|xampu|condicionador|pasta de dente|creme dental|fio dental|escova de dente|
            escova dental|enxaguante bucal|papel higiênico|desodorante|antitranspirante|cotonete|absorvente|
            protetor diário|algodão|protetor solar|hidratante|creme para pentear|máscara capilar|gel de cabelo|
            aparelho de barbear|barbeador|espuma de barbear|lâmina de barbear|enxaguante|repelente|perfume|
            esmalte|acetona|removedor de esmalte|sabonete íntimo|escova de cabelo|pente|demaquilante|água micelar`,
        'Bebê e infantil': `
            fralda|fraldinha|lenço umedecido|pomada para assadura|pomada de assadura|mamadeira|chupeta|bico de mamadeira|
            fórmula infantil|leite infantil|composto lácteo infantil|papinha|mingau infantil|cereal infantil|mucilon|
            shampoo infantil|sabonete infantil|óleo de bebê|toalha umedecida|absorvente de seio|nan comfor|aptamil`,
        'Pet shop': `
            ração|rações|ração para gato|ração para cachorro|petisco pet|petisco para cachorro|petisco para gato|sachê pet|
            sachê para gato|sachê para cachorro|areia sanitária|areia de gato|areia para gato|granulado sanitário|
            tapete higiênico|coleira|guia para cachorro|comedouro|bebedouro pet|shampoo pet|shampoo para cachorro|
            ração úmida|ossinho para cachorro|alpiste|feno|ração para peixe`,
        'Descartáveis e embalagens': `
            guardanapo|papel toalha|papel alumínio|papel manteiga|papel filme|filme pvc|plástico filme|filme plástico|
            copo descartável|prato descartável|talher descartável|talher de plástico|canudo|saco zip|saco plástico|
            sacola|saco para freezer|saquinho|forma descartável|forma de alumínio|marmita descartável|palito|filtro de papel|
            filtro de café|coador de papel|papel para assar|palito de dente|palito de churrasco|embalagem descartável`,
        'Utilidades da casa': `
            fósforo|isqueiro|vela|pilha|bateria|lâmpada|fita adesiva|pote|pano de prato|prendedor de roupa|
            pregador de roupa|varal|copo|panela|forma|assadeira|garrafa térmica|grelha|carvão|carvão para churrasco|
            escorredor|abridor de lata|saca rolhas|coador de pano|toalha de mesa|travessa|faca de cozinha|colher de pau`,
        'Outros': ''
    };

    const ordem = new Map(Object.keys(corredores).map((nome, indice) => [nome, indice]));
    const normalizar = texto => String(texto ?? '').toLowerCase().normalize('NFD')
        .replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim();

    function plural(palavra) {
        if (palavra === 'pao') return 'paes';
        if (palavra === 'grao') return 'graos';
        if (palavra.endsWith('ao')) return palavra.slice(0, -2) + 'oes';
        if (palavra.endsWith('l')) return palavra.slice(0, -1) + 'is';
        if (palavra.endsWith('m')) return palavra.slice(0, -1) + 'ns';
        if (/[rz]$/.test(palavra)) return palavra + 'es';
        if (palavra.endsWith('s')) return palavra;
        return palavra + 's';
    }

    const termos = new Map();
    for (const [categoria, sinonimos] of Object.entries(corredores)) {
        for (const termo of new Set(sinonimos.split('|').map(normalizar).filter(Boolean))) {
            const [inicio, ...resto] = termo.split(' ');
            const variantes = resto.map(palavra => new Set([palavra, plural(palavra)]));
            for (const chave of new Set([inicio, plural(inicio)])) {
                if (!termos.has(chave)) termos.set(chave, []);
                termos.get(chave).push({ categoria, variantes });
            }
        }
    }

    function identificar(nome) {
        const palavras = normalizar(nome).split(' ');
        let categoria = 'Outros';
        let tamanho = -1;
        for (const [i, palavra] of palavras.entries()) {
            for (const regra of termos.get(palavra) || []) {
                // A expressão mais específica ganha: molho de tomate, água sanitária, ovo de Páscoa.
                if (regra.variantes.length > tamanho && regra.variantes.every((opcoes, j) => opcoes.has(palavras[i + j + 1]))) {
                    categoria = regra.categoria;
                    tamanho = regra.variantes.length;
                }
            }
        }
        return categoria;
    }

    // As categorias antigas agrupavam vários corredores. O histórico conserva o valor já gravado.
    const legadas = new Map([
        ['Hortifrúti', 'Hortifrúti e feira'],
        ['Açougue', 'Açougue e aves'],
        ['Padaria', 'Padaria e bolos'],
        ['Laticínios', 'Laticínios e ovos'],
        ['Bebidas', 'Bebidas sem álcool'],
        ['Limpeza', 'Limpeza doméstica'],
        ['Higiene', 'Higiene pessoal'],
        ['Mercearia', 'Outros']
    ]);

    function resolver(nome, gravada) {
        if (!gravada || gravada === 'auto') return identificar(nome);
        if (!legadas.has(gravada)) return gravada;
        const reconhecida = identificar(nome);
        return reconhecida === 'Outros' ? legadas.get(gravada) : reconhecida;
    }

    function serveParaCardapio(nome, gravada) {
        const categoria = resolver(nome, gravada);
        const indice = ordem.get(categoria);
        return indice < ordem.get('Café, chá e cereais') ||
            categoria === 'Produtos naturais e integrais' || categoria === 'Mercearia geral';
    }

    window.Suiri.categoriasMercado = { ordem, normalizar, resolver, serveParaCardapio };
    window.identificarSegmentoItem = identificar;
})();
