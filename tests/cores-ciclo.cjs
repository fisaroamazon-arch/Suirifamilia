const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {ciclo}=require('../src/ui/painel-dia.js');
const html={dataset:{}},elements={'cores-ciclo':{},'seguir-ciclo':{},'legenda-cor':{}};
const memory=new Map();
const window={addEventListener(){},usuarioAtual:{id:'a'},perfilAtual:{id:'a',genero:'feminino'},
 Suiri:{today:()=> '2026-12-30',storage:{getItem:k=>memory.get(window.perfilAtual.id+k),setItem:(k,v)=>memory.set(window.perfilAtual.id+k,v)}}};
vm.runInNewContext(fs.readFileSync('src/ui/cores-ciclo.js','utf8'),{window,document:{documentElement:html,getElementById:id=>elements[id],addEventListener(){}},setInterval(){}});
const apply=window.coresDoCiclo;
apply('menstrual');assert.equal(html.dataset.estacao,undefined);
const toggle=elements['seguir-ciclo'];toggle.checked=true;toggle.onchange();
for(const [day,expected] of [[1,'menstrual'],[5,'menstrual'],[6,'folicular'],[10,'ovulatoria'],[16,'lutea'],[29,undefined]]){
 const c=ciclo('2026-12-'+String(day).padStart(2,'0'),[{data_inicio:'2026-12-01'}],28);
 apply(c.fase);assert.equal(html.dataset.estacao,expected);
}
apply(null);assert.equal(html.dataset.estacao,undefined);
window.perfilAtual.id=window.usuarioAtual.id='b';apply('lutea');assert(!toggle.checked);
window.perfilAtual.id=window.usuarioAtual.id='a';apply('lutea');assert(toggle.checked);
window.modoKidsAtivo=true;apply('lutea');assert.equal(html.dataset.estacao,undefined);
for(const file of ['index.html','mulher.html','src/core/session.js','src/ui/rotina.js','src/ui/painel-dia.js','src/features/agenda/calendario.js']){
 assert.doesNotMatch(fs.readFileSync(file,'utf8'),/medicamentos|anticoncepcional|data-med-open|doses-painel/i);
}
