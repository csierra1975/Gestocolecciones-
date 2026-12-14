import type { Type } from '@angular/core';
import type { ValidatorFn } from '@angular/forms';
import type { FieldDataType, FieldDefinition } from '@gestocolecciones/contracts';

/** Datos externos que algunos campos necesitan para pintarse (catálogos, moneda...). */
export interface DynamicFormLookups {
  readonly platforms: { readonly id: string; readonly name: string }[];
  /** Moneda de la colección, para los campos de dinero. */
  readonly currency: string;
  /**
   * Las etiquetas de campos y opciones son texto escrito por la persona (campos propios de la
   * colección) y no claves de traducción.
   */
  readonly literalLabels: boolean;
}

export const EMPTY_LOOKUPS: DynamicFormLookups = {
  platforms: [],
  currency: 'EUR',
  literalLabels: false,
};

/**
 * Estrategia de un tipo de dato en el formulario dinámico: qué componente lo pinta, qué
 * validadores lleva y cómo se convierte entre el valor guardado y el del control.
 * Añadir un tipo de dato es añadir una estrategia y registrarla, sin `@switch` por tipo.
 */
export interface FieldTypeStrategy {
  readonly dataType: FieldDataType;
  /** Componente de campo: recibe `field`, `control`, `inputId`, `describedBy`, `invalid` y `lookups`. */
  readonly component: Type<unknown>;
  validators(field: FieldDefinition): ValidatorFn[];
  /** Valor inicial del control a partir del valor guardado (o undefined si no hay). */
  toFormValue(value: unknown, lookups: DynamicFormLookups): unknown;
  /** Valor para la API, o undefined si el campo queda vacío. */
  fromFormValue(value: unknown, lookups: DynamicFormLookups): unknown;
}
