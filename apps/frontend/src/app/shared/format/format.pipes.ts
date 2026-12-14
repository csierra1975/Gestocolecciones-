import { Pipe, type PipeTransform } from '@angular/core';
import { formatMoney, type MinorMoney } from './money';

/** `price | money: lang`: importe con el formato del idioma activo. */
@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  transform(value: MinorMoney | null | undefined, locale: string): string {
    return value ? formatMoney(value, locale) : '';
  }
}

/**
 * `date | localDate: lang`: fecha según el idioma activo. Una fecha de calendario
 * (`2024-03-01`) se formatea en UTC para que la zona horaria no la mueva de día.
 */
@Pipe({ name: 'localDate' })
export class LocalDatePipe implements PipeTransform {
  transform(value: string | null | undefined, locale: string): string {
    if (!value) return '';
    const calendarDate = /^\d{4}-\d{2}-\d{2}$/.test(value);
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      ...(calendarDate ? { timeZone: 'UTC' } : {}),
    }).format(new Date(value));
  }
}
