import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';

bootstrapApplication(App, appConfig).catch((error: unknown) => {
  // Único punto donde se permite la consola: la app no ha podido arrancar.
  // eslint-disable-next-line no-console
  console.error(error);
});
