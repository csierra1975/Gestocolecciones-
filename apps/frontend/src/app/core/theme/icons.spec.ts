/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(join(process.cwd(), 'package.json'));

/** Iconos `pi pi-…` que usa el código de la web. */
function iconsInUse(): string[] {
  const icons = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
    .flatMap((file) => [...readFileSync(join('src', file), 'utf8').matchAll(/\bpi (pi-[a-z-]+)/g)])
    .map((match) => match[1]);
  return [...new Set(icons)];
}

describe('PrimeIcons', () => {
  it('su hoja de estilos se carga en la app', () => {
    const workspace = readFileSync('angular.json', 'utf8');

    expect(workspace).toContain('"primeicons/primeicons.css"');
  });

  it('tiene todos los iconos que usa la web', () => {
    const css = readFileSync(require.resolve('primeicons/primeicons.css'), 'utf8');
    const icons = iconsInUse();

    expect(icons).toContain('pi-bell');
    expect(icons.filter((icon) => !css.includes(`.${icon}:before`))).toEqual([]);
  });
});
