import { ValidationError, type FieldIssue } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';

export const HANDLE_MIN = 3;
export const HANDLE_MAX = 30;
export const DISPLAY_NAME_MAX = 50;
export const BIO_MAX = 500;

const HANDLE = /^[a-z][a-z0-9_]*$/;
const COUNTRY = /^[A-Z]{2}$/;

/**
 * Alias que no se pueden elegir: rutas de la app, palabras que suenan oficiales y otros que
 * se prestan a suplantación.
 */
const RESERVED_HANDLES = new Set([
  'admin',
  'administrator',
  'api',
  'app',
  'auth',
  'account',
  'collections',
  'explore',
  'feed',
  'gestocolecciones',
  'help',
  'me',
  'moderator',
  'null',
  'profile',
  'profiles',
  'root',
  'settings',
  'soporte',
  'staff',
  'support',
  'system',
  'undefined',
  'user',
  'users',
]);

export interface ProfileDetails {
  readonly handle: string;
  readonly displayName: string | null;
  readonly bio: string | null;
  readonly country: string | null;
}

export interface ProfileProps extends ProfileDetails {
  readonly userId: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/**
 * Perfil público de una persona: su alias único y lo que quiera contar. No guarda nada de
 * la cuenta (ni el email): eso vive en identity.
 */
export class Profile {
  private constructor(private readonly props: ProfileProps) {}

  static create(input: {
    userId: string;
    details: ProfileDetails;
    now: Date;
  }): Result<Profile, ValidationError> {
    const details = validate(input.details);
    if (!details.ok) return details;
    return ok(
      new Profile({
        userId: input.userId,
        ...details.value,
        createdAt: input.now,
        updatedAt: input.now,
      }),
    );
  }

  static restore(props: ProfileProps): Profile {
    return new Profile({ ...props });
  }

  edit(details: ProfileDetails, now: Date): Result<Profile, ValidationError> {
    const validated = validate(details);
    if (!validated.ok) return validated;
    return ok(new Profile({ ...this.props, ...validated.value, updatedAt: now }));
  }

  get userId(): string {
    return this.props.userId;
  }
  get handle(): string {
    return this.props.handle;
  }

  toProps(): ProfileProps {
    return { ...this.props };
  }
}

/** Alias normalizado: sin espacios alrededor, en minúsculas y sin la @ inicial. */
export function normalizeHandle(handle: string): string {
  const trimmed = handle.trim().toLowerCase();
  return trimmed.startsWith('@') ? trimmed.slice(1) : trimmed;
}

function validate(details: ProfileDetails): Result<ProfileDetails, ValidationError> {
  const issues: FieldIssue[] = [];
  const handle = normalizeHandle(details.handle);
  if (handle.length < HANDLE_MIN) issues.push({ path: 'handle', code: 'too_short' });
  else if (handle.length > HANDLE_MAX) issues.push({ path: 'handle', code: 'too_long' });
  else if (!HANDLE.test(handle)) issues.push({ path: 'handle', code: 'invalid_handle' });
  else if (RESERVED_HANDLES.has(handle)) issues.push({ path: 'handle', code: 'handle_reserved' });

  const displayName = optionalText(details.displayName);
  if (displayName !== null && displayName.length > DISPLAY_NAME_MAX) {
    issues.push({ path: 'displayName', code: 'too_long' });
  }
  const bio = optionalText(details.bio);
  if (bio !== null && bio.length > BIO_MAX) issues.push({ path: 'bio', code: 'too_long' });
  const country = optionalText(details.country)?.toUpperCase() ?? null;
  if (country !== null && !COUNTRY.test(country)) {
    issues.push({ path: 'country', code: 'invalid_country' });
  }
  if (issues.length > 0) return err(new ValidationError(issues));
  return ok({ handle, displayName, bio, country });
}

/** Texto opcional: sin espacios alrededor; vacío cuenta como ausente. */
function optionalText(text: string | null): string | null {
  const trimmed = text?.trim() ?? '';
  return trimmed.length > 0 ? trimmed : null;
}
