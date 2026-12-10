window.FasesPiano = (() => {
    const semitons = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const niveis = ['amador', 'moderado', 'avancado'];

    function linhaDoTempo(trilha) {
        let tempo = 0;
        return trilha.map(item => {
            const nota = { ...item, t: item.t ?? tempo };
            tempo = nota.t + nota.d;
            return nota;
        });
    }

    function altura(nota) {
        const [, nome, oitava] = /^([A-G]#?)(-?\d+)$/.exec(nota);
        return Number(oitava) * 12 + semitons.indexOf(nome);
    }

    function medir(melodia, segundosPorBatida) {
        const alturas = melodia.map(nota => altura(nota.n));
        const teclas = new Set(alturas);
        const intervalos = alturas.slice(1).map((valor, i) => Math.abs(valor - alturas[i]));
        const tempo = (melodia.at(-1).t + melodia.at(-1).d - melodia[0].t) * segundosPorBatida;
        const velozes = melodia.filter((nota, i) =>
            i > 0 && (nota.t - melodia[i - 1].t) * segundosPorBatida < .27).length;
        const salto = intervalos.filter(intervalo => intervalo >= 5).length / Math.max(1, intervalos.length);
        const pretas = melodia.filter(nota => nota.n.includes('#')).length / melodia.length;
        return melodia.length / tempo + 2 * velozes / melodia.length +
            .18 * teclas.size + .06 * (Math.max(...alturas) - Math.min(...alturas)) + 2 * salto + pretas;
    }

    function preparar(musica, indice) {
        const segundosPorBatida = 60 / musica.bpm;
        const notas = linhaDoTempo(musica.melodia);
        const inicio = notas[0].t;
        const limite = inicio + 8 * (musica.compasso || 4);
        const frase = notas.filter(item => item.t < limite);
        const fim = Math.min(limite, frase.at(-1).t + frase.at(-1).d);
        const recortar = trilha => trilha.filter(item => item.t < fim && item.t + item.d > inicio)
            .map(item => ({
                ...item,
                t: Math.max(item.t, inicio) - inicio,
                d: Math.min(item.t + item.d, fim) - Math.max(item.t, inicio)
            }));
        const trecho = {
            ...musica,
            duracao: (fim - inicio) * segundosPorBatida,
            melodia: recortar(frase),
            harmonia: recortar(linhaDoTempo(musica.harmonia || []))
        };
        // A abertura pesa mais por ser o trecho jogado. A peça inteira ajuda a ordenar as mais exigentes.
        const peso = .8 * medir(frase, segundosPorBatida) + .2 * medir(notas, segundosPorBatida);
        return { indice, id: musica.titulo, nome: musica.titulo.replace(/ \(Completa\)$/, ''), trecho, peso };
    }

    function montar(catalogo) {
        const ordenadas = catalogo.map(preparar).sort((a, b) => a.peso - b.peso || a.indice - b.indice);
        const trilhas = Object.fromEntries(niveis.map(nivel => [nivel, []]));
        ordenadas.forEach((fase, i) => {
            const nivel = niveis[Math.floor(i * niveis.length / ordenadas.length)];
            trilhas[nivel].push({
                ...fase,
                nivel,
                meta: 'Toque o trecho até o fim',
                velocidade: { amador: 'toque', moderado: .5, avancado: .75 }[nivel]
            });
        });
        return trilhas;
    }

    return { montar };
})();
