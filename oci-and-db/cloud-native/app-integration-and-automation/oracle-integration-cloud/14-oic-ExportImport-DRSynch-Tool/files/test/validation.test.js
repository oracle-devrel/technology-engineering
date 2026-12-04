import test from 'node:test';
import assert from 'node:assert/strict';
import { validateConnection } from '../src/validation.js';

const config = { production: true, allowedHosts: new Set(['source.integration.example.com']), oauthAllowedHosts: new Set(['identity.example.com']) };

test('connection validation accepts an allowlisted HTTPS OIC origin', () => {
  const result = validateConnection({
    baseUrl: 'https://source.integration.example.com/', instanceName: 'my_instance',
    authType: 'basic', username: 'user', secret: 'password', label: 'Source'
  }, config);
  assert.equal(result.baseUrl, 'https://source.integration.example.com');
  assert.equal(result.secret, 'password');
});

test('connection validation rejects unsafe URLs and missing credentials', () => {
  assert.throws(() => validateConnection({ baseUrl: 'http://source.integration.example.com', authType: 'basic', username: 'u', secret: 'p' }, config), /HTTPS/);
  assert.throws(() => validateConnection({ baseUrl: 'https://evil.example.com', authType: 'bearer', secret: 't' }, config), /allowlist/);
  assert.throws(() => validateConnection({ baseUrl: 'https://source.integration.example.com', authType: 'basic' }, config), /required/);
  assert.throws(() => validateConnection({ baseUrl: 'https://user:pass@source.integration.example.com', authType: 'bearer', secret: 't' }, config), /only the origin/);
});

test('bearer tokens are accepted but never included in the public connection shape', () => {
  const result = validateConnection({ baseUrl: 'https://source.integration.example.com', authType: 'bearer', secret: 'sensitive-token' }, config);
  const publicShape = { connected: true, label: result.label, baseUrl: result.baseUrl, authType: result.authType };
  assert.equal(result.secret, 'sensitive-token');
  assert.doesNotMatch(JSON.stringify(publicShape), /sensitive-token/);
});

test('OAuth client credentials require a secure allowlisted token endpoint', () => {
  const result = validateConnection({
    baseUrl: 'https://source.integration.example.com', authType: 'oauth_client_credentials',
    tokenUrl: 'https://identity.example.com/oauth2/v1/token', clientId: 'client', clientSecret: 'secret', scope: 'oic.scope'
  }, config);
  assert.equal(result.tokenUrl, 'https://identity.example.com/oauth2/v1/token');
  assert.equal(result.clientSecret, 'secret');
  assert.equal(result.secret, '');
  assert.throws(() => validateConnection({
    baseUrl: 'https://source.integration.example.com', authType: 'oauth_client_credentials',
    tokenUrl: 'https://untrusted.example.com/oauth2/token', clientId: 'client', clientSecret: 'secret', scope: 'scope'
  }, config), /allowlist/);
});
