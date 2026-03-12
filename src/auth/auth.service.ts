import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'crypto';
import { Repository } from 'typeorm';
import { UserPlan, UserRole } from '../common/types/user.types';
import { ExpiredResetTokenException } from '../common/exceptions/expired-reset-token.exception';
import { InvalidResetTokenException } from '../common/exceptions/invalid-reset-token.exception';
import { EnvironmentVariables } from '../config/config.types';
import { EmailService } from '../email/email.service';
import { User } from '../users/entities/user.entity';
import {
  PASSWORD_RESET_TOKEN_TTL_MINUTES,
  PASSWORD_SALT_ROUNDS,
} from './auth.constants';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDto } from './dto/register.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { JwtPayload } from './interfaces/jwt-payload.interface';

interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

interface ForgotPasswordResult {
  resetToken?: string;
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService<EnvironmentVariables, true>,
    private readonly emailService: EmailService,
  ) {}

  async register(registerDto: RegisterDto): Promise<User> {
    const email = this.normalizeEmail(registerDto.email);
    const name = this.sanitizeText(registerDto.name);

    if (name.length < 2) {
      throw new BadRequestException({
        code: 'INVALID_NAME',
        message: 'Name must contain at least 2 visible characters',
      });
    }

    const existingUser = await this.userRepository.findOne({
      where: {
        email,
      },
    });

    if (existingUser) {
      throw new ConflictException({
        code: 'EMAIL_ALREADY_IN_USE',
        message: 'An account with this email already exists',
      });
    }

    const passwordHash = await bcrypt.hash(
      registerDto.password,
      PASSWORD_SALT_ROUNDS,
    );

    const user = this.userRepository.create({
      name,
      email,
      passwordHash,
      role: UserRole.USER,
      plan: UserPlan.FREE,
      learningLevel: registerDto.learningLevel,
    });

    const savedUser = await this.userRepository.save(user);

    await this.emailService.sendWelcomeEmail({
      to: savedUser.email,
      name: savedUser.name,
    });

    return savedUser;
  }

  async login(loginDto: LoginDto): Promise<{ user: User; tokens: AuthTokens }> {
    const user = await this.validateUserCredentials(loginDto);
    const tokens = await this.generateTokens(user);

    await this.storeRefreshToken(user.id, tokens.refreshToken);

    return {
      user,
      tokens,
    };
  }

  async refreshTokens(
    refreshTokenDto: RefreshTokenDto,
  ): Promise<{ accessToken: string }> {
    const jwtConfig =
      this.configService.getOrThrow<EnvironmentVariables['jwt']>('jwt');

    let payload: JwtPayload;

    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(
        refreshTokenDto.refreshToken,
        {
          secret: jwtConfig.refreshSecret,
        },
      );
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const user = await this.userRepository.findOne({
      where: {
        id: payload.sub,
      },
    });

    if (!user?.refreshTokenHash) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const refreshTokenMatches = await bcrypt.compare(
      refreshTokenDto.refreshToken,
      user.refreshTokenHash,
    );

    if (!refreshTokenMatches) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const accessToken = await this.signAccessToken(user);

    return {
      accessToken,
    };
  }

  async logout(userId: string): Promise<void> {
    await this.userRepository.update(
      {
        id: userId,
      },
      {
        refreshTokenHash: null,
      },
    );
  }

  async requestPasswordReset(
    forgotPasswordDto: ForgotPasswordDto,
  ): Promise<ForgotPasswordResult> {
    const user = await this.userRepository.findOne({
      where: {
        email: this.normalizeEmail(forgotPasswordDto.email),
      },
    });

    if (!user) {
      return {};
    }

    const resetToken = randomBytes(32).toString('hex');
    const passwordResetTokenHash = this.hashResetToken(resetToken);
    const passwordResetExpiresAt = new Date(
      Date.now() + PASSWORD_RESET_TOKEN_TTL_MINUTES * 60 * 1000,
    );

    user.passwordResetTokenHash = passwordResetTokenHash;
    user.passwordResetExpiresAt = passwordResetExpiresAt;

    await this.userRepository.save(user);

    const appConfig =
      this.configService.getOrThrow<EnvironmentVariables['app']>('app');
    const resetLink = `${appConfig.url}/reset-password?token=${encodeURIComponent(resetToken)}`;

    await this.emailService.sendPasswordResetEmail({
      to: user.email,
      name: user.name,
      resetLink,
      expiresInMinutes: PASSWORD_RESET_TOKEN_TTL_MINUTES,
    });

    if (appConfig.nodeEnv === 'production' || !appConfig.exposeResetTokens) {
      return {};
    }

    return {
      resetToken,
    };
  }

  async resetPassword(resetPasswordDto: ResetPasswordDto): Promise<void> {
    const tokenHash = this.hashResetToken(resetPasswordDto.token);
    const user = await this.userRepository.findOne({
      where: {
        passwordResetTokenHash: tokenHash,
      },
    });

    if (!user) {
      throw new InvalidResetTokenException();
    }

    if (
      !user.passwordResetExpiresAt ||
      user.passwordResetExpiresAt.getTime() < Date.now()
    ) {
      throw new ExpiredResetTokenException();
    }

    user.passwordHash = await bcrypt.hash(
      resetPasswordDto.password,
      PASSWORD_SALT_ROUNDS,
    );
    user.refreshTokenHash = null;
    user.passwordResetTokenHash = null;
    user.passwordResetExpiresAt = null;

    await this.userRepository.save(user);
  }

  async getCurrentUser(userId: string): Promise<User> {
    const user = await this.userRepository.findOne({
      where: {
        id: userId,
      },
    });

    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }

    return user;
  }

  private async validateUserCredentials(loginDto: LoginDto): Promise<User> {
    const user = await this.userRepository.findOne({
      where: {
        email: this.normalizeEmail(loginDto.email),
      },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const passwordMatches = await bcrypt.compare(
      loginDto.password,
      user.passwordHash,
    );

    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return user;
  }

  private async generateTokens(user: User): Promise<AuthTokens> {
    const [accessToken, refreshToken] = await Promise.all([
      this.signAccessToken(user),
      this.signRefreshToken(user),
    ]);

    return {
      accessToken,
      refreshToken,
    };
  }

  private async signAccessToken(user: User): Promise<string> {
    const jwtConfig =
      this.configService.getOrThrow<EnvironmentVariables['jwt']>('jwt');

    return this.jwtService.signAsync(this.buildJwtPayload(user), {
      secret: jwtConfig.accessSecret,
      expiresIn: jwtConfig.accessExpiresIn,
    });
  }

  private async signRefreshToken(user: User): Promise<string> {
    const jwtConfig =
      this.configService.getOrThrow<EnvironmentVariables['jwt']>('jwt');

    return this.jwtService.signAsync(this.buildJwtPayload(user), {
      secret: jwtConfig.refreshSecret,
      expiresIn: jwtConfig.refreshExpiresIn,
    });
  }

  private buildJwtPayload(user: User): JwtPayload {
    return {
      sub: user.id,
      email: user.email,
      role: user.role,
      plan: user.plan,
      learningLevel: user.learningLevel,
    };
  }

  private async storeRefreshToken(
    userId: string,
    refreshToken: string,
  ): Promise<void> {
    const refreshTokenHash = await bcrypt.hash(
      refreshToken,
      PASSWORD_SALT_ROUNDS,
    );

    await this.userRepository.update(
      {
        id: userId,
      },
      {
        refreshTokenHash,
      },
    );
  }

  private hashResetToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  private sanitizeText(value: string): string {
    return value
      .replace(/<[^>]*>/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
}
