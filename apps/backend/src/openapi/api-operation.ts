import type { ZodType } from 'zod';

export type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

/** Esquema con nombre: se publica en `components.schemas` y se referencia con `$ref`. */
export interface NamedSchema {
  readonly name: string;
  readonly schema: ZodType;
}

export interface ApiResponse {
  readonly description: string;
  /** Sin esquema, la respuesta no tiene cuerpo. */
  readonly body?: NamedSchema;
  /** Respuesta binaria (p. ej. una imagen): su tipo de contenido. */
  readonly binaryContentType?: string;
  /** Cookies que fija la respuesta (documentación). */
  readonly setsCookies?: readonly string[];
}

/**
 * Descripción de una operación de la API, escrita junto a su controlador con los mismos
 * esquemas Zod de `@gestocolecciones/contracts` que valida el backend. Un test e2e comprueba
 * que cada operación existe en la app y que no hay rutas sin documentar.
 */
export interface ApiOperation {
  readonly method: HttpMethod;
  /** Ruta relativa a /api/v1, con parámetros como `{id}`. */
  readonly path: string;
  readonly operationId: string;
  readonly tag: string;
  readonly summary: string;
  /** `bearer` exige token de acceso; `refreshCookie`, la cookie de refresco y el anti-CSRF. */
  readonly auth: 'none' | 'bearer' | 'refreshCookie';
  readonly requestBody?: NamedSchema;
  /** Cuerpo binario (un fichero tal cual): tipos de contenido que se aceptan. */
  readonly binaryRequestBody?: readonly string[];
  /** Parámetros de consulta: cada propiedad del objeto Zod es un parámetro `in: query`. */
  readonly query?: ZodType;
  /** Nota sobre parámetros de consulta dinámicos que el esquema no puede describir. */
  readonly queryNote?: string;
  /** Cabeceras opcionales de la petición (p. ej. If-Match para el bloqueo optimista). */
  readonly requestHeaders?: readonly { readonly name: string; readonly description: string }[];
  /** Respuestas de éxito por código. Los errores se describen como Problem Details. */
  readonly responses: Readonly<Record<number, ApiResponse>>;
  /** Códigos de error posibles (Problem Details). */
  readonly errors?: readonly number[];
}
