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

describe('GestoPreset', () => {
  it('lleva los tokens de todos los componentes de PrimeNG que usa la web', () => {
    const themed = primengStylesInUse().filter((name) => name in (Aura.components ?? {}));

    expect(themed).toContain('button');
    expect(Object.keys(GestoPreset.components ?? {}).sort()).toEqual(themed.sort());
  });
});
