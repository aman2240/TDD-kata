import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app';
import { config } from '../src/config';
import { closeMongo, connectMongo, databaseNameFromUri, getDb } from '../src/db/pool';
import { dropAllCollections, runMigrations } from '../src/db/migrate';

const uri = process.env.TEST_MONGODB_URI;
const app = createApp();

const validUser = {
  email: 'alice@example.com',
  password: 'supersecret123',
};

beforeAll(async () => {
  if (!uri) {
    throw new Error('TEST_MONGODB_URI must be set to run the auth tests.');
  }

  const databaseName = databaseNameFromUri(uri);
  if (!databaseName.includes('test')) {
    throw new Error(
      `Refusing to run destructive tests against "${databaseName}". Use a test database.`
    );
  }

  await connectMongo(uri);
  await dropAllCollections();
  await runMigrations();
});

beforeEach(async () => {
  await getDb().collection('users').deleteMany({});
  await getDb().collection('bookings').deleteMany({});
});

afterAll(async () => {
  await dropAllCollections();
  await closeMongo();
});

async function registerUser(overrides: Record<string, unknown> = {}) {
  return request(app)
    .post('/api/auth/register')
    .send({ ...validUser, ...overrides });
}

describe('POST /api/auth/register', () => {
  it('registers a customer, hashes the password, and returns a JWT', async () => {
    const response = await registerUser();

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      user: {
        email: validUser.email,
        role: 'customer',
      },
    });
    expect(response.body.user.id).toEqual(expect.any(String));
    expect(response.body.user.password_hash).toBeUndefined();
    expect(response.body.token).toEqual(expect.any(String));

    const stored = await getDb().collection('users').findOne({ email: validUser.email });
    expect(stored).not.toBeNull();
    expect(stored!.password_hash).not.toBe(validUser.password);
    expect(await bcrypt.compare(validUser.password, stored!.password_hash)).toBe(true);

    const payload = jwt.verify(response.body.token, config.jwtSecret) as jwt.JwtPayload;
    expect(payload.sub).toBe(response.body.user.id);
    expect(payload.email).toBe(validUser.email);
    expect(payload.role).toBe('customer');
  });

  it('normalizes email casing and whitespace', async () => {
    const response = await registerUser({ email: '  Alice@Example.COM ' });

    expect(response.status).toBe(201);
    expect(response.body.user.email).toBe('alice@example.com');

    const stored = await getDb().collection('users').findOne({ email: 'alice@example.com' });
    expect(stored).not.toBeNull();
  });

  it('rejects a duplicate email with 409', async () => {
    await registerUser();

    const response = await registerUser({ password: 'anothersecret123' });

    expect(response.status).toBe(409);
    expect(response.body.error).toMatch(/already registered/i);
  });

  it('rejects an invalid email address with 400', async () => {
    const response = await registerUser({ email: 'not-an-email' });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/email/i);
  });

  it('rejects a password shorter than 8 characters with 400', async () => {
    const response = await registerUser({ password: 'short12' });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/password/i);
  });

  it('rejects a request without a password with 400', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ email: validUser.email });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/password/i);
  });

  it('never grants the admin role from public registration', async () => {
    const response = await registerUser({ role: 'admin' });

    expect(response.status).toBe(201);
    expect(response.body.user.role).toBe('customer');

    const stored = await getDb().collection('users').findOne({ email: validUser.email });
    expect(stored!.role).toBe('customer');
  });
});

describe('POST /api/auth/login', () => {
  it('returns a JWT for valid credentials', async () => {
    await registerUser();

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: validUser.email, password: validUser.password });

    expect(response.status).toBe(200);
    expect(response.body.user).toMatchObject({
      email: validUser.email,
      role: 'customer',
    });
    expect(response.body.token).toEqual(expect.any(String));

    const payload = jwt.verify(response.body.token, config.jwtSecret) as jwt.JwtPayload;
    expect(payload.sub).toBe(response.body.user.id);
    expect(payload.email).toBe(validUser.email);
    expect(payload.role).toBe('customer');
  });

  it('normalizes email casing on login', async () => {
    await registerUser();

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: '  ALICE@example.com ', password: validUser.password });

    expect(response.status).toBe(200);
    expect(response.body.user.email).toBe(validUser.email);
  });

  it('rejects a wrong password with 401', async () => {
    await registerUser();

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: validUser.email, password: 'wrong-password' });

    expect(response.status).toBe(401);
    expect(response.body.error).toMatch(/invalid email or password/i);
  });

  it('rejects an unknown email with 401', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'unknown@example.com', password: validUser.password });

    expect(response.status).toBe(401);
    expect(response.body.error).toMatch(/invalid email or password/i);
  });

  it('rejects a request without credentials with 400', async () => {
    const response = await request(app).post('/api/auth/login').send({});

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/required/i);
  });
});
