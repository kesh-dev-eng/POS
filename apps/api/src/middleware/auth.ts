import type { FastifyReply, FastifyRequest } from 'fastify';
import type { PermissionCode } from '@pos/shared';
import { verifyAccessToken, type AccessTokenPayload } from '../lib/jwt.js';

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: AccessTokenPayload;
  }
}

export async function authenticate(request: FastifyRequest, reply: FastifyReply) {
  const header = request.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return reply.code(401).send({ error: 'Unauthorized', message: 'Missing bearer token' });
  }

  const token = header.slice('Bearer '.length).trim();
  try {
    request.authUser = verifyAccessToken(token);
  } catch {
    return reply.code(401).send({ error: 'Unauthorized', message: 'Invalid or expired token' });
  }
}

export function requirePermission(permission: PermissionCode) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.authUser) {
      return reply.code(401).send({ error: 'Unauthorized', message: 'Authentication required' });
    }
    if (!request.authUser.permissions.includes(permission)) {
      return reply.code(403).send({
        error: 'Forbidden',
        message: `Missing required permission: ${permission}`,
      });
    }
  };
}
