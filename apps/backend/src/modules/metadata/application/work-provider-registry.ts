import type { ProviderWork, ProviderWorkDetails } from '../domain/work-metadata.js';
import type { WorkQuery } from '../domain/work-query.js';
import type { WorkProvider } from './ports/work-provider.js';
import { ProviderChain } from './provider-chain.js';

export type WorkProviderChain = ProviderChain<WorkQuery, ProviderWork, ProviderWorkDetails>;

export interface WorkProviderRegistration {
  readonly typeId: string;
  /** Proveedores del tipo, en orden de preferencia. */
  readonly providers: readonly WorkProvider[];
}

/** Proveedores de obras por tipo de colección (ADR 084). Un tipo nuevo registra los suyos. */
export class WorkProviderRegistry {
  private readonly chains: ReadonlyMap<string, WorkProviderChain>;

  constructor(private readonly registrations: readonly WorkProviderRegistration[]) {
    this.chains = new Map(
      registrations.map(({ typeId, providers }) => [typeId, new ProviderChain(providers)]),
    );
  }

  /** Tipos con buscador común. */
  get typeIds(): readonly string[] {
    return this.registrations.map(({ typeId }) => typeId);
  }

  chain(typeId: string): WorkProviderChain | undefined {
    return this.chains.get(typeId);
  }

  /** Todos los proveedores con su tipo, para el refresco de fichas. */
  all(): readonly { readonly typeId: string; readonly provider: WorkProvider }[] {
    return this.registrations.flatMap(({ typeId, providers }) =>
      providers.map((provider) => ({ typeId, provider })),
    );
  }
}

export const WORK_PROVIDER_REGISTRY = Symbol('WorkProviderRegistry');
