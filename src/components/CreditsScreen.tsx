import { useI18n, type TextKey } from '../domain/i18n';

const credits: { category: TextKey; items: string[][] }[] = [
  {
    category: 'creditsEngines',
    items: [
      ['FullDex / pokemon-ds-wide (mamesj)', 'GPL-3.0', 'github.com/mamesj/fulldex'],
      ['melonDS', 'GPL-3.0', 'github.com/melonDS-emu/melonDS'],
      ['mGBA', 'MPL-2.0', 'github.com/mgba-emu/mgba'],
      ['Azahar', 'GPL-3.0', 'github.com/azahar-emu/azahar'],
    ],
  },
  {
    category: 'creditsBuilt',
    items: [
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

export function CreditsScreen({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  return (
    <section className="settings" data-testid="credits" aria-label={t('credits')}>
      <header className="settings-header">
        <h2>{t('credits')}</h2>
        <div className="settings-actions">
          <button type="button" onClick={onClose} aria-label={t('close')}>✕ <kbd>Esc</kbd></button>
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
