export interface Liveness {
  readonly status: 'up';
  readonly version: string;
}

/** Caso de uso (query): el proceso está vivo. No consulta dependencias externas. */
export class GetLiveness {
  constructor(private readonly version: string) {}

  execute(): Liveness {
    return { status: 'up', version: this.version };
  }
}
