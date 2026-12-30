import { afterNextRender, DOCUMENT, ElementRef, inject, Injector } from '@angular/core';

const FOCUSABLE = 'input, select, textarea, button, [tabindex]';

/**
 * Lleva el foco (y con él la vista) al primer campo con error del componente, cuando el mensaje
 * ya está pintado. Busca un control con `aria-invalid` o un `app-field-error`, cuyo id es el del
 * campo más `-error`. Hay que llamarla en contexto de inyección; devuelve la función que se usa al enviar.
 */
export function injectFocusFirstError(): () => void {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const document = inject(DOCUMENT);
  const injector = inject(Injector);
  return () => {
    afterNextRender(
      {
        read: () => {
          const first = host.querySelector<HTMLElement>('.field-error, [aria-invalid="true"]');
          if (!first) return;
          const field = first.matches('.field-error')
            ? document.getElementById(first.id.replace(/-error$/u, ''))
            : first;
          const control = field?.matches(FOCUSABLE)
            ? field
            : field?.querySelector<HTMLElement>(FOCUSABLE);
          // Sin control que enfocar, al menos el mensaje queda a la vista.
          if (!control) first.tabIndex = -1;
          (control ?? first).focus();
        },
      },
      { injector },
    );
  };
}
