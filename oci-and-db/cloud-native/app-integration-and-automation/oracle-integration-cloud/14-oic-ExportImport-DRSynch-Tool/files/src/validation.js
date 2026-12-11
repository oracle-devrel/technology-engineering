import net from 'node:net';
import { AppError } from './errors.js';

const PRIVATE_V4 = /^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;

function validateTokenUrl(value, config) {
  let url;
  try { url = new URL(String(value || '')); } catch {
    throw new AppError('Enter a valid OAuth token URL.', { code: 'VALIDATION_ERROR', status: 400 });
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new AppError('The OAuth token URL must use HTTPS and must not contain embedded credentials, query parameters, or a fragment.', { code: 'VALIDATION_ERROR', status: 400 });
  }
  const hostname = url.hostname.toLowerCase();
  if (net.isIP(hostname) && (PRIVATE_V4.test(hostname) || hostname === '::1')) {
    throw new AppError('Private and loopback token endpoint addresses are not allowed.', { code: 'VALIDATION_ERROR', status: 400 });
  }
  if (config.production && !config.oauthAllowedHosts?.size) {
    throw new AppError('OAuth token endpoints are disabled until OAUTH_ALLOWED_HOSTS is configured.', { code: 'OAUTH_HOSTS_NOT_CONFIGURED', status: 503 });
  }
  if (config.oauthAllowedHosts?.size && !config.oauthAllowedHosts.has(hostname)) {
    throw new AppError('This OAuth token hostname is not in the server allowlist.', { code: 'OAUTH_HOST_NOT_ALLOWED', status: 400 });
  }
  return url.toString();
}

export function validateConnection(input, config) {
  if (!input || typeof input !== 'object') throw new AppError('Connection details are required.', { code: 'VALIDATION_ERROR', status: 400 });
  let url;
  try { url = new URL(String(input.baseUrl || '')); } catch {
    throw new AppError('Enter a valid OIC instance URL.', { code: 'VALIDATION_ERROR', status: 400 });
  }
  if (url.username || url.password || url.search || url.hash || (url.pathname && url.pathname !== '/')) {
    throw new AppError('The instance URL must contain only the origin, without credentials, paths, or query parameters.', { code: 'VALIDATION_ERROR', status: 400 });
  }
  if (url.protocol !== 'https:' && !(config.production === false && ['localhost', '127.0.0.1'].includes(url.hostname))) {
    throw new AppError('OIC connections must use HTTPS.', { code: 'VALIDATION_ERROR', status: 400 });
  }
  const hostname = url.hostname.toLowerCase();
  if (net.isIP(hostname) && (PRIVATE_V4.test(hostname) || hostname === '::1')) {
    throw new AppError('Private and loopback IP addresses are not allowed.', { code: 'VALIDATION_ERROR', status: 400 });
  }
  if (config.allowedHosts.size && !config.allowedHosts.has(hostname)) {
    throw new AppError('This OIC hostname is not in the server allowlist.', { code: 'HOST_NOT_ALLOWED', status: 400 });
  }
  const instanceName = String(input.instanceName || '').trim();
  if (instanceName.length > 128 || !/^[\w.-]*$/.test(instanceName)) {
    throw new AppError('Service instance names may contain only letters, numbers, dot, dash, and underscore.', { code: 'VALIDATION_ERROR', status: 400 });
  }
  const authType = ['basic', 'bearer', 'oauth_client_credentials'].includes(input.authType) ? input.authType : 'basic';
  if (authType === 'basic' && (!input.username || !input.secret)) {
    throw new AppError('Username and password are required.', { code: 'VALIDATION_ERROR', status: 400 });
  }
  if (authType === 'bearer' && !input.secret) {
    throw new AppError('An access token is required.', { code: 'VALIDATION_ERROR', status: 400 });
  }
  if (authType === 'oauth_client_credentials' && (!input.tokenUrl || !input.clientId || !input.clientSecret || !input.scope)) {
    throw new AppError('Token URL, client ID, client secret, and scope are required.', { code: 'VALIDATION_ERROR', status: 400 });
  }
  if (String(input.secret).length > 16_384 || String(input.username || '').length > 512) {
    throw new AppError('Credential value is too long.', { code: 'VALIDATION_ERROR', status: 400 });
  }
  if (String(input.clientId || '').length > 2048 || String(input.clientSecret || '').length > 16_384 || String(input.scope || '').length > 4096) {
    throw new AppError('OAuth credential value is too long.', { code: 'VALIDATION_ERROR', status: 400 });
  }
  const connection = {
    baseUrl: url.origin,
    instanceName,
    authType,
    username: authType === 'basic' ? String(input.username) : '',
    secret: ['basic', 'bearer'].includes(authType) ? String(input.secret) : '',
    label: String(input.label || url.hostname).trim().slice(0, 80)
  };
  if (authType === 'oauth_client_credentials') {
    Object.assign(connection, {
      tokenUrl: validateTokenUrl(input.tokenUrl, config),
      clientId: String(input.clientId),
      clientSecret: String(input.clientSecret),
      scope: String(input.scope).trim()
    });
  }
  return connection;
}

export function validateArtifacts(items) {
  if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
    throw new AppError('Select between 1 and 100 artifacts.', { code: 'VALIDATION_ERROR', status: 400 });
  }
  return items.map(item => {
    if (!item || !['integration', 'project'].includes(item.type) || typeof item.id !== 'string' || !item.id || item.id.length > 512) {
      throw new AppError('One or more selected artifacts are invalid.', { code: 'VALIDATION_ERROR', status: 400 });
    }
    return { type: item.type, id: item.id, name: String(item.name || item.id).slice(0, 256), version: String(item.version || '').slice(0, 80) };
  });
}
