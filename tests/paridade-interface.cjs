/* node tests/paridade-interface.cjs ../outra-versao */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
assert(process.argv[2],'Informe o diretório da outra versão');
const roots=[path.resolve(__dirname,'..'),path.resolve(process.argv[2])];
assert.notEqual(...roots);
const read=(root,name)=>fs.readFileSync(path.join(root,name));
const shared=[
 'src/ui/rotina.js','styles/rotina.css','styles/temas-familia.css','styles/ajustes-v76.css',
 'src/core/navigation.js','src/core/swipe.js','src/features/missions/missoes.js',
 'src/features/personal/meu-espaco.js','src/features/agenda/calendario.js','src/features/family/membros.js',
 'src/features/personal/jornada.js','src/features/personal/jornada-metricas.js',
 'src/features/personal/jornada-familia.js','styles/jornada.css','src/ui/atualizacao-v72.js',
 'src/ui/visual-v73.js','src/features/help/tour-roteiro.js','src/features/personal/medicamentos.js',
 'styles/medicamentos.css','tests/ux-mobile.cjs','tests/jornada-mobile.cjs'
];
for(const file of shared){
 const [web,app]=roots.map(root=>read(root,file));
 assert(web.equals(app),'Versões diferentes em '+file);
 if(file==='src/ui/rotina.js'||file==='styles/rotina.css'){
  const ref=file+'?v='+createHash('sha256').update(web).digest('hex').slice(0,12);
  for(const root of roots)for(const page of ['index.html','homem.html','mulher.html'])
   assert(read(root,page).includes(ref),root+'/'+page+' precisa carregar '+ref);
 }
}
console.log(shared.length+' arquivos compartilhados idênticos e referências de rotina atualizadas.');
