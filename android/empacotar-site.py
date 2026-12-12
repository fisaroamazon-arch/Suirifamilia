"""Copia os arquivos que o aplicativo carrega localmente durante a execução."""
from pathlib import Path
from shutil import copyfile
import sys


android = Path(__file__).resolve().parent
raiz = android.parent
destino = Path(sys.argv[1]) / 'site'
paginas = ('index.html', 'jogos.html', 'arte.html', 'homem.html', 'mulher.html', 'manifest.json')
extensoes = {'.js', '.css', '.json', '.png', '.jpg', '.jpeg', '.webp', '.svg', '.ico',
             '.gif', '.mp3', '.mp4', '.ogg', '.wav', '.webm', '.woff', '.woff2', '.ttf', '.txt'}
diretorios_de_origem = (Path('assets/images/animated'), Path('assets/audio/piano/fonte'))


def copiar(origem, relativo):
    arquivo = destino / relativo
    arquivo.parent.mkdir(parents=True, exist_ok=True)
    copyfile(origem, arquivo)


for nome in paginas:
    copiar(raiz / nome, nome)

for pasta in ('assets', 'src', 'styles', 'vendor'):
    for arquivo in (raiz / pasta).rglob('*'):
        relativo = arquivo.relative_to(raiz)
        if arquivo.suffix.lower() not in extensoes or not arquivo.is_file() or arquivo.is_symlink():
            continue
        if any(parte.startswith('.') for parte in relativo.parts):
            continue
        if any(relativo.is_relative_to(p) for p in diretorios_de_origem):
            continue
        copiar(arquivo, relativo)

for arquivo in (android / 'site-local').iterdir():
    if arquivo.is_file():
        copiar(arquivo, arquivo.name)
