import type { EventSubscriber, Logger, MailSender } from '../../../core/ports/ports';

/** Réactions aux événements d'identité : mails et journal d'audit. Le cœur métier ne connaît ni l'un ni l'autre. */
export function registerIdentitySubscribers(
  bus: EventSubscriber,
  deps: { mailer: MailSender; logger: Logger; appUrl: string },
): void {
  const { mailer, logger, appUrl } = deps;

  bus.subscribe('user.registered', ({ email, firstname }) =>
    mailer.send({ to: email, subject: 'Bienvenue', text: `Bonjour ${firstname}, votre compte est créé.` }),
  );

  bus.subscribe('user.password_reset_requested', ({ email, token, expiresAt }) =>
    mailer.send({
      to: email,
      subject: 'Réinitialisation de votre mot de passe',
      text: [
        'Une réinitialisation de mot de passe a été demandée pour votre compte.',
        `Lien : ${appUrl}/auth.html?resetToken=${token}`,
        `Ce lien expire le ${expiresAt.toISOString()}.`,
        "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.",
      ].join('\n'),
    }),
  );

  // Sécurité : ces trois événements doivent laisser une trace exploitable.
  bus.subscribe('user.refresh_reuse_detected', payload => logger.warn({ ...payload, event: 'security' }, 'Rejeu de refresh token détecté : session révoquée'));
  bus.subscribe('user.permissions_changed', payload => logger.info({ ...payload, event: 'audit' }, 'Permissions modifiées'));
  bus.subscribe('user.password_reset', payload => logger.info({ ...payload, event: 'audit' }, 'Mot de passe réinitialisé, sessions révoquées'));
}
