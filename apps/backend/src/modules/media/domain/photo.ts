/** Foto de un ítem, ya reprocesada y guardada en el almacenamiento privado. */
export interface PhotoProps {
  readonly id: string;
  readonly ownerId: string;
  readonly collectionId: string;
  /** null cuando el ítem se ha borrado: la foto queda pendiente de purgar. */
  readonly itemId: string | null;
  /** Nombre aleatorio en el almacenamiento; no deriva de nada que mande el cliente. */
  readonly storageKey: string;
  readonly contentType: string;
  readonly width: number;
  readonly height: number;
  readonly sizeBytes: number;
  readonly createdAt: Date;
}

export class Photo {
  private constructor(private readonly props: PhotoProps) {}

  static create(props: PhotoProps): Photo {
    return new Photo({ ...props });
  }

  static fromPersistence(props: PhotoProps): Photo {
    return new Photo({ ...props });
  }

  get id(): string {
    return this.props.id;
  }

  get itemId(): string | null {
    return this.props.itemId;
  }

  get storageKey(): string {
    return this.props.storageKey;
  }

  toProps(): PhotoProps {
    return { ...this.props };
  }
}
