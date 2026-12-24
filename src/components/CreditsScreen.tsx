import { buttonName, type Device } from '../domain/input';
import { useI18n, type TextKey } from '../domain/i18n';

const credits: { category: TextKey; items: string[][] }[] = [
  {
    category: 'creditsEngines',
    items: [
      ['FullDex / pokemon-ds-wide (mamesj)', 'GPL-3.0', 'github.com/mamesj/fulldex'],
      ['pret (pokered, pokeyellow, pokecrystal, pokegold)', '—', 'github.com/pret'],
      ['melonDS', 'GPL-3.0', 'github.com/melonDS-emu/melonDS'],
      ['mGBA', 'MPL-2.0', 'github.com/mgba-emu/mgba'],
      ['mGBA-wasm (thenick775)', 'MPL-2.0', 'github.com/thenick775/mgba'],
      ['PKHeX.Core (kwsch)', 'GPL-3.0', 'github.com/kwsch/PKHeX'],
      ['Azahar', 'GPL-3.0', 'github.com/azahar-emu/azahar'],
    ],
  },
  {
    category: 'creditsBuilt',
    items: [
      ['PokéSprite (msikma)', 'MIT', 'github.com/msikma/pokesprite'],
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

export function CreditsScreen({ device, onClose }: { device: Device; onClose: () => void }) {
  const { t } = useI18n();
  return (
    <section className="settings" data-testid="credits" aria-label={t('credits')}>
      <header className="settings-header">
        <h2>{t('credits')}</h2>
        <div className="settings-actions">
          <button type="button" onClick={onClose} aria-label={t('close')}>✕ <kbd>{device === 'keyboard' ? 'Esc' : buttonName(device, 1)}</kbd></button>
        </div>
      </header>
      <div className="settings-body">
        {credits.map(section => (
          <fieldset key={section.category}>
            <legend>{t(section.category)}</legend>
            {section.items.map(([name, license, url]) => (
              <p key={name} className="settings-note"><strong>{name}</strong> · {license}<br />{url}</p>
            ))}
          </fieldset>
        ))}
        <p className="settings-note">
          {t('legal')}
        </p>
      </div>
    </section>
  );
}
