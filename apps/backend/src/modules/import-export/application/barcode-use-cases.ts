import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import {
  NotFoundError,
  ValidationError,
  type FieldIssue,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { isValidBarcode } from '../domain/barcode.js';
import type { BarcodeIndex, BarcodeMapping } from './ports/barcode-index.js';

const invalidBarcode = () => new ValidationError([{ path: 'barcode', code: 'invalid_barcode' }]);

/** Qué ficha corresponde a un código de barras, si alguien ya lo ha identificado. */
export class LookupBarcode {
  constructor(private readonly barcodes: BarcodeIndex) {}

  async execute(query: {
    barcode: string;
  }): Promise<Result<BarcodeMapping, ValidationError | NotFoundError>> {
    if (!isValidBarcode(query.barcode)) return err(invalidBarcode());
    const found = await this.barcodes.find(query.barcode);
    return found ? ok(found) : err(new NotFoundError('barcode_not_found'));
  }
}

/** Texto plano de una línea: sin caracteres de control ni espacios de más. */
function plainLine(raw: string): string {
  let text = '';
  for (const char of raw) {
    const code = char.charCodeAt(0);
    if (code >= 32 && code !== 127) text += char;
  }
  return text.replace(/\s+/g, ' ').trim();
}

/** Clave de proveedor o de ficha: letras, números, guiones y guiones bajos. */
function isKey(value: string): boolean {
  if (value.length === 0 || value.length > 40) return false;
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    const ok =
      (code >= 97 && code <= 122) ||
      (code >= 65 && code <= 90) ||
      (code >= 48 && code <= 57) ||
      code === 45 ||
      code === 95;
    if (!ok) return false;
  }
  return true;
}

export interface ConfirmBarcodeCommand {
  readonly barcode: string;
  readonly provider: string;
  readonly externalId: string;
  readonly title: string;
  readonly platformId?: string | undefined;
}

/**
 * Una persona confirma que un código es una ficha (la que acaba de elegir en el alta asistida).
 * Alimenta el índice propio: la última confirmación manda (ADR 054).
 */
export class ConfirmBarcode {
  constructor(
    private readonly barcodes: BarcodeIndex,
    private readonly clock: Clock,
  ) {}

  async execute(command: ConfirmBarcodeCommand): Promise<Result<BarcodeMapping, ValidationError>> {
    const issues: FieldIssue[] = [];
    if (!isValidBarcode(command.barcode)) issues.push({ path: 'barcode', code: 'invalid_barcode' });
    if (!isKey(command.provider)) issues.push({ path: 'provider', code: 'invalid_value' });
    if (!isKey(command.externalId)) issues.push({ path: 'externalId', code: 'invalid_value' });
    const title = plainLine(command.title);
    if (title === '') issues.push({ path: 'title', code: 'required' });
    else if (title.length > 200) issues.push({ path: 'title', code: 'too_long' });
    if (issues.length > 0) return err(new ValidationError(issues));
    const mapping: BarcodeMapping = {
      barcode: command.barcode,
      provider: command.provider,
      externalId: command.externalId,
      title,
      platformId: command.platformId ?? null,
    };
    await this.barcodes.remember(mapping, this.clock.now());
    return ok(mapping);
  }
}
