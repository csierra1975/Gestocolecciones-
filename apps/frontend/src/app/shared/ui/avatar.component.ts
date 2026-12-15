import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { toneClass, toneFor } from './tone';

/**
 * Avatar con la inicial del nombre sobre el tono estable de la persona. Es decorativo: el
 * nombre siempre va escrito al lado.
 */
@Component({
  selector: 'app-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span [class]="classes()" [style.--avatar-size]="size()" aria-hidden="true">{{
    initial()
  }}</span>`,
  styles: `
    .avatar {
      display: inline-grid;
      place-items: center;
      width: var(--avatar-size);
      height: var(--avatar-size);
      flex: none;
      border: var(--gc-outline);
      border-radius: 50%;
      background: var(--tone-tint);
      color: var(--gc-on-color);
      font-family: var(--gc-font-display);
      font-size: calc(var(--avatar-size) * 0.45);
      font-weight: 800;
      line-height: 1;
      box-shadow: var(--gc-shadow-pop);
    }
  `,
})
export class AvatarComponent {
  /** Alias de la persona: decide el tono. */
  readonly handle = input.required<string>();
  /** Nombre visible; si no hay, la inicial sale del alias. */
  readonly name = input<string | null>(null);
  readonly size = input('3rem');

  protected readonly initial = computed(() =>
    (this.name()?.trim() || this.handle()).charAt(0).toUpperCase(),
  );
  protected readonly classes = computed(() => `avatar ${toneClass(toneFor(this.handle()))}`);
}
