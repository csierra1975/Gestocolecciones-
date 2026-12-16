import type { AchievementCode } from '@gestocolecciones/contracts';

export interface AchievementProps {
  readonly userId: string;
  readonly code: AchievementCode;
  readonly earnedAt: Date;
  /** Oculto en el perfil público por decisión de la persona. */
  readonly hidden: boolean;
}

/** Un logro conseguido: se concede una vez y la persona decide si se ve en su perfil. */
export class Achievement {
  private constructor(private readonly props: AchievementProps) {}

  static earn(input: { userId: string; code: AchievementCode; now: Date }): Achievement {
    return new Achievement({
      userId: input.userId,
      code: input.code,
      earnedAt: input.now,
      hidden: false,
    });
  }

  static restore(props: AchievementProps): Achievement {
    return new Achievement(props);
  }

  get code(): AchievementCode {
    return this.props.code;
  }

  get isPublic(): boolean {
    return !this.props.hidden;
  }

  withHidden(hidden: boolean): Achievement {
    return new Achievement({ ...this.props, hidden });
  }

  toProps(): AchievementProps {
    return this.props;
  }
}
