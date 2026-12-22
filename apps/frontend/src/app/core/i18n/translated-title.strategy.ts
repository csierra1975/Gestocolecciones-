import { inject, Injectable } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { TitleStrategy, type RouterStateSnapshot } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import type { Subscription } from 'rxjs';

const APP_NAME = 'Gestocolecciones';

/**
 * Título propio por pantalla (`title` de la ruta es una clave de traducción), que sigue al
 * idioma. Lo leen los lectores de pantalla, el historial y los agentes.
 */
@Injectable()
export class TranslatedTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly transloco = inject(TranslocoService);
  private subscription: Subscription | null = null;

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.subscription?.unsubscribe();
    const key = this.buildTitle(snapshot);
    if (!key) {
      this.title.setTitle(APP_NAME);
      return;
    }
    this.subscription = this.transloco.selectTranslate<string>(key).subscribe((text) => {
      this.title.setTitle(`${text} · ${APP_NAME}`);
    });
  }
}
