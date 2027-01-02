const assert=require('node:assert/strict'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
for(const p of ['index.html','homem.html','mulher.html','sw.js']){
 const s=read(p);
 assert(!/modal-apoio-semanal|btn-doacao-familia/.test(s),p);
 if(p!=='mulher.html')assert(!/data-med-open|bloco-corpo-radar-retratil/.test(s),p);
}
const ciclo=read('src/features/women/ciclo.js'),mulher=read('src/features/women/view-and-state.js'),homem=read('src/features/men/espaco-masculino.js');
assert(homem.includes('salvarRadarIntimoCompleto') && homem.includes('range-libido'));
assert(!homem.includes('espaco_masc_radar'));
assert(!/espaco_fem_radar|espaco_mulher_radar/.test(read('src/features/women/radar.js')));
for(const file of ['index.html','homem.html','mulher.html','src/ui/atualizacao-v72.js','styles/atualizacao-v72.css','styles/ajustes-v76.css']){
 assert.doesNotMatch(read(file),/apoio-semanal|doacao-familia|abrirModalApoioPix|data-med-open|medicamentos.js/);
}
const ctx={window:{}};
require('node:vm').runInNewContext(read('src/data/dicas-e-curadoria.js'),ctx);
for(const arr of [ctx.window.AcervoArsenalPratico,ctx.window.AcervoDinamicaADois])assert.equal(new Set(arr).size,104);
assert(!/Improvável engravidar|Infértil \/ Baixa|PICO MÁXIMO|Pouco propenso/.test(ciclo+mulher));
assert(mulher.includes('modal-registro-ciclo-mulher') && mulher.includes('aro-ciclo'));
assert(ciclo.includes('Fase Menstrual')&&ciclo.includes('suiri_ciclo_consentimento_v27'));
assert(!ciclo.includes('suiri_ciclo_consentimento_destinatario'));
const manifest=read('android/app/src/main/AndroidManifest.xml');
assert(!/SCHEDULE_EXACT_ALARM|USE_EXACT_ALARM/.test(manifest));
assert(!manifest.includes('.MedicamentosAlarm" android:exported="false"'));
assert(read('android/app/build.gradle').includes('versionCode 31'));
const main=read('android/app/src/main/kotlin/br/com/suirifamilia/app/MainActivity.kt');
assert(!main.includes('sync-medicamentos')&&main.includes('interfaceLocal('));
assert(!fs.existsSync('android/app/src/main/java/br/com/suirifamilia/app/MedicamentosAlarm.java'));
assert(!fs.existsSync('android/app/src/main/kotlin/br/com/suirifamilia/app/MedicamentosAlarm.kt'));
console.log('Play 29: sem alarmes de medicamentos, consentimento e escopo verificados.');
