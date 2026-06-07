import { describe, it, expect, vi, beforeEach } from 'vitest';
import jwt from 'jsonwebtoken';
import { AuthService } from '../auth.service';
import type { AuthRepository } from '../auth.repository';
import { AppError } from '../../../shared/errors/AppError';

vi.mock('../../../config/env', () => ({
  env: { JWT_SECRET: 'test-secret-at-least-16-chars', NODE_ENV: 'test' },
}));

const makeRepo = (): AuthRepository =>
  ({
    findByEmail: vi.fn(),
    findByUsername: vi.fn(),
    findById: vi.fn(),
    createUser: vi.fn(),
    saveRefreshToken: vi.fn(),
    findRefreshToken: vi.fn(),
    deleteRefreshToken: vi.fn(),
    deleteUserRefreshTokens: vi.fn(),
  }) as unknown as AuthRepository;

const fakeUser = {
  id: 'user-uuid-1',
  email: 'alice@example.com',
  username: 'alice',
  password_hash: '',
  role: 'user',
  created_at: new Date(),
  updated_at: new Date(),
};

describe('AuthService.register', () => {
  let repo: AuthRepository;
  let service: AuthService;

  beforeEach(() => {
    repo = makeRepo();
    service = new AuthService(repo);
  });

  it('throws 409 EMAIL_TAKEN when email already exists', async () => {
    vi.mocked(repo.findByEmail).mockResolvedValue(fakeUser);
    vi.mocked(repo.findByUsername).mockResolvedValue(null);

    await expect(
      service.register({ email: 'alice@example.com', username: 'alice', password: 'Password1!' }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'EMAIL_TAKEN' });
  });

  it('throws 409 USERNAME_TAKEN when username already exists', async () => {
    vi.mocked(repo.findByEmail).mockResolvedValue(null);
    vi.mocked(repo.findByUsername).mockResolvedValue(fakeUser);

    await expect(
      service.register({ email: 'bob@example.com', username: 'alice', password: 'Password1!' }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'USERNAME_TAKEN' });
  });

  it('returns a token pair on success', async () => {
    vi.mocked(repo.findByEmail).mockResolvedValue(null);
    vi.mocked(repo.findByUsername).mockResolvedValue(null);
    vi.mocked(repo.createUser).mockResolvedValue(fakeUser);
    vi.mocked(repo.saveRefreshToken).mockResolvedValue(undefined);

    const result = await service.register({
      email: 'bob@example.com',
      username: 'bob',
      password: 'Password1!',
    });

    expect(result).toHaveProperty('accessToken');
    expect(result).toHaveProperty('refreshToken');
    expect(typeof result.accessToken).toBe('string');
    expect(typeof result.refreshToken).toBe('string');
  });
});

describe('AuthService.login', () => {
  let repo: AuthRepository;
  let service: AuthService;

  beforeEach(() => {
    repo = makeRepo();
    service = new AuthService(repo);
  });

  it('throws 401 INVALID_CREDENTIALS when user not found', async () => {
    vi.mocked(repo.findByEmail).mockResolvedValue(null);

    await expect(
      service.login({ email: 'nobody@example.com', password: 'Password1!' }),
    ).rejects.toMatchObject({ statusCode: 401, code: 'INVALID_CREDENTIALS' });
  });

  it('throws 401 INVALID_CREDENTIALS on wrong password', async () => {
    vi.mocked(repo.findByEmail).mockResolvedValue({
      ...fakeUser,
      // bcrypt hash of "CorrectPassword1!"
      password_hash: '$2a$12$invaliddummyhashfortesting00000',
    });

    await expect(
      service.login({ email: 'alice@example.com', password: 'WrongPassword!' }),
    ).rejects.toMatchObject({ statusCode: 401, code: 'INVALID_CREDENTIALS' });
  });
});

describe('AuthService.refresh', () => {
  let repo: AuthRepository;
  let service: AuthService;

  beforeEach(() => {
    repo = makeRepo();
    service = new AuthService(repo);
  });

  it('throws 401 when token not found in DB', async () => {
    vi.mocked(repo.findRefreshToken).mockResolvedValue(null);

    await expect(service.refresh('nonexistent-token')).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_REFRESH_TOKEN',
    });
  });

  it('throws 401 when token is expired', async () => {
    vi.mocked(repo.findRefreshToken).mockResolvedValue({
      user_id: 'user-uuid-1',
      expires_at: new Date(Date.now() - 1000),
    });

    await expect(service.refresh('expired-token')).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_REFRESH_TOKEN',
    });
  });

  it('rotates token and returns new pair', async () => {
    vi.mocked(repo.findRefreshToken).mockResolvedValue({
      user_id: 'user-uuid-1',
      expires_at: new Date(Date.now() + 86_400_000),
    });
    vi.mocked(repo.deleteRefreshToken).mockResolvedValue(undefined);
    vi.mocked(repo.findById).mockResolvedValue(fakeUser);
    vi.mocked(repo.saveRefreshToken).mockResolvedValue(undefined);

    const result = await service.refresh('valid-token');

    expect(vi.mocked(repo.deleteRefreshToken)).toHaveBeenCalledOnce();
    expect(result).toHaveProperty('accessToken');
    expect(result).toHaveProperty('refreshToken');
  });
});

describe('AuthService.verifyAccessToken', () => {
  let service: AuthService;

  beforeEach(() => {
    service = new AuthService(makeRepo());
  });

  it('throws 401 for a garbage token', () => {
    expect(() => service.verifyAccessToken('not.a.jwt')).toThrow(AppError);
  });

  it('throws 401 for a token signed with wrong secret', () => {
    const badToken = jwt.sign({ sub: '1', email: 'x', username: 'x' }, 'wrong-secret');
    expect(() => service.verifyAccessToken(badToken)).toThrow(AppError);
  });
});
