import bcrypt from 'bcrypt';
import nodemailer from 'nodemailer';
import type { Clock, Logger, MailMessage, MailSender, PasswordHasher } from '../ports/ports';

export const systemClock: Clock = { now: () => new Date() };

export function createBcryptHasher(rounds: number): PasswordHasher {
  return {
    hash: plain => bcrypt.hash(plain, rounds),
    verify: (plain, hash) => bcrypt.compare(plain, hash),
  };
}

export interface SmtpSettings { host: string; port: number; user: string; password: string; from: string }

/** Envoi SMTP réel. */
export function createSmtpMailer(settings: SmtpSettings): MailSender {
  const transporter = nodemailer.createTransport({
    host: settings.host,
    port: settings.port,
    secure: settings.port === 465,
    auth: { user: settings.user, pass: settings.password },
  });
  return { async send(message: MailMessage) { await transporter.sendMail({ from: settings.from, ...message }); } };
}

/** Sans SMTP configuré : le message est journalisé (utile en développement). */
export function createLogMailer(logger: Logger): MailSender {
  return { async send(message) { logger.info({ to: message.to, subject: message.subject }, 'Mail non envoyé (SMTP absent)'); } };
}
