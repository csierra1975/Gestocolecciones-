import { countLinks, sanitizeMessageBody } from './message-body.js';

describe('sanitizeMessageBody', () => {
  it('quita HTML, controles e invisibles y compacta los saltos de línea', () => {
    expect(
      sanitizeMessageBody('  <b>Hola</b>​   \r\n\r\n\r\n\r\nqué <script>x</script>tal  '),
    ).toBe('Hola\n\nqué xtal');
    expect(sanitizeMessageBody('a < b > c')).toBe('a  c');
  });

  it('cuenta los enlaces http(s)', () => {
    expect(countLinks('mira https://a.es y http://b.es/x?y=1, no ftp://c.es')).toBe(2);
    expect(countLinks('sin enlaces')).toBe(0);
  });
});
