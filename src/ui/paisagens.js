/* Ilustrações vetoriais locais. Os grupos animados são independentes do texto e dos alvos de toque. */
(() => {
    'use strict';
    const estrela = '<path d="M0-4Q.4-.4 3 0Q.4.4 0 4Q-.4.4-3 0Q-.4-.4 0-4Z"/>';
    const estrelas = `<g fill="#fff9d7">
        <g class="sf-cintilar">
            <path d="M28 12h.2M318 10h.2M150 6h.2M193 31h.2M278 42h.2M82 23h.2M256 21h.2M54 6h.2M206 9h.2M333 33h.2" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>
            <g transform="translate(66 15)">${estrela}</g><g transform="translate(288 14)">${estrela}</g>
        </g>
        <g transform="translate(175 17) scale(.8)">${estrela}</g>
        <g transform="translate(233 8) scale(.6)">${estrela}</g>
        <g transform="translate(95 7) scale(.65)">${estrela}</g>
    </g>`;
    const astro = `<circle r="29" fill="#ffe9b1" opacity=".12"/><circle r="22" fill="#fff2c0" opacity=".24"/>
        <circle class="sf-dia" r="16" fill="#fffbe2"/>
        <path class="sf-noite" d="M5-15A16 16 0 1 0 15 4 14 14 0 0 1 5-15" fill="#fff4d1"/>`;

    function casinha(x,y,tamanho,cor) {
        return `<g transform="translate(${x} ${y}) scale(${tamanho})">
            <path fill="${cor}" d="M0 0v-7l5-5 5 5v7Z"/><path fill="#784855" opacity=".34" d="M10 0v-7h7v7"/>
            <path fill="#cc5341" d="M-2-6 5-13h8l6 7H9l-4-5-5 5Z"/>
            <path fill="var(--sf-janela)" d="M4 0v-5h2.5v5M12-2v-3h2v3"/>
        </g>`;
    }

    const lagoa = `
        <g class="sf-noite">${estrelas}</g>
        <g transform="translate(135 34)">${astro}</g>
        <g class="sf-brisa" fill="var(--sf-nuvem)">
            <path d="M-10 29h105q-4-4-16-4-4-7-19-6-9-13-28-7-8 2-12 9-19-3-30 8"/>
            <path d="M223 23h150V6q-31-5-48 8-9-4-20 2-15-21-41-5-7 5-9 7-22-1-32 5M104 37h43q-3-3-13-3-5-5-12 0-12-1-18 3"/>
        </g>
        <path d="M0 29q21 3 45 6c18 0 35-7 51-2s26 15 46 14 35-18 52-15 33 8 45 4S309 4 360 17v43H0" fill="var(--sf-longe)"/>
        <path d="M0 12C40 9 41 29 75 34c32 5 27 14 63 17 37 3 61-12 91-11s52-28 89-25l42 5v39H0" fill="var(--sf-morro)"/>
        <path d="M0 21q16-1 22 4l5-1 3 3q12 0 24 8l10 2 4 4q18 2 34 14H0M182 55q21-1 39-7c20-8 30-2 56-10 39-12 50-30 83-30v49" fill="var(--sf-mata)"/>
        <g transform="translate(23 51)">
            <path fill="#f7e8b3" d="M-4 0v-17h7v3h4l6 7v7"/>
            <path fill="#e37143" d="M-5-16-1-27 4-16M3-14h7l5 7H9Z"/>
            <path stroke="#183951" d="M-1-26v-4m-2 2h4"/>
            <path fill="var(--sf-janela)" d="M-2 0v-7h3v7m-3-11v-3h2v3"/>
        </g>
        ${casinha(3,52,.88,'#ffeab2')}${casinha(37,52,.87,'#ffe899')}${casinha(51,53,.66,'#ffcdb4')}${casinha(67,54,.78,'#fff6df')}
        <path d="M0 50c29-3 41 1 57 1l35 2 14 4H0M254 54q22-4 36-11t21-5q24-17 49-18v39" fill="var(--sf-orla)"/>
        <path fill="url(#agua)" d="M0 55h360v35H0Z"/>
        <path fill="var(--sf-mata)" opacity=".49" d="m0 55 97 1-56 3 11 2L0 69m360-14H247l75 4-21 2 59 8"/>
        <g class="sf-reflexo" fill="var(--sf-luz)">
            <path d="M117 55h39l-35 2 25 1-10 2 15 1h-38l17-2-7-1 6-1M118 64h44l-36 2zm-1 4 26-1 15 2Zm11 5 32-2-5 2h-13l-5 2h-25zm-27 7 46-2 13 2zm36 6 8-3 24 2Z"/>
        </g>
        <g stroke="var(--sf-luz)" fill="none" stroke-linecap="round">
            <path d="M64 62h22m-65 8h27m8 8h25m7 0h8m72-18h12m32 1h16m21 2h33m-15 7h41m-85 5h36m-71 8h14m-91-22h-8m132 19h37" opacity=".6"/>
            <path d="M171 67h19m-92 3h11m99 8h10m-37-5h-8m-98 0h9" stroke-width="1.7"/>
        </g>
        <g transform="translate(201 66)">
            <g class="sf-veleiro">
                <path d="m-23-3 46-1-7 6h-32Z" fill="#102f45"/>
                <path d="M-19-2h37l-3 2h-30" fill="#e26b3a"/>
                <path stroke="#2b4255" stroke-width="1.2" d="M0-3v-40"/>
                <path d="M-2-40Q-7-20-20-7l18 1" fill="#fff5d6"/>
                <path d="M2-37Q15-24 20-7L2-6" fill="#ff8051"/>
                <path d="M2-37Q7-25 7-6l-5 .2M-2-40Q-7-20-20-7l7 .5" fill="#ffa86c"/>
                <path d="M0-42v5l-10-3Z" fill="#fa4e44"/>
            </g>
            <path d="M-18 4h34L3 7h9l-21 3 5-3-10-1" class="sf-reflexo" fill="#16374a" opacity=".48"/>
        </g>
        <g class="sf-gaivotas" fill="none" stroke="var(--sf-ave)" stroke-width="1.6" stroke-linecap="round">
            <path d="M78 16q4-1 7 3 2-6 7-6m-1 10q3-1 5 2 2-4 5-4m122-8q3 0 5 3 3-5 7-4"/>
        </g>
        <path fill="var(--sf-orla)" d="M0 64q10-3 13 1 12-6 20 5 10-2 13 5l39 13H0M360 53q-20 2-22 10-15-2-20 6-12-2-22 9l-41 10h105"/>
        <path d="M0 80q15-8 40 0t33 8H0M360 73l-54 15h54" fill="#0b2938" opacity=".49"/>`;

    // A inclinação e o tamanho variam de flor para flor.
    function flor(x,y,escala,angulo,cor) {
        return `<g transform="translate(${x} ${y}) scale(${escala}) rotate(${angulo})">
            <path d="M0 1Q-6 18 1 40" fill="none" stroke="var(--sf-folha)" stroke-width="1.8"/>
            <path d="M-2 30q17-7 16-20Q1 12-2 30m0-8q-10-1-11-13 9 3 11 13" fill="var(--sf-folha)"/>
            <g fill="${cor}">${[0,61,129,183,241,298].map(r=>`<path transform="rotate(${r})" d="M0 0C-15-8-6-18 0-14 6-19 14-9 0 0Z"/>`).join('')}</g>
            <circle r="5.2" fill="#f8a23b"/><circle r="3.5" fill="#ffda65"/>
            <path stroke="#ca5d29" stroke-width="1.2" stroke-linecap="round" d="M-1 0h.1M2-1h.1M1 2h.1"/>
        </g>`;
    }
    const jardim = `
        <g class="sf-noite">${estrelas}</g>
        <g transform="translate(241 25)">${astro}</g>
        <g fill="var(--sf-nuvem)" class="sf-brisa">
            <path d="M0 25h135q-3-6-27-5Q95 2 76 14q-12-7-17-3Q38-7 10 13L0 17ZM213 32h150V11q-14-7-31 3-25-13-48 8-18-3-22 6-40-1-49 4Z"/>
        </g>
        <path d="M0 15Q35 11 91 37c48 23 75-7 112 1s56 5 89-7q42-19 68-14v71H0" fill="var(--sf-longe)"/>
        <path d="M0 28c57-1 93 21 134 20s61-3 101 4 88-25 125-25v61H0" fill="var(--sf-morro)"/>
        <path d="M360 39C281 29 230 65 190 69c-55 4-113-17-190-17v36h360" fill="var(--sf-mata)"/>
        <path d="M0 34q98 0 176 28t184 7v19H0" fill="var(--sf-campo)"/>
        <path d="M0 36q35-6 49 14 23 1 30 12 17-3 29 8 29-4 60 18H0m360-61q-45 1-70 26-29-3-46 19-27-3-39 16h155" fill="var(--sf-orla)"/>
        <g fill="var(--sf-folha)">
            <path d="M31 70Q37 28 9 9 6 40 31 70M13 57Q3 20-10 31v21m51 12Q67 40 55 17 36 31 41 64M324 56q-4-38 20-48 3 26-20 48m-14 9q-24-22-14-44 20 10 14 44M69 77q7-28 36-33-9 24-36 33m190-4q-27 8-39-10 19-5 39 10"/>
        </g>
        <g fill="#ffdf85">${[[6,18],[50,36],[68,55],[119,66],[134,55],[181,74],[213,51],[265,48],[300,18],[322,26],[341,35],[202,67],[167,65]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="1.65"/>`).join('')}</g>
        ${flor(14,56,1.25,-18,'#ffac76')}${flor(71,38,.71,19,'#fff4cf')}${flor(317,35,.76,-16,'#ff8a80')}
        ${flor(352,50,1.3,15,'#ffcc5f')}${flor(259,64,.83,-25,'#ffc2ae')}
        <g class="sf-ramo">
            ${flor(42,56,1.03,-8,'#ff6c75')}${flor(88,74,.83,22,'#ffbb45')}${flor(288,57,1.12,17,'#fff8de')}
        </g>
        <path d="M0 68q14-2 38 7 18-8 28 0 28 1 47 13H0M360 65q-19-4-30 9-33-14-63 11-12-6-32 3h125" fill="var(--sf-orla)"/>
        ${flor(7,82,.8,-5,'#fff7db')}${flor(54,82,.62,-34,'#ffdc8e')}${flor(128,78,.45,-15,'#fff7db')}${flor(240,84,.51,12,'#ffbc36')}${flor(313,75,1.02,11,'#ff7585')}
        <g fill="#ff777c" class="sf-petalas"><path d="M107 27q7-5 11 2-7 3-11-2m90 10q1-7 8-8-1 8-8 8M51 14q5-7 11-3-4 6-11 3M241 40q6 0 10 7-7 1-10-7"/></g>
        <g class="sf-cintilar" fill="#fffbd3">
            <g transform="translate(111 43)">${estrela}</g><g transform="translate(200 19)">${estrela}</g>
            <g transform="translate(269 32)">${estrela}</g><g transform="translate(223 60)">${estrela}</g>
        </g>
        <g transform="translate(161 32) rotate(-16)">
            <g class="sf-borboleta">
                <g class="sf-asas">${[1,-1].map(d=>`<g transform="scale(${d} 1)">
                    <path d="M0 2C9-21 28-16 14-2Q11 1 9 1C19 10 5 19 0 2Z" fill="#54294e"/>
                    <path d="M2 0Q14-18 16-11 14-2 2 0M2 2Q12 0 10 7 7 13 2 2" fill="#ff834f"/>
                    <circle cx="14" cy="-9" r="2" fill="#ffe38f"/></g>`).join('')}</g>
                <path stroke="#54294e" stroke-linecap="round" fill="none" d="M0 7V0q0-6-4-9M0 0q0-6 4-9"/>
            </g>
        </g>`;

    const orbita = `
        <defs>
            <linearGradient id="planeta" x2=".65" y2="1">
                <stop stop-color="#ffe69a"/><stop offset=".34" stop-color="#ffac85"/>
                <stop offset=".73" stop-color="#e96594"/><stop offset="1" stop-color="#8642b3"/>
            </linearGradient>
            <linearGradient id="lua" x2=".68" y2="1">
                <stop stop-color="#bffffa"/><stop offset=".5" stop-color="#60d9e6"/><stop offset="1" stop-color="#4766c5"/>
            </linearGradient>
        </defs>
        <path fill="var(--sf-longe)" opacity=".48" d="M-3 88C61 28 93 55 155 18q25-15 63-18H360v22c-99-20-175 24-203 36S14 64 3 88Z"/>
        <path fill="none" d="M21 82C65 28 202 8 300 11m-198 92C158 47 350 1 376 28" stroke="var(--sf-anel)" stroke-width=".8" opacity=".6"/>
        ${estrelas}
        <g fill="var(--sf-anel)">
            <g transform="translate(55 29) scale(1.6)">${estrela}</g>
            <g transform="translate(144 51) scale(1.4)">${estrela}</g>
            <g transform="translate(266 22) scale(1.2)">${estrela}</g>
            <g transform="translate(319 27)">${estrela}</g>
        </g>
        <g class="sf-cometa" fill="#ffface"><path d="m145 6-31 16-4 4 6-1Z"/><circle cx="112" cy="24" r="2.3"/></g>
        <g class="sf-lua">
            <circle cx="86" cy="46" r="15" fill="url(#lua)"/>
            <path d="M77 37q-9 12 4 20M75 40q3-6 11-7" fill="none" stroke="#dcffff" stroke-width="1.2" opacity=".8"/>
            <path d="M79 59q16 1 19-18 7 11-9 19" fill="#5056ac" opacity=".56"/>
        </g>
        <g transform="translate(205 42) rotate(-18)">
          <g class="sf-planeta">
            <circle r="40" fill="#f4b8ff" opacity=".16"/><circle r="34" fill="#fffce6" opacity=".15"/>
            <ellipse rx="55" ry="11.5" fill="none" stroke="var(--sf-anel)" stroke-width="4.5"/>
            <circle r="27" fill="url(#planeta)"/>
            <path d="M-23-14q22 6 46 0-5-9-15-12-17 5-24 4" fill="#ffebaf" opacity=".55"/>
            <path d="M-26-8q27 6 52 0M-26-4q26 6 52 0" stroke="#ffd4af" fill="none" stroke-width="1.6" opacity=".8"/>
            <path d="M-21 17q20 3 42 0-3 4-6 5-17 3-30 0Z" fill="#942e94" opacity=".39"/>
            <path d="M-55 0a55 11.5 0 0 0 110 0" fill="none" stroke="var(--sf-anel)" stroke-width="4.5"/>
            <path d="M-59-2a59 15.5 0 1 0 118 0" fill="none" stroke="#ffedcf" opacity=".85"/>
          </g>
        </g>
        <g class="sf-satelite"><circle cx="291" cy="33" r="7" fill="#ffcc70"/><path d="M284 33a7 7 0 0 0 14 0q-8 5-14 0" fill="#f68864"/></g>
        <path fill="var(--sf-morro)" d="M0 33q15-1 21 11 19-2 26 15 20-6 32 9 24-7 40 9 31-12 46 4 34-9 65-1 31-16 48-13 4-15 29-11 12-16 29-9 4-14 24-17v60H0Z"/>
        <path fill="var(--sf-mata)" d="M0 56Q10 51 23 66q30-11 41 13 31-11 53 8h78q10-10 51-10 13-10 43-7 24-25 43-9 8-19 28-12v41H0"/>
        <path fill="var(--sf-orla)" d="M0 66q15 0 22 11Q45 61 70 88H0m360-26q-18-4-24 10-19-6-39 16h63Z"/>`;

    const cenas = { lagoa, jardim, orbita };
    function criar(nome, indice) {
        // Cada cópia tem seus próprios gradientes, mesmo quando o login está oculto.
        const svg = `<svg aria-hidden="true" focusable="false" viewBox="0 0 360 88" xmlns="http://www.w3.org/2000/svg">
            <defs>
                <linearGradient id="ceu" x2="0" y2="1"><stop stop-color="var(--sf-ceu)"/><stop offset=".63" stop-color="var(--sf-horizonte)"/></linearGradient>
                <linearGradient id="agua" x2="0" y2="1"><stop stop-color="var(--sf-agua)"/><stop offset="1" stop-color="var(--sf-onda)"/></linearGradient>
            </defs>
            <path fill="url(#ceu)" d="M0 0h360v88H0z"/>${cenas[nome]}</svg>`;
        return svg.replaceAll('id="', 'id="sf-' + indice + '-').replaceAll('url(#', 'url(#sf-' + indice + '-');
    }

    Suiri.theme.desenharPaisagens = nome => {
        if (!Object.hasOwn(cenas, nome)) return;
        document.querySelectorAll('[data-cenario]').forEach((alvo, indice) => {
            if (alvo.dataset.cenario === nome) return;
            alvo.innerHTML = criar(nome, indice);
            alvo.dataset.cenario = nome;
        });
    };
    Suiri.theme.apply();
    // A WebView pode voltar do segundo plano sem emitir uma nova interseção.
    function atualizarCenas(){
        document.querySelectorAll('[data-cenario]').forEach(el=>{
            const r=el.getBoundingClientRect();
            el.classList.toggle('sf-fora-da-tela',document.hidden||r.bottom<0||r.top>innerHeight);
        });
    }
    if ('IntersectionObserver' in window) {
        const observador=new IntersectionObserver(atualizarCenas);
        document.querySelectorAll('[data-cenario]').forEach(el=>observador.observe(el));
    }
    for(const evento of ['pageshow','focus','resize'])window.addEventListener(evento,atualizarCenas);
    for(const evento of ['visibilitychange','suiri:session-ready'])document.addEventListener(evento,atualizarCenas);
})();
