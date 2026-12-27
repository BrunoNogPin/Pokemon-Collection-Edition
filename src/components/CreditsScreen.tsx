import { Fragment } from 'react';
import type { Device } from '../domain/input';
import { HintBar, keyNames, Panel } from './ui';
import { useI18n, type TextKey } from '../domain/i18n';

const credits: { category: TextKey; items: string[][] }[] = [
  {
    category: 'creditsEngines',
    items: [
      ['FullDex / pokemon-ds-wide (mamesj)', 'GPL-3.0', 'github.com/mamesj/fulldex'],
      ['pret (pokered, pokeyellow, pokecrystal, pokegold)', '—', 'github.com/pret'],
      ['mGBA', 'MPL-2.0', 'github.com/mgba-emu/mgba'],
      ['mGBA-wasm (thenick775)', 'MPL-2.0', 'github.com/thenick775/mgba'],
      ['PKHeX.Core (kwsch)', 'GPL-3.0', 'github.com/kwsch/PKHeX'],
      ['Azahar', 'GPL-3.0', 'github.com/azahar-emu/azahar'],
      ['PokeV-Recomp (didslima)', 'MIT', 'github.com/didslima/PokeV-Recomp'],
      ['ZA Recomp (Hexveil404)', 'MIT', 'github.com/Hexveil404/PokeZ-ARecomp'],
      ['AnotherLetsGoRecomp (WeslieDE)', 'MIT', 'github.com/WeslieDE/AnotherLetsGoRecomp'],
      ['PL:A Recomp (MrWifi1143)', 'MIT', 'github.com/MrWifi1143/PLA-Recomp'],
      ['SwSh Recomp (raulzrrs)', 'MIT', 'github.com/raulzrrs/swsh-recomp'],
      ['uDPRE (u2-bot)', 'MIT', 'github.com/u2-bot/uDPRE'],
      ['LAS Recomp (peiikai)', 'MIT', 'github.com/peiikai/LASRecomp'],
    ],
  },
  {
    category: 'creditsBuilt',
    items: [
      ['PokéSprite (msikma)', 'MIT', 'github.com/msikma/pokesprite'],
      ['HOMESprites (HylianEternal)', '—', 'github.com/HylianEternal/HOMESprites'],
      ['PokeAPI', 'BSD-3-Clause', 'github.com/PokeAPI/pokeapi'],
      ['Jersey 15 (Sarah Cadigan-Fried)', 'OFL-1.1', 'github.com/scfried/soft-type-jersey'],
      ['.NET', 'MIT', 'github.com/dotnet/runtime'],
      ['Electron', 'MIT', 'github.com/electron/electron'],
      ['React', 'MIT', 'github.com/facebook/react'],
      ['Vite', 'MIT', 'github.com/vitejs/vite'],
      ['TypeScript', 'Apache-2.0', 'github.com/microsoft/TypeScript'],
      ['Vitest', 'MIT', 'github.com/vitest-dev/vitest'],
      ['Playwright', 'Apache-2.0', 'github.com/microsoft/playwright'],
      ['sharp', 'Apache-2.0', 'github.com/lovell/sharp'],
      ['rembg', 'MIT', 'github.com/danielgatis/rembg'],
      ['Real-ESRGAN', 'BSD-3-Clause', 'github.com/xinntao/Real-ESRGAN'],
    ],
  },
];

export function CreditsList() {
  const { t } = useI18n();
  return (
    <div className="credits-list">
      {credits.map(section => (
        <Fragment key={section.category}>
          <h3>{t(section.category)}</h3>
          {section.items.map(([name, license, url]) => <p key={name}>{name} · {license}<br /><small>{url}</small></p>)}
        </Fragment>
      ))}
      <p>{t('legal')}</p>
    </div>
  );
}

/** Créditos abertos direto, pela tecla C. */
export function CreditsScreen({ device, onClose }: { device: Device; onClose: () => void }) {
  const { t } = useI18n();
  return (
    <section className="menu menu-single" data-testid="credits" aria-label={t('credits')}>
      <div className="menu-content"><Panel title={t('credits')}><CreditsList /></Panel></div>
      <HintBar device={device} hints={[{ keys: keyNames(device, [1], ['Esc']), label: t('close'), onClick: onClose }]} />
    </section>
  );
}
