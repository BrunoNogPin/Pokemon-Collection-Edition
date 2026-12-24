#!/usr/bin/env python3
"""Etapa de enhance dos assets (antes do standardize).

Pipeline: Assets/_incoming → [enhance] → Assets/_enhanced → [standardize] → Assets/_standard → [sync] → public/assets.

Implementa "Remoção de fundo e Upscaling.md" com melhorias:
- rembg (isnet-general-use) só em logo/mascote/treinador SEM transparência real;
- Real-ESRGAN (ncnn/Vulkan) só nas fontes abaixo do alvo do ASSETS_GUIDE.md;
- fundos (bg-*) nunca passam por rembg nem upscale;
- cache por SHA-256 (reprocessa só o que mudou) + manifesto JSON com antes/depois.

Uso: python scripts/enhance-assets.py [--force] [--matting]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import sys
import time
from pathlib import Path

from PIL import Image

# Console Windows (cp1252) não tem →/✔; força UTF-8 para o log não quebrar.
sys.stdout.reconfigure(encoding='utf-8', errors='replace')

ROOT = Path(__file__).resolve().parent.parent
INCOMING = ROOT / 'Assets' / '_incoming'
ENHANCED = ROOT / 'Assets' / '_enhanced'
EXE = ROOT / 'tools' / 'realesrgan' / 'realesrgan-ncnn-vulkan.exe'
MANIFEST = ENHANCED / 'enhance-manifest.json'
PIPELINE_VERSION = 2  # bump invalida o cache

FORMATS = ('.png', '.jpg', '.jpeg', '.webp')

# Alvos do ASSETS_GUIDE.md (eixo, pixels).
TARGETS = {'logo': ('width', 1000), 'mascot': ('height', 800), 'trainer': ('height', 700)}

TRAINER_PREFIXES = ('brendan', 'gold', 'hilbert', 'lucas', 'elio', 'florian', 'sword', 'x trainer')


def classify(name: str) -> str:
    """Espelha a classificação de scripts/standardize-assets.mjs."""
    n = name.lower()
    if 'logo' in n or 'version' in n or 'pok%3fmon_' in n or 'pokemon_' in n or 'pokémon_' in n or 'hgss_logo' in n:
        return 'logo'
    if n.startswith('bg-') or 'background' in n or 'fundo' in n:
        return 'background'
    if 'trainer' in n or any(n.startswith(t) for t in TRAINER_PREFIXES):
        return 'trainer'
    return 'mascot'


def sha256_of(path: Path) -> str:
    h = hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def has_real_alpha(img: Image.Image) -> bool:
    """True se existe pelo menos um pixel com alfa < 250 (transparência de verdade)."""
    if img.mode != 'RGBA':
        img = img.convert('RGBA')
    return img.getchannel('A').getextrema()[0] < 250


_session = None


def get_session():
    """Sessão do rembg (modelo isnet-general-use; baixa ~176MB no primeiro uso)."""
    global _session
    if _session is None:
        from rembg import new_session
        print('  rembg: carregando modelo isnet-general-use (1º uso baixa o modelo)...')
        _session = new_session('isnet-general-use')
    return _session


def run_esrgan(src: Path, dst: Path) -> None:
    """Real-ESRGAN x4 via ncnn/Vulkan. Usa GPU 0; se falhar, tenta sem GPU fixa."""
    for args in (
        [str(EXE), '-i', str(src), '-o', str(dst), '-n', 'realesrgan-x4plus', '-s', '4', '-f', 'png', '-g', '0'],
        [str(EXE), '-i', str(src), '-o', str(dst), '-n', 'realesrgan-x4plus', '-s', '4', '-f', 'png'],
    ):
        proc = subprocess.run(args, capture_output=True, text=True)
        if proc.returncode == 0 and dst.exists():
            return
        err = (proc.stderr or proc.stdout or '').strip().splitlines()[-1:] or ['sem saída']
        print(f'  esrgan: tentativa falhou ({err[0]}); tentando alternativa...')
    raise RuntimeError(f'Real-ESRGAN falhou para {src.name}')


def fit_axis(img: Image.Image, axis: str, size: int) -> Image.Image:
    """Redimensiona LANCZOS para o alvo exato no eixo indicado (mantém proporção)."""
    current = img.width if axis == 'width' else img.height
    if current == size:
        return img
    ratio = size / current
    return img.resize((max(1, round(img.width * ratio)), max(1, round(img.height * ratio))), Image.LANCZOS)


def load_manifest() -> dict:
    if MANIFEST.exists():
        try:
            return json.loads(MANIFEST.read_text(encoding='utf8'))
        except json.JSONDecodeError:
            return {}
    return {}


def main() -> int:
    parser = argparse.ArgumentParser(description='Remoção de fundo (rembg) + upscale (Real-ESRGAN).')
    parser.add_argument('--force', action='store_true', help='ignora cache e reprocessa tudo')
    parser.add_argument('--matting', action='store_true', help='alpha matting no rembg (bordas suaves, mais lento)')
    args = parser.parse_args()

    if not INCOMING.exists():
        print('Assets/_incoming/ não existe — nada a fazer.')
        return 0

    files = sorted(f for f in INCOMING.iterdir() if f.suffix.lower() in FORMATS and not f.name.startswith('.'))
    if not files:
        print('Assets/_incoming/ vazio — nada a fazer.')
        return 0

    if not EXE.exists():
        print(f'ERRO: Real-ESRGAN não encontrado em {EXE}.')
        print('Baixe realesrgan-ncnn-vulkan-20220424-windows.zip (release v0.2.5.0) e extraia em tools/realesrgan/.')
        return 1

    ENHANCED.mkdir(parents=True, exist_ok=True)
    manifest = load_manifest()
    if args.force:
        manifest = {}
    stats = {'rembg': 0, 'esrgan': 0, 'cache': 0, 'pulado': 0, 'ok': 0}

    for path in files:
        kind = classify(path.name)
        digest = sha256_of(path)
        out = ENHANCED / f'{path.stem}.png'
        entry = manifest.get(path.name)

        # "skip": autor pediu para usar o original sem enhance (ex.: Eevee/Pikachu Let's Go).
        if entry and entry.get('skip'):
            stats['ok'] += 1
            print(f'= {path.name} → marcado como fornecido (skip) — usa o original')
            continue

        if kind == 'background':
            stats['pulado'] += 1
            print(f'= {path.name} → fundo, sem enhance (vai direto ao standardize)')
            continue

        if entry and entry.get('sha256') == digest and entry.get('version') == PIPELINE_VERSION and out.exists():
            stats['cache'] += 1
            print(f'= {path.name} → cache válido ({", ".join(entry["actions"]) or "sem ação"})')
            continue

        img = Image.open(path).convert('RGBA')  # P-mode (paleta) perde o alfa no esrgan; força RGBA antes.
        axis, target = TARGETS[kind]
        current = img.width if axis == 'width' else img.height
        actions: list[str] = []

        needs_alpha = not has_real_alpha(img)
        needs_upscale = current < target

        if not needs_alpha and not needs_upscale:
            manifest[path.name] = {'sha256': digest, 'version': PIPELINE_VERSION, 'actions': [], 'note': 'já no padrão'}
            stats['ok'] += 1
            print(f'= {path.name} já está no padrão (alpha + {target}px) — sem ação')
            continue

        t0 = time.time()

        if needs_alpha:
            from rembg import remove
            print(f'~ {path.name} → rembg ({img.width}x{img.height}, {kind})...', end='', flush=True)
            img = remove(img.convert('RGBA'), session=get_session(), alpha_matting=args.matting, post_process_mask=True)
            actions.append('rembg')

        if needs_upscale:
            print(f'{"" if not actions else " "}{path.name} → esrgan x4 (alvo {target}px {axis})...', end='', flush=True)
            tmp_in = ENHANCED / '.tmp-in.png'
            tmp_out = ENHANCED / '.tmp-out.png'
            img.save(tmp_in)
            run_esrgan(tmp_in, tmp_out)
            img = Image.open(tmp_out).convert('RGBA')
            tmp_in.unlink(missing_ok=True)
            tmp_out.unlink(missing_ok=True)
            actions.append('esrgan-x4')
            img = fit_axis(img, axis, target)

        img.save(out, optimize=True)
        elapsed = time.time() - t0
        manifest[path.name] = {
            'sha256': digest,
            'version': PIPELINE_VERSION,
            'actions': actions,
            'before': f'{current}px',
            'after': f'{img.width}x{img.height}',
            'seconds': round(elapsed, 1),
        }
        if 'rembg' in actions:
            stats['rembg'] += 1
        if 'esrgan-x4' in actions:
            stats['esrgan'] += 1
        print(f' ✔ {img.width}x{img.height} em {elapsed:.1f}s')

    MANIFEST.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding='utf8')
    print(
        f"\nEnhance: {stats['rembg']} rembg | {stats['esrgan']} upscale | {stats['cache']} cache | "
        f"{stats['ok']} já ok | {stats['pulado']} fundos pulados."
    )
    print('Próximo passo: npm run assets:standardize')
    return 0


if __name__ == '__main__':
    sys.exit(main())
