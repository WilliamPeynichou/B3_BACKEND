import { Router, type RequestHandler } from 'express';
import { principalOf } from '../../../core/http/auth';
import { ok, paginated } from '../../../core/http/response';
import { idParams } from '../../../core/http/schemas';
import type { GetCurrentUser, ListUsers } from '../application/read-users';
import type { LoginUser } from '../application/login-user';
import type { LogoutUser } from '../application/logout-user';
import type { RequestPasswordReset, ResetPassword } from '../application/password-reset';
import type { RefreshSession } from '../application/refresh-session';
import type { RegisterUser } from '../application/register-user';
import type { SetUserPermissions } from '../application/set-user-permissions';
import {
  forgotPasswordSchema,
  listUsersQuery,
  loginSchema,
  permissionsSchema,
  refreshSchema,
  registerSchema,
  resetPasswordSchema,
  resolveMask,
} from './schemas';

export interface IdentityUseCases {
  register: RegisterUser;
  login: LoginUser;
  refresh: RefreshSession;
  logout: LogoutUser;
  me: GetCurrentUser;
  listUsers: ListUsers;
  setPermissions: SetUserPermissions;
  requestPasswordReset: RequestPasswordReset;
  resetPassword: ResetPassword;
}

export function createAuthRouter(uc: IdentityUseCases, authenticate: RequestHandler, limiter: RequestHandler): Router {
  const router = Router();

  router.post('/register', limiter, async (req, res) => {
    ok(res, await uc.register.execute(registerSchema.parse(req.body)), 201);
  });

  router.post('/login', limiter, async (req, res) => {
    ok(res, await uc.login.execute(loginSchema.parse(req.body)));
  });

  router.post('/refresh', limiter, async (req, res) => {
    ok(res, await uc.refresh.execute(refreshSchema.parse(req.body).refreshToken));
  });

  router.post('/logout', async (req, res) => {
    await uc.logout.execute(refreshSchema.parse(req.body).refreshToken);
    res.status(204).end();
  });

  router.get('/me', authenticate, async (req, res) => {
    ok(res, await uc.me.execute(principalOf(req)));
  });

  router.post('/forgot-password', limiter, async (req, res) => {
    await uc.requestPasswordReset.execute(forgotPasswordSchema.parse(req.body).email);
    ok(res, { message: 'Si un compte existe pour cet email, un message a été envoyé' }, 202);
  });

  router.post('/reset-password', limiter, async (req, res) => {
    await uc.resetPassword.execute(resetPasswordSchema.parse(req.body));
    ok(res, { message: 'Mot de passe mis à jour' });
  });

  return router;
}

export function createUsersRouter(uc: IdentityUseCases, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate);

  router.get('/', async (req, res) => {
    const query = listUsersQuery.parse(req.query);
    const page = await uc.listUsers.execute(principalOf(req), query);
    paginated(res, page.items, query, page.total);
  });

  router.put('/:id/permissions', async (req, res) => {
    const { id } = idParams.parse(req.params);
    const permissions = resolveMask(permissionsSchema.parse(req.body));
    ok(res, await uc.setPermissions.execute({ actor: principalOf(req), targetId: id, permissions }));
  });

  return router;
}
