import { MAX_PHOTO_DEFECTS } from '@gestocolecciones/contracts';
import { ValidationError, type FieldIssue } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';

const TAG_MAX_LENGTH = 40;

/** Claves como las del catálogo de conservación: minúsculas, números y guiones bajos. */
function isTag(value: string): boolean {
  if (value.length === 0 || value.length > TAG_MAX_LENGTH) return false;
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    const lower = code >= 97 && code <= 122;
    const rest = (code >= 48 && code <= 57) || code === 95;
    if (!lower && !(i > 0 && rest)) return false;
  }
  return true;
}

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
  /** Componente que enseña la foto (clave de la clase del ítem), o null si es general. */
  readonly component: string | null;
  /** Defectos que se ven en la foto (claves de la clase del ítem). */
  readonly defects: readonly string[];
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

  /**
   * Devuelve la foto con otro componente y otros defectos. Solo se comprueba la forma de las
   * claves; que existan en la clase del ítem lo cuida la interfaz (ADR 051).
   */
  tagged(component: string | null, defects: readonly string[]): Result<Photo, ValidationError> {
    const issues: FieldIssue[] = [];
    if (component !== null && !isTag(component)) {
      issues.push({ path: 'component', code: 'invalid_value' });
    }
    if (defects.length > MAX_PHOTO_DEFECTS) issues.push({ path: 'defects', code: 'too_many' });
    defects.forEach((defect, i) => {
      if (!isTag(defect)) issues.push({ path: `defects.${String(i)}`, code: 'invalid_value' });
      else if (defects.indexOf(defect) !== i) {
        issues.push({ path: `defects.${String(i)}`, code: 'duplicate' });
      }
    });
    if (issues.length > 0) return err(new ValidationError(issues));
    return ok(new Photo({ ...this.props, component, defects: [...defects] }));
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
