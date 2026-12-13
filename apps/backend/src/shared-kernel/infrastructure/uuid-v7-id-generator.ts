import { v7 as uuidv7 } from 'uuid';
import type { IdGenerator } from '../application/ports/id-generator.js';

/** Identificadores UUID v7: únicos y ordenables por tiempo. */
export class UuidV7IdGenerator implements IdGenerator {
  next(): string {
    return uuidv7();
  }
}
