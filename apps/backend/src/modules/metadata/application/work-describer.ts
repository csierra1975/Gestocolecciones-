import type { GetWorkDefinition, ReadWorkFacts, WorkDefinition } from '../../type-system/index.js';
import {
  subtitleOf,
  type ProviderWork,
  type ProviderWorkDetails,
  type WithSubtitle,
} from '../domain/work-metadata.js';

/**
 * Pasa lo que da un proveedor por la definición del tipo (ADR 084): valida sus datos propios,
 * compone el subtítulo y prepara lo que se guarda en la ficha compartida.
 */
export class WorkDescriber {
  constructor(
    private readonly definitions: Pick<GetWorkDefinition, 'execute'>,
    private readonly facts: Pick<ReadWorkFacts, 'execute'>,
  ) {}

  definition(typeId: string): WorkDefinition | null {
    return this.definitions.execute({ typeId });
  }

  describe<T extends ProviderWork>(typeId: string, work: T): T & WithSubtitle {
    const facts = this.facts.execute({ typeId, data: work.facts });
    const keys = this.definition(typeId)?.subtitleFacts ?? [];
    return { ...work, facts, subtitle: subtitleOf(facts, keys) };
  }

  /**
   * Datos de la ficha compartida. Los comunes usan las mismas claves en todos los tipos; los
   * propios que no se conocen van a `null`, para que un refresco borre lo que ya no está.
   */
  catalogData(typeId: string, work: ProviderWorkDetails): Record<string, unknown> {
    const known = this.facts.execute({ typeId, data: work.facts });
    const { summary, releaseDate, coverUrl } = work;
    const facts = (this.definition(typeId)?.facts ?? []).map(({ key }): [string, unknown] => [
      key,
      known[key] ?? null,
    ]);
    const own: Record<string, unknown> = Object.fromEntries(facts);
    return { ...own, summary, releaseDate, coverUrl };
  }
}
