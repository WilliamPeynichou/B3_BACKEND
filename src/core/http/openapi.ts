export const openApiSpec = {
  openapi: '3.0.3',
  info: { title: 'Express API', version: '1.0.0', description: 'Catalogue produits, authentification JWT avec rotation des refresh tokens, permissions en bitmask 64 bits.' },
  servers: [{ url: '/api' }],
  components: {
    securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    schemas: {
      Error: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          error: {
            type: 'object',
            properties: {
              code: { type: 'string', enum: ['VALIDATION_ERROR', 'UNAUTHENTICATED', 'FORBIDDEN', 'NOT_FOUND', 'CONFLICT', 'RATE_LIMITED', 'INTERNAL_ERROR'] },
              message: { type: 'string' },
              fields: { type: 'array', items: { type: 'object', properties: { field: { type: 'string' }, message: { type: 'string' } } } },
              requestId: { type: 'string' },
            },
          },
        },
      },
      User: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          email: { type: 'string' },
          firstname: { type: 'string' },
          lastname: { type: 'string' },
          role: { type: 'string', enum: ['user', 'moderator', 'admin'] },
          permissions: { type: 'string', description: 'Masque 64 bits en décimal', example: '3' },
          permissionNames: { type: 'array', items: { type: 'string' } },
        },
      },
      Session: {
        type: 'object',
        properties: {
          user: { $ref: '#/components/schemas/User' },
          accessToken: { type: 'string' },
          refreshToken: { type: 'string' },
          tokenType: { type: 'string', example: 'Bearer' },
          expiresIn: { type: 'integer', description: 'secondes' },
        },
      },
      Product: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          name: { type: 'string' },
          price: { type: 'number' },
          img: { type: 'string', nullable: true },
          ownerId: { type: 'integer', nullable: true },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
    },
    responses: {
      Error: { description: 'Erreur', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
    },
  },
  paths: {
    '/health': { get: { tags: ['system'], summary: 'Santé et connexion base', responses: { '200': { description: 'ok' }, '503': { description: 'base indisponible' } } } },
    '/auth/register': {
      post: {
        tags: ['auth'],
        summary: 'Inscription',
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['email', 'password', 'firstname', 'lastname'], properties: { email: { type: 'string' }, password: { type: 'string' }, firstname: { type: 'string' }, lastname: { type: 'string' } } } } } },
        responses: { '201': { description: 'Session créée', content: { 'application/json': { schema: { $ref: '#/components/schemas/Session' } } } }, '400': { $ref: '#/components/responses/Error' }, '409': { $ref: '#/components/responses/Error' } },
      },
    },
    '/auth/login': {
      post: {
        tags: ['auth'],
        summary: 'Connexion (verrouillage après 5 échecs)',
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['email', 'password'], properties: { email: { type: 'string' }, password: { type: 'string' } } } } } },
        responses: { '200': { description: 'Session', content: { 'application/json': { schema: { $ref: '#/components/schemas/Session' } } } }, '401': { $ref: '#/components/responses/Error' }, '403': { $ref: '#/components/responses/Error' } },
      },
    },
    '/auth/refresh': {
      post: {
        tags: ['auth'],
        summary: 'Rotation du refresh token (rejeu = famille révoquée)',
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['refreshToken'], properties: { refreshToken: { type: 'string' } } } } } },
        responses: { '200': { description: 'Nouvelle session' }, '401': { $ref: '#/components/responses/Error' } },
      },
    },
    '/auth/logout': {
      post: {
        tags: ['auth'],
        summary: 'Révoque la session (idempotent)',
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['refreshToken'], properties: { refreshToken: { type: 'string' } } } } } },
        responses: { '204': { description: 'Déconnecté' } },
      },
    },
    '/auth/me': { get: { tags: ['auth'], summary: 'Utilisateur courant', security: [{ bearer: [] }], responses: { '200': { description: 'Utilisateur' }, '401': { $ref: '#/components/responses/Error' } } } },
    '/auth/forgot-password': {
      post: {
        tags: ['auth'],
        summary: 'Demande de réinitialisation (réponse identique si le compte existe ou non)',
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['email'], properties: { email: { type: 'string' } } } } } },
        responses: { '202': { description: 'Accepté' } },
      },
    },
    '/auth/reset-password': {
      post: {
        tags: ['auth'],
        summary: 'Nouveau mot de passe (révoque toutes les sessions)',
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['token', 'password'], properties: { token: { type: 'string' }, password: { type: 'string' } } } } } },
        responses: { '200': { description: 'Mis à jour' }, '400': { $ref: '#/components/responses/Error' } },
      },
    },
    '/users': {
      get: {
        tags: ['users'],
        summary: 'Liste des utilisateurs (USER_READ)',
        security: [{ bearer: [] }],
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20, maximum: 100 } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
        ],
        responses: { '200': { description: 'Page' }, '403': { $ref: '#/components/responses/Error' } },
      },
    },
    '/users/{id}/permissions': {
      put: {
        tags: ['users'],
        summary: 'Modifier les droits (ROLE_MANAGE, sans escalade de privilèges)',
        security: [{ bearer: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          description: 'Exactement un des trois champs',
          content: { 'application/json': { schema: { type: 'object', properties: { role: { type: 'string', enum: ['user', 'moderator', 'admin'] }, permissions: { type: 'array', items: { type: 'string', enum: ['PRODUCT_CREATE', 'PRODUCT_UPDATE_OWN', 'PRODUCT_DELETE', 'USER_READ', 'ROLE_MANAGE'] } }, mask: { type: 'string', example: '31' } } } } },
        },
        responses: { '200': { description: 'Utilisateur mis à jour' }, '403': { $ref: '#/components/responses/Error' }, '404': { $ref: '#/components/responses/Error' } },
      },
    },
    '/products': {
      get: {
        tags: ['products'],
        summary: 'Liste paginée avec recherche, filtre de prix et tri',
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20, maximum: 100 } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'minPrice', in: 'query', schema: { type: 'number' } },
          { name: 'maxPrice', in: 'query', schema: { type: 'number' } },
          { name: 'sort', in: 'query', schema: { type: 'string', enum: ['newest', 'oldest', 'price_asc', 'price_desc', 'name'], default: 'newest' } },
        ],
        responses: { '200': { description: 'Page de produits' } },
      },
      post: {
        tags: ['products'],
        summary: 'Créer un produit (PRODUCT_CREATE), image optionnelle',
        security: [{ bearer: [] }],
        requestBody: { required: true, content: { 'multipart/form-data': { schema: { type: 'object', required: ['name', 'price'], properties: { name: { type: 'string' }, price: { type: 'number' }, image: { type: 'string', format: 'binary' } } } } } },
        responses: { '201': { description: 'Créé', content: { 'application/json': { schema: { $ref: '#/components/schemas/Product' } } } }, '400': { $ref: '#/components/responses/Error' }, '403': { $ref: '#/components/responses/Error' } },
      },
    },
    '/products/{id}': {
      get: { tags: ['products'], summary: 'Détail', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], responses: { '200': { description: 'Produit' }, '404': { $ref: '#/components/responses/Error' } } },
      put: {
        tags: ['products'],
        summary: 'Modifier (créateur uniquement)',
        security: [{ bearer: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: { required: true, content: { 'multipart/form-data': { schema: { type: 'object', required: ['name', 'price'], properties: { name: { type: 'string' }, price: { type: 'number' }, image: { type: 'string', format: 'binary' } } } } } },
        responses: { '200': { description: 'Modifié' }, '403': { $ref: '#/components/responses/Error' }, '404': { $ref: '#/components/responses/Error' } },
      },
      delete: {
        tags: ['products'],
        summary: 'Supprimer (PRODUCT_DELETE)',
        security: [{ bearer: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { '204': { description: 'Supprimé' }, '403': { $ref: '#/components/responses/Error' }, '404': { $ref: '#/components/responses/Error' } },
      },
    },
  },
} as const;
