// Ports : contrats dont dépendent les cas d'utilisation. Les adaptateurs vivent dans infrastructure/.
import type { DomainEvents, EventHandler, EventName } from '../events/domain-events';

export interface EventPublisher {
  publish<K extends EventName>(name: K, payload: DomainEvents[K]): Promise<void>;
}
export interface EventSubscriber {
  subscribe<K extends EventName>(name: K, handler: EventHandler<K>): void;
}

export interface Logger {
  info(data: object | string, message?: string): void;
  warn(data: object | string, message?: string): void;
  error(data: object | string, message?: string): void;
}

export interface Clock { now(): Date }

export interface MailMessage { to: string; subject: string; text: string }
export interface MailSender { send(message: MailMessage): Promise<void> }

export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  verify(plain: string, hash: string): Promise<boolean>;
}
