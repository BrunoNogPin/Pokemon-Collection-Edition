import { useCallback } from 'react';
import type { Selection } from '../domain/catalog';
import type { AppSettings } from '../domain/settings';

export type CreditsScreenProps = {
  reducedMotion: boolean;
};

const credits = [
  {
    category: 'Emuladores',
    items: [
      {
        name: 'mGBA',
        url: 'https://github.com/mgba-emu/mgba',
        description: 'Emulador de Game Boy Advance (GBA). Código aberto, multiplataforma, foco em precisão e desempenho. Licença: MIT.',
        license: 'MIT',
      },
      {
        name: 'melonDS',
        url: 'https://github.com/melonDS-emu/melonDS',
        description: 'Emulador de Nintendo DS (NDS). Código aberto e multi-plataforma, desenvolvido como fork de DeSmuME.',
        license: 'GPL-2.0-or-later',
      },
      {
        name: 'Azahar',
        url: 'https://github.com/azahar-emu/azahar',
        description: 'Emulador de Nintendo 3DS (3DS) e DS. Código aberto, focado em compatibilidade e aceleração de hardware.',
        license: 'GPL-2.0-or-later',
      },
      {
        name: 'DuckStation',
        url: 'https://github.com/stenzek/duckstation',
        description: 'Emulador de PlayStation 1 (PS1). Código aberto, focado em precisão e performance, disponível para Windows, macOS e Linux.',
        license: 'GPL-3.0-or-later',
      },
      {
        name: 'PPSSPP',
        url: 'https://github.com/hrydgard/ppsspp',
        description: 'Emulador de PlayStation Portable (PSP). Código aberto, multiplataforma, com suporte a OpenGL, Vulkan e Metal.',
        license: 'GPL-2.0-or-later',
      },
      {
        name: 'RetroArch',
        url: 'https://github.com/libretro/RetroArch',
        description: 'Frontend multi-sistema do Libretro. Suporta centenas de cores, incluindo NES, SNES, Sega, Atari e muito mais. Código aberto.',
        license: 'GPL-3.0-or-later',
      },
      {
        name: 'Citra',
        url: 'https://github.com/citra-emu/citra',
        description: 'Emulador de Nintendo 3DS (3DS). Código aberto, focado em compatibilidade e desempenho, alternativa ao Azahar.',
        license: 'GPL-2.0-or-later',
      },
    ],
  },
  {
    category: 'Dependências e Ferramentas',
    items: [
      {
        name: 'React 19',
        url: 'https://github.com/facebook/react',
        description: 'Biblioteca de interface de usuário para construção de interfaces baseadas em componentes.',
        license: 'MIT',
      },
      {
        name: 'Vite',
        url: 'https://github.com/vitejs/vite',
        description: 'Ferramenta de build e servidor de desenvolvimento moderna para web.',
        license: 'MIT',
      },
      {
        name: 'Electron',
        url: 'https://github.com/electron/electron',
        description: 'Framework para construir aplicativos desktop com JavaScript, HTML e CSS.',
        license: 'MIT',
      },
      {
        name: 'TypeScript',
        url: 'https://github.com/microsoft/TypeScript',
        description: 'Superconjunto de JavaScript que adiciona tipagem estática.',
        license: 'Apache-2.0',
      },
      {
        name: 'Sharp',
        url: 'https://github.com/lovell/sharp',
        description: 'Biblioteca de processamento de imagens com alto desempenho, baseada em libvips.',
        license: 'MIT',
      },
      {
        name: 'Vitest',
        url: 'https://github.com/vitest-dev/vitest',
        description: 'Framework de teste unificado e rápido para Vite.',
        license: 'MIT',
      },
      {
        name: 'Playwright',
        url: 'https://github.com/microsoft/playwright',
        description: 'Ferramenta de automação de navegador para testes E2E.',
        license: 'Apache-2.0',
      },
    ],
  },
  {
    category: 'Prólogo',
    items: [
      {
        name: 'Greeter',
        url: 'https://github.com/greeter',
        description: 'Bem-vindo ao Pokemon Collection Launcher. Este projeto é de código aberto.',
        license: 'MIT',
      },
    ],
  },
];

export function CreditsScreen({ reducedMotion }: CreditsScreenProps) {
  return (
    <section className="credits" data-reduced-motion={reducedMotion}>
      <header>
        <h1 className="credits-title">Créditos</h1>
        <p className="credits-subtitle">Emuladores e ferramentas usados para montar este launcher</p>
      </header>

      <div className="credits-grid">
        {credits.map(section => (
          <div className="credits-section" key={section.category}>
            <h2>{section.category}</h2>
            <ul>
              {section.items.map(item => (
                <li key={item.name}>
                  <a href={item.url} target="_blank" rel="noopener noreferrer">
                    {item.name}
                  </a>
                  <p className="credits-description">{item.description}</p>
                  {item.license && <span className="credits-license">{item.license}</span>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <footer className="credits-footer">
        <p>Este aplicativo não contém nem distribui ROMs, BIOS ou chaves de ativação.</p>
        <p>Os emuladores são executados fora do aplicativo e são mantidos por seus respectivos projetos.</p>
        <p>Uso legítimo apenas daquilo que você já possui legalmente.</p>
      </footer>
    </section>
  );
}