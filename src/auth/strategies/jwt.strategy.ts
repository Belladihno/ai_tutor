import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { InjectRepository } from '@nestjs/typeorm';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Repository } from 'typeorm';
import { AuthenticatedUser } from '../../common/types/auth.types';
import { EnvironmentVariables } from '../../config/config.types';
import { User } from '../../users/entities/user.entity';
import { JwtPayload } from '../interfaces/jwt-payload.interface';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService<EnvironmentVariables, true>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {
    const jwtConfig =
      configService.getOrThrow<EnvironmentVariables['jwt']>('jwt');

    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: jwtConfig.accessSecret,
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    const user = await this.userRepository.findOne({
      where: {
        id: payload.sub,
      },
    });

    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }

    return {
      id: user.id,
      sub: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      plan: user.plan,
      learningLevel: user.learningLevel,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}
