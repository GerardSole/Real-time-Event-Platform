import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { AppError } from '../../shared/errors/AppError';
import { AuthRepository } from './auth.repository';
import { JwtPayload, LoginInput, RegisterInput, TokenPair, UserRecord } from './auth.types';

const BCRYPT_ROUNDS = 12;
const ACCESS_TOKEN_TTL = '15m';
const REFRESH_TOKEN_TTL_DAYS = 7;

export class AuthService {
  constructor(private readonly repo: AuthRepository) {}

  async register(input: RegisterInput): Promise<TokenPair> {
    const [existingEmail, existingUsername] = await Promise.all([
      this.repo.findByEmail(input.email),
      this.repo.findByUsername(input.username),
    ]);

    if (existingEmail) throw new AppError(409, 'Email already registered', 'EMAIL_TAKEN');
    if (existingUsername) throw new AppError(409, 'Username already taken', 'USERNAME_TAKEN');

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
    const user = await this.repo.createUser({ email: input.email, username: input.username, passwordHash });

    return this.issueTokenPair(user);
  }

  async login(input: LoginInput): Promise<TokenPair> {
    const user = await this.repo.findByEmail(input.email);
    if (!user) throw new AppError(401, 'Invalid credentials', 'INVALID_CREDENTIALS');

    const valid = await bcrypt.compare(input.password, user.password_hash);
    if (!valid) throw new AppError(401, 'Invalid credentials', 'INVALID_CREDENTIALS');

    return this.issueTokenPair(user);
  }

  async refresh(rawToken: string): Promise<TokenPair> {
    const tokenHash = this.hashToken(rawToken);
    const stored = await this.repo.findRefreshToken(tokenHash);

    if (!stored || stored.expires_at < new Date()) {
      throw new AppError(401, 'Invalid or expired refresh token', 'INVALID_REFRESH_TOKEN');
    }

    // rotate: delete old token before issuing new pair
    await this.repo.deleteRefreshToken(tokenHash);

    const user = await this.repo.findById(stored.user_id);
    if (!user) throw new AppError(401, 'User not found', 'USER_NOT_FOUND');

    return this.issueTokenPair(user);
  }

  async logout(rawToken: string): Promise<void> {
    await this.repo.deleteRefreshToken(this.hashToken(rawToken));
  }

  verifyAccessToken(token: string): JwtPayload {
    try {
      return jwt.verify(token, env.JWT_SECRET) as JwtPayload;
    } catch {
      throw new AppError(401, 'Invalid or expired token', 'INVALID_TOKEN');
    }
  }

  private async issueTokenPair(user: UserRecord): Promise<TokenPair> {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      username: user.username,
      role: user.role ?? 'user',
    };
    const accessToken = jwt.sign(payload, env.JWT_SECRET, { expiresIn: ACCESS_TOKEN_TTL });

    const rawRefresh = crypto.randomBytes(40).toString('hex');
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + REFRESH_TOKEN_TTL_DAYS);
    await this.repo.saveRefreshToken(user.id, this.hashToken(rawRefresh), expiresAt);

    return { accessToken, refreshToken: rawRefresh };
  }

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }
}
