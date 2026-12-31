/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import Aura from '@primeuix/themes/aura';
import { GestoPreset } from './gesto-preset';

const require = createRequire(join(process.cwd(), 'package.json'));

const importsOf = (source: string): string[] =>
  [...source.matchAll(/from ['"]primeng\/([a-z]+)['"]/g)].map((match) => match[1]);

/** Nombres de estilo de los módulos de PrimeNG que importa la web y de los que estos usan. */
function primengStylesInUse(): string[] {
  const pending = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.ts'))
    .flatMap((file) => importsOf(readFileSync(join('src', file), 'utf8')));
  const seen = new Set<string>();
  const styles = new Set<string>();
  for (let name = pending.pop(); name !== undefined; name = pending.pop()) {
    if (seen.has(name)) continue;
    seen.add(name);
    const source = readFileSync(require.resolve(`primeng/${name}`), 'utf8');
    pending.push(...importsOf(source));
    for (const match of source.matchAll(/^\s+name = ['"]([a-z]+)['"];/gm)) {
      if (match[1]) styles.add(match[1]);
    }
  }
  return [...styles];
}

const tokensIn = (value: string): string[] =>
  [...value.matchAll(/\{([a-z]+\.\d+)\}/g)].map((match) => match[1]);

function rgb(token: string): number[] {
  const [name, shade] = token.split('.');
  const scales: Record<string, Record<string, string>> = {
    ...(GestoPreset.primitive as Record<string, Record<string, string>>),
    surface: (GestoPreset.semantic as Record<string, Record<string, string>>)['surface'],
  };
  const hex = scales[name][shade];
  return [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
}

/** Contraste WCAG entre dos colores. */
function contrast(a: number[], b: number[]): number {
  const luminance = (color: number[]) => {
    const [red = 0, green = 0, blue = 0] = color
      .map((c) => c / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const [light = 0, dark = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

describe('GestoPreset', () => {
  it('lleva los tokens de todos los componentes de PrimeNG que usa la web', () => {
    const themed = primengStylesInUse().filter((name) => name in (Aura.components ?? {}));

    expect(themed).toContain('button');
    expect(Object.keys(GestoPreset.components ?? {}).sort()).toEqual(themed.sort());
  });

  it.each(['info', 'success', 'warn', 'error'])(
    'el texto de un aviso «%s» se lee: 4,5:1 en claro y en oscuro',
    (severity) => {
      const { color, background } = (
        GestoPreset.components?.message as Record<string, Record<string, string>>
      )[severity];
      const [textLight, textDark] = tokensIn(color);
      const [backgroundLight, tintDark] = tokensIn(background);

      expect(contrast(rgb(textLight), rgb(backgroundLight))).toBeGreaterThanOrEqual(4.5);
      // En oscuro, Aura tiñe la cartulina con un 16 % del color.
      const card = rgb('surface.900');
      const onCard = rgb(tintDark).map((c, i) => c * 0.16 + (card[i] ?? 0) * 0.84);
      expect(contrast(rgb(textDark), onCard)).toBeGreaterThanOrEqual(4.5);
    },
  );
});
