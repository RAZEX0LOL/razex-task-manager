import { describe, expect, test } from 'bun:test';

import { getServerConfig, parseAllowedOrigins } from '../config.js';

describe('parseAllowedOrigins', () => {
  test('uses the local client by default', () => {
    expect(parseAllowedOrigins()).toEqual(['http://localhost:3000']);
  });

  test('normalizes, deduplicates and filters origins', () => {
    expect(parseAllowedOrigins(' https://app.example.com, http://localhost:3000, https://app.example.com '))
      .toEqual(['https://app.example.com', 'http://localhost:3000']);
  });
});

describe('getServerConfig', () => {
  test('returns validated runtime configuration', () => {
    expect(getServerConfig({
      MONGODB_URI: 'mongodb://localhost/tasks',
      JWT_SECRET: 'test-secret',
      PORT: '9000',
      CLIENT_ORIGINS: 'https://tasks.example.com',
    })).toEqual({
      allowedOrigins: ['https://tasks.example.com'],
      mongodbUri: 'mongodb://localhost/tasks',
      port: 9000,
    });
  });

  test('rejects missing secrets and invalid ports', () => {
    expect(() => getServerConfig({})).toThrow('MONGODB_URI, JWT_SECRET');
    expect(() => getServerConfig({
      MONGODB_URI: 'mongodb://localhost/tasks',
      JWT_SECRET: 'test-secret',
      PORT: 'invalid',
    })).toThrow('PORT must be an integer');
  });
});
