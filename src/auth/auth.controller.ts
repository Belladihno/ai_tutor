import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../common/types/auth.types';
import { requireAuthenticatedUserId } from '../common/utils/auth.utils';
import { CurrentUser } from './decorators/current-user.decorator';
import { Public } from './decorators/public.decorator';
import { AuthService } from './auth.service';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDto } from './dto/register.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';

interface SuccessResponse<T> {
  success: true;
  data: T;
  message: string;
  timestamp: string;
}

const success = <T>(data: T, message: string): SuccessResponse<T> => ({
  success: true,
  data,
  message,
  timestamp: new Date().toISOString(),
});

@Controller('api/v1/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('register')
  async register(
    @Body() registerDto: RegisterDto,
  ): Promise<SuccessResponse<unknown>> {
    const user = await this.authService.register(registerDto);

    return success(user, 'User registered successfully');
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('login')
  async login(@Body() loginDto: LoginDto): Promise<SuccessResponse<unknown>> {
    const result = await this.authService.login(loginDto);

    return success(result, 'Logged in successfully');
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  async refresh(
    @Body() refreshTokenDto: RefreshTokenDto,
  ): Promise<SuccessResponse<unknown>> {
    const result = await this.authService.refreshTokens(refreshTokenDto);

    return success(result, 'Access token refreshed successfully');
  }

  @HttpCode(HttpStatus.OK)
  @Post('logout')
  async logout(
    @CurrentUser() currentUser: AuthenticatedUser,
  ): Promise<SuccessResponse<Record<string, never>>> {
    const userId = requireAuthenticatedUserId(currentUser);
    await this.authService.logout(userId);

    return success({}, 'Logged out successfully');
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('forgot-password')
  async forgotPassword(
    @Body() forgotPasswordDto: ForgotPasswordDto,
  ): Promise<SuccessResponse<unknown>> {
    const result =
      await this.authService.requestPasswordReset(forgotPasswordDto);

    return success(
      result,
      'If an account with that email exists, a password reset link will be sent shortly',
    );
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('reset-password')
  async resetPassword(
    @Body() resetPasswordDto: ResetPasswordDto,
  ): Promise<SuccessResponse<Record<string, never>>> {
    await this.authService.resetPassword(resetPasswordDto);

    return success({}, 'Password reset successfully');
  }

  @Get('me')
  async me(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<SuccessResponse<unknown>> {
    const userId = requireAuthenticatedUserId(user);
    const currentUser = await this.authService.getCurrentUser(userId);

    return success(currentUser, 'Current user fetched successfully');
  }
}
