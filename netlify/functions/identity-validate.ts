// Netlify Function: valida tokens JWT emitidos pelo Netlify Identity.
// Em produção no Netlify, o runtime decodifica e verifica automaticamente
// o cabeçalho Authorization: Bearer <jwt> em context.clientContext.user.

interface NetlifyContext {
  clientContext?: {
    user?: {
      sub: string;
      email?: string;
      user_metadata?: {
        full_name?: string;
      };
      app_metadata?: {
        roles?: string[];
      };
    };
  };
}

interface NetlifyEvent {
  httpMethod: string;
  headers: Record<string, string | undefined>;
}

export async function handler(event: NetlifyEvent, context: NetlifyContext) {
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: {
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      },
      body: '',
    };
  }

  const user = context.clientContext?.user;
  if (!user) {
    return {
      statusCode: 401,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        authenticated: false,
        error: 'Token Netlify Identity ausente ou inválido.',
      }),
    };
  }

  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      authenticated: true,
      provider: 'netlify-identity',
      user: {
        id: user.sub,
        email: user.email || '',
        name: user.user_metadata?.full_name || user.email || 'Editor Netlify',
        roles: user.app_metadata?.roles || ['editor'],
      },
    }),
  };
}
