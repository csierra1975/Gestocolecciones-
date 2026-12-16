import type { ShareLang, SharePreview } from '../application/share.use-cases.js';
import { CARD_HEIGHT, CARD_WIDTH } from '../infrastructure/satori-share-card-renderer.js';

const OPEN_LABEL: Readonly<Record<ShareLang, string>> = {
  es: 'Abrir en Gestocolecciones',
  en: 'Open in Gestocolecciones',
};
const LOCALE: Readonly<Record<ShareLang, string>> = { es: 'es_ES', en: 'en_US' };

const escapeHtml = (text: string): string =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

/**
 * Página mínima para redes (ADR 061): metadatos Open Graph y de X para la vista previa y una
 * redirección inmediata a la vista pública de la web. Sin scripts ni estilos.
 */
export function sharePage(input: {
  readonly preview: SharePreview;
  readonly lang: ShareLang;
  /** Esta misma página (og:url): las redes vuelven a leerla de aquí. */
  readonly shareUrl: string;
  readonly cardUrl: string;
  /** La vista pública de la web, a la que va la persona. */
  readonly appUrl: string;
}): string {
  const { preview, lang } = input;
  const title = escapeHtml(preview.title);
  const description = escapeHtml(preview.description);
  const shareUrl = escapeHtml(input.shareUrl);
  const cardUrl = escapeHtml(input.cardUrl);
  const appUrl = escapeHtml(input.appUrl);
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<title>${title} · Gestocolecciones</title>
<meta name="description" content="${description}">
${preview.indexable ? '' : '<meta name="robots" content="noindex">\n'}<link rel="canonical" href="${appUrl}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Gestocolecciones">
<meta property="og:locale" content="${LOCALE[lang]}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${shareUrl}">
<meta property="og:image" content="${cardUrl}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="${CARD_WIDTH}">
<meta property="og:image:height" content="${CARD_HEIGHT}">
<meta property="og:image:alt" content="${title}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${cardUrl}">
<meta http-equiv="refresh" content="0; url=${appUrl}">
</head>
<body>
<p><a href="${appUrl}">${escapeHtml(OPEN_LABEL[lang])}</a></p>
</body>
</html>
`;
}
