import { METADATA_PROVIDERS, type MetadataProviderInfo } from '@gestocolecciones/contracts';

/** Un proveedor que esta versión de la web no conozca se cita con su id. */
const infoOf = (provider: string | null): MetadataProviderInfo | undefined =>
  provider !== null && Object.hasOwn(METADATA_PROVIDERS, provider)
    ? METADATA_PROVIDERS[provider]
    : undefined;

/** Nombre con el que se cita a un proveedor de metadatos (ADR 028). */
export const providerName = (provider: string | null): string =>
  infoOf(provider)?.name ?? provider ?? '';

/** Página del proveedor, para citarlo sin enlazar a una obra concreta. */
export const providerSite = (provider: string): string | null => infoOf(provider)?.siteUrl ?? null;

/** Clave del aviso que exigen las condiciones del proveedor, si lo exigen. */
export const providerNoticeKey = (provider: string | null): string | null =>
  infoOf(provider)?.noticeKey ?? null;
