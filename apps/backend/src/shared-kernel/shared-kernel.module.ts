import { Global, Module } from '@nestjs/common';
import { CLOCK } from './application/ports/clock.js';
import { DOMAIN_EVENT_PUBLISHER } from './application/ports/domain-event-publisher.js';
import { ID_GENERATOR } from './application/ports/id-generator.js';
import { InProcessEventBus } from './infrastructure/in-process-event-bus.js';
import { SystemClock } from './infrastructure/system-clock.js';
import { UuidV7IdGenerator } from './infrastructure/uuid-v7-id-generator.js';

/** Bus de eventos de la aplicación: los módulos oyentes se suscriben al arrancar. */
export const EVENT_BUS = Symbol('EventBus');

@Global()
@Module({
  providers: [
    { provide: CLOCK, useClass: SystemClock },
    { provide: ID_GENERATOR, useClass: UuidV7IdGenerator },
    { provide: EVENT_BUS, useFactory: () => new InProcessEventBus() },
    { provide: DOMAIN_EVENT_PUBLISHER, useExisting: EVENT_BUS },
  ],
  exports: [CLOCK, ID_GENERATOR, EVENT_BUS, DOMAIN_EVENT_PUBLISHER],
})
export class SharedKernelModule {}
