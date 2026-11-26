import type { DomainEvents, EventHandler, EventName } from '../events/domain-events';
import type { EventPublisher, EventSubscriber, Logger } from '../ports/ports';

type AnyHandler = (payload: never) => void | Promise<void>;

/**
 * Bus en mémoire (un seul processus).
 * shortcut: aucune persistance ni retry ; passer à Redis/RabbitMQ pour plusieurs instances ou des garanties de livraison.
 * Un abonné en échec est journalisé mais ne fait jamais échouer l'action déjà réussie.
 */
export class InMemoryEventBus implements EventPublisher, EventSubscriber {
  private readonly handlers = new Map<EventName, AnyHandler[]>();

  constructor(private readonly logger: Logger) {}

  subscribe<K extends EventName>(name: K, handler: EventHandler<K>): void {
    this.handlers.set(name, [...(this.handlers.get(name) ?? []), handler as AnyHandler]);
  }

  async publish<K extends EventName>(name: K, payload: DomainEvents[K]): Promise<void> {
    const handlers = this.handlers.get(name) ?? [];
    const results = await Promise.allSettled(handlers.map(async handler => (handler as EventHandler<K>)(payload)));
    results.forEach((result, index) => {
      if (result.status === 'rejected') this.logger.error({ event: name, handler: index, err: result.reason }, 'Abonné en échec');
    });
  }
}
