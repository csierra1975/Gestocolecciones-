import { inject } from '@angular/core';
import { Router, type ActivatedRouteSnapshot, type ViewTransitionInfo } from '@angular/router';

const pathOf = (root: ActivatedRouteSnapshot): string[] =>
  root.pathFromRoot
    .concat(descendantsOf(root))
    .flatMap((route) => route.url.map((segment) => segment.path));

function descendantsOf(route: ActivatedRouteSnapshot): ActivatedRouteSnapshot[] {
  return route.firstChild ? [route.firstChild, ...descendantsOf(route.firstChild)] : [];
}

/** -1 al volver (a una pantalla de más arriba, o con el botón «atrás»); 1 al avanzar. */
export function pageDirection(
  from: readonly string[],
  to: readonly string[],
  history: boolean,
): 1 | -1 {
  const goesUp = to.length < from.length && to.every((segment, i) => segment === from[i]);
  const goesDown = from.length < to.length && from.every((segment, i) => segment === to[i]);
  return goesUp || (history && !goesDown) ? -1 : 1;
}

/**
 * Transición entre páginas (`withViewTransitions`): dice hacia dónde se mueve el contenido
 * (`styles.scss`) y, al abrir una colección, une su tarjeta con la cabecera a la que lleva. Si solo
 * cambian los parámetros de la misma pantalla, no hay transición.
 */
export function onPageTransition({ transition, from, to }: ViewTransitionInfo): void {
  const before = pathOf(from);
  const after = pathOf(to);
  if (before.join('/') === after.join('/')) {
    transition.skipTransition();
    return;
  }
  const history = inject(Router).currentNavigation()?.trigger === 'popstate';
  document.documentElement.style.setProperty(
    '--gc-page-dir',
    String(pageDirection(before, after, history)),
  );
  const [area, id] = after;
  if (before.join('/') === 'collections' && area === 'collections' && after.length === 2 && id) {
    const card = document.getElementById(`collection-${id}`);
    card?.style.setProperty('view-transition-name', 'gc-collection');
  }
}
