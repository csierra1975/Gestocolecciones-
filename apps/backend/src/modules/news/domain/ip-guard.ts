import { isIP } from 'node:net';

const v4Octets = (ip: string): number[] => ip.split('.').map(Number);

function blockedV4(ip: string): boolean {
  const [a = 0, b = 0, c = 0] = v4Octets(ip);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0 && c === 0) ||
    (a === 192 && b === 0 && c === 2) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113)
  );
}

/** Las ocho palabras de 16 bits de una IPv6 (admite `::` y un sufijo IPv4). */
function expandV6(ip: string): number[] | null {
  let text = ip.toLowerCase().split('%')[0] ?? '';
  const tail = /(\d+\.\d+\.\d+\.\d+)$/.exec(text);
  if (tail?.[1]) {
    const [a = 0, b = 0, c = 0, d = 0] = v4Octets(tail[1]);
    text = `${text.slice(0, -tail[1].length)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const halves = text.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const rest = halves[1] ? halves[1].split(':') : [];
  const missing = 8 - head.length - rest.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const words = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill('0'), ...rest];
  const parsed = words.map((word) => parseInt(word, 16));
  return parsed.length === 8 && parsed.every((w) => Number.isInteger(w) && w >= 0 && w <= 0xffff)
    ? parsed
    : null;
}

function blockedV6(ip: string): boolean {
  const w = expandV6(ip);
  if (!w) return true;
  const [w0 = 0, w1 = 0, w2 = 0, w3 = 0, w4 = 0, w5 = 0, w6 = 0, w7 = 0] = w;
  const embedded = `${w6 >> 8}.${w6 & 255}.${w7 >> 8}.${w7 & 255}`;
  if (w0 === 0 && w1 === 0 && w2 === 0 && w3 === 0 && w4 === 0) {
    // :: , ::1, ::ffff:a.b.c.d (mapeada) y ::a.b.c.d (compatible): se juzga por la IPv4.
    if (w5 === 0 && w6 === 0 && w7 <= 1) return true;
    if (w5 === 0xffff || w5 === 0) return blockedV4(embedded);
  }
  return (
    (w0 === 0x64 && w1 === 0xff9b && w2 === 0 && w3 === 0 && w4 === 0 && w5 === 0
      ? blockedV4(embedded)
      : false) ||
    w0 === 0x100 ||
    (w0 & 0xfe00) === 0xfc00 ||
    (w0 & 0xffc0) === 0xfe80 ||
    (w0 & 0xff00) === 0xff00 ||
    w0 === 0x2002 ||
    (w0 === 0x2001 && (w1 === 0 || w1 === 0xdb8))
  );
}

/**
 * ¿Es una dirección a la que el servidor no debe conectarse (privada, de bucle, enlace local,
 * CGNAT, metadatos de la nube, multicast, documentación...)? Todo lo que no se pueda leer cuenta
 * como bloqueado.
 */
export function isBlockedAddress(ip: string): boolean {
  const family = isIP(ip);
  if (family === 4) return blockedV4(ip);
  if (family === 6) return blockedV6(ip);
  return true;
}
