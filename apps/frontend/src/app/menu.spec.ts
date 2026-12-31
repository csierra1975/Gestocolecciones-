import { menuGroups } from './menu';

const links = (signedIn: boolean, moderator = false, superAdmin = false) =>
  menuGroups({ signedIn, moderator, superAdmin }).flatMap((g) => g.options.map((o) => o.link));

describe('menuGroups', () => {
  it('sin sesión solo ofrece lo público', () => {
    expect(links(false)).toEqual(['/portal', '/challenges', '/news', '/board', '/guide']);
  });

  it('enseña moderación y permisos solo a quien los tiene', () => {
    expect(links(true)).not.toContain('/moderation');
    expect(links(true, true, true)).toEqual(
      expect.arrayContaining(['/moderation', '/admin/access']),
    );
  });

  it('no repite iconos, que sirven de identificador', () => {
    const icons = menuGroups({ signedIn: true, moderator: true, superAdmin: true }).flatMap((g) =>
      g.options.map((o) => o.icon),
    );
    expect(new Set(icons).size).toBe(icons.length);
  });
});
