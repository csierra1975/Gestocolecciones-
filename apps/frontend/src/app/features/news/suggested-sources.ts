/**
 * Fuentes recomendadas (`docs/fuentes-de-noticias.md`). No se dan de alta solas: las añade un
 * administrador con un clic (ADR 047).
 */
export const SUGGESTED_SOURCES: readonly { readonly name: string; readonly url: string }[] = [
  { name: 'VidaExtra', url: 'https://www.vidaextra.com/feedburner.xml' },
  { name: '3DJuegos', url: 'https://www.3djuegos.com/feedburner.xml' },
  { name: 'Vandal', url: 'https://vandal.elespanol.com/xml.cgi' },
  { name: 'Espinof', url: 'https://www.espinof.com/feedburner.xml' },
  { name: 'Xataka', url: 'https://www.xataka.com/feedburner.xml' },
];
