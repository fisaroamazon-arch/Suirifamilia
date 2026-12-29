const assert=require('node:assert/strict'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
for(const p of ['index.html','homem.html','mulher.html','sw.js']){
 const s=read(p);
 assert(!/data-med-open|medicamentos-agenda\.js|medicamentos\.js|medicamentos\.css|modal-apoio-semanal|btn-doacao-familia/.test(s),p);
}
const ciclo=read('src/features/women/ciclo.js'),mulher=read('src/features/women/view-and-state.js'),homem=read('src/features/men/espaco-masculino.js');
assert(!/badge-bio-fertilidade|badge-bio-libido|salvarRadarFeminilidadeCompleto|ultima_relacao/.test(mulher));
assert(!/salvarRadarIntimoCompleto|espaco_masc_radar|range-libido/.test(homem));
assert(!/Improvável engravidar|Infértil \/ Baixa|PICO MÁXIMO/.test(ciclo));
assert(mulher.includes('modal-registro-ciclo-mulher'));
assert(ciclo.includes('Fase Menstrual'));
const manifest=read('android/app/src/main/AndroidManifest.xml');
assert(!/SCHEDULE_EXACT_ALARM|RECEIVE_BOOT_COMPLETED|<receiver android:name="\.MedicamentosAlarm"/.test(manifest));
assert(read('android/app/build.gradle').includes('versionCode 25'));
assert(!/sync-medicamentos|medicamentos-permissoes|SuiriFamiliaMedicamentos/.test(read('android/app/src/main/java/br/com/suirifamilia/app/MainActivity.java')));
assert(!/setExact|notify\(|scheduleNext|static void replace/.test(read('android/app/src/main/java/br/com/suirifamilia/app/MedicamentosAlarm.java')));
console.log('Conformidade Play 25: recursos médicos e radares removidos; ciclo preservado.');
