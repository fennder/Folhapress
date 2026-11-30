import crypto from 'node:crypto';

interface NetlifyEvent {
  httpMethod: string;
  headers: Record<string, string | undefined>;
  body: string | null;
}

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  return process.env.CMS_JWT_SECRET || EPHEMERAL_SECRET;
}

function signToken(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${header}.${body}`)
    .digest('base64url');
  return `${header}.${body}.${signature}`;
}

function verifyToken(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, signature] = parts;
  const expected = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${header}.${body}`)
    .digest('base64url');

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Record<string, unknown>;
    if (typeof parsed.exp === 'number' && Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function timingSafeMatch(input: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export async function handler(event: NetlifyEvent) {
  const jsonHeaders = { 'Content-Type': 'application/json' };

  if (event.httpMethod === 'GET') {
    const authHeader = event.headers.authorization || event.headers.Authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const claims = token ? verifyToken(token) : null;
    if (!claims) {
      return {
        statusCode: 401,
        headers: jsonHeaders,
        body: JSON.stringify({ authenticated: false }),
      };
    }
    return {
      statusCode: 200,
      headers: jsonHeaders,
      body: JSON.stringify({ authenticated: true, user: claims }),
    };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: jsonHeaders,
      body: JSON.stringify({ error: 'Método não permitido.' }),
    };
  }

  const configuredPasscode = process.env.ADMIN_PASSCODE || '';
  const configuredEmail = process.env.ADMIN_EMAIL || 'admin@folhapress.local';

  if (!configuredPasscode) {
    return {
      statusCode: 503,
      headers: jsonHeaders,
      body: JSON.stringify({
        error: 'Defina ADMIN_PASSCODE nas variáveis de ambiente do Netlify para ativar o login independente serverless.',
      }),
    };
  }

  let parsedBody: { email?: string; password?: string } = {};
  try {
    parsedBody = event.body ? JSON.parse(event.body) : {};
  } catch {
    return {
      statusCode: 400,
      headers: jsonHeaders,
      body: JSON.stringify({ error: 'JSON inválido.' }),
    };
  }

  const email = (parsedBody.email || '').trim().toLowerCase();
  const password = parsedBody.password || '';

  if (!email || !password) {
    return {
      statusCode: 400,
      headers: jsonHeaders,
      body: JSON.stringify({ error: 'Informe e-mail e senha.' }),
    };
  }

  const emailMatches = !process.env.ADMIN_EMAIL || email === configuredEmail.toLowerCase();
  if (!emailMatches || !timingSafeMatch(password, configuredPasscode)) {
    return {
      statusCode: 401,
      headers: jsonHeaders,
      body: JSON.stringify({ error: 'Credenciais independentes inválidas.' }),
    };
  }

  const exp = Date.now() + 1000 * 60 * 60 * 12;
  const user = {
    id: 'independent-admin',
    email,
    name: 'Administrador',
    role: 'admin',
    provider: 'independent',
    exp,
  };

  return {
    statusCode: 200,
    headers: jsonHeaders,
    body: JSON.stringify({
      token: signToken(user),
      user,
    }),
  };
}
