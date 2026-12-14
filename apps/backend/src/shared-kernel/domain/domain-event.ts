/** Hecho de negocio ya ocurrido. Otros módulos reaccionan sin que el emisor los conozca. */
export interface DomainEvent {
  readonly type: string;
  readonly occurredAt: Date;
}
