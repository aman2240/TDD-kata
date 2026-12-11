process.env.CORS_ORIGIN = 'https://tickets.example.com, https://www.tickets.example.com';

const request = require('supertest');
const { createApp } = require('../src/app');
const { isOriginAllowed } = require('../src/middleware/cors.middleware');

const app = createApp();

describe('cors', () => {
  it('matches exact origins and supports a wildcard', () => {
    expect(isOriginAllowed('https://tickets.example.com', ['https://tickets.example.com'])).toBe(
      true
    );
    expect(isOriginAllowed('https://evil.example.com', ['https://tickets.example.com'])).toBe(
      false
    );
    expect(isOriginAllowed('https://anything.example.com', ['*'])).toBe(true);
    expect(isOriginAllowed(undefined, ['*'])).toBe(false);
  });

  it('ignores trailing slashes when matching origins', () => {
    expect(
      isOriginAllowed('https://eventfronte.netlify.app', [
        'https://eventfronte.netlify.app/',
      ])
    ).toBe(true);
    expect(
      isOriginAllowed('https://eventfronte.netlify.app/', [
        'https://eventfronte.netlify.app',
      ])
    ).toBe(true);
    expect(
      isOriginAllowed('https://eventfronte.netlify.app.evil.com', [
        'https://eventfronte.netlify.app/',
      ])
    ).toBe(false);
  });

  it('allows a configured origin', async () => {
    const response = await request(app)
      .get('/api/health')
      .set('Origin', 'https://tickets.example.com');

    expect(response.status).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBe('https://tickets.example.com');
  });

  it('does not send an allow-origin header for an unknown origin', async () => {
    const response = await request(app)
      .get('/api/health')
      .set('Origin', 'https://evil.example.com');

    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('answers preflight requests for allowed origins', async () => {
    const response = await request(app)
      .options('/api/events')
      .set('Origin', 'https://tickets.example.com')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'authorization,content-type');

    expect(response.status).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe('https://tickets.example.com');
    expect(response.headers['access-control-allow-methods']).toContain('POST');
    expect(response.headers['access-control-allow-headers']).toMatch(/authorization/i);
  });
});
