#!/usr/bin/env python3
import sys
from pathlib import Path
from PIL import Image
from rembg import remove, new_session

ROOT = Path(__file__).resolve().parent.parent
ENHANCED = ROOT / 'Assets' / '_enhanced'

session = new_session('isnet-general-use')
ok = falha = 0

for arquivo in sorted(ENHANCED.iterdir()):
    if arquivo.suffix.lower() not in ('.png', '.jpg', '.jpeg', '.webp'):
        continue
    saida = ENHANCED / (arquivo.stem + '-sem-fundo.png')
    try:
        img = Image.open(arquivo).convert('RGBA')
        resultado = remove(img, session=session, post_process_mask=True)
        resultado.save(saida, optimize=True)
        print(f'OK  {arquivo.name} -> {saida.name}')
        ok += 1
    except Exception as e:
        print(f'ERRO {arquivo.name}: {e}')
        falha += 1

print(f'\nConcluído: {ok} sucesso | {falha} falha')