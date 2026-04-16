import { google } from 'googleapis';
import { OAuth2Client } from 'google-auth-library';
import { vaultGet, vaultSet } from '../vault/service';
import { createLogger } from '../logger';

const log = createLogger('gmail-auth');

const SCOPES = [
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.modify',
];

const VAULT_KEY_REFRESH = 'GMAIL_REFRESH_TOKEN';
const VAULT_KEY_ACCESS = 'GMAIL_ACCESS_TOKEN';
const VAULT_KEY_EXPIRY = 'GMAIL_TOKEN_EXPIRY';

function getClientCredentials(): { clientId: string; clientSecret: string } | null {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

export function createOAuth2Client(): OAuth2Client | null {
  const creds = getClientCredentials();
  if (!creds) return null;
  return new google.auth.OAuth2(
    creds.clientId,
    creds.clientSecret,
    'urn:ietf:wg:oauth:2.0:oob',
  );
}

export function getAuthUrl(): string | null {
  const client = createOAuth2Client();
  if (!client) return null;
  return client.generateAuthUrl({
    access_type: 'offline',
    scope: SCOPES,
    prompt: 'consent',
  });
}

export async function exchangeCode(code: string): Promise<boolean> {
  const client = createOAuth2Client();
  if (!client) return false;
  try {
    const { tokens } = await client.getToken(code);
    if (tokens.refresh_token) {
      await vaultSet(VAULT_KEY_REFRESH, tokens.refresh_token, 'system');
    }
    if (tokens.access_token) {
      await vaultSet(VAULT_KEY_ACCESS, tokens.access_token, 'system');
    }
    if (tokens.expiry_date) {
      await vaultSet(VAULT_KEY_EXPIRY, String(tokens.expiry_date), 'system');
    }
    log.info('Gmail OAuth tokens stored');
    return true;
  } catch (err) {
    log.error({ err }, 'Failed to exchange OAuth code');
    return false;
  }
}

export async function getAuthenticatedClient(): Promise<OAuth2Client | null> {
  const client = createOAuth2Client();
  if (!client) return null;

  const refreshToken = await vaultGet(VAULT_KEY_REFRESH);
  if (!refreshToken) return null;

  client.setCredentials({ refresh_token: refreshToken });

  const expiryStr = await vaultGet(VAULT_KEY_EXPIRY);
  const accessToken = await vaultGet(VAULT_KEY_ACCESS);
  const expiry = expiryStr ? parseInt(expiryStr, 10) : 0;

  if (accessToken && expiry > Date.now() + 60000) {
    client.setCredentials({
      refresh_token: refreshToken,
      access_token: accessToken,
      expiry_date: expiry,
    });
  } else {
    try {
      const { credentials } = await client.refreshAccessToken();
      if (credentials.access_token) {
        await vaultSet(VAULT_KEY_ACCESS, credentials.access_token, 'system');
      }
      if (credentials.expiry_date) {
        await vaultSet(VAULT_KEY_EXPIRY, String(credentials.expiry_date), 'system');
      }
      client.setCredentials(credentials);
    } catch (err) {
      log.error({ err }, 'Failed to refresh access token');
      return null;
    }
  }

  return client;
}

export async function isGmailConnected(): Promise<boolean> {
  const refreshToken = await vaultGet(VAULT_KEY_REFRESH);
  return !!refreshToken;
}
