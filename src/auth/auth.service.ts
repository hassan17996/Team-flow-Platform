import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { UsersService } from '../users/users.service';
import { RegisterDto } from '../users/dto/register.dto';
import { LoginDto } from '../users/dto/login.dto';
import bcrypt from 'bcryptjs';
import { JwtService } from '@nestjs/jwt';
import { OtpPurpose } from '../common/enums';
import { User } from '../users/entities/user.entity';
import { OtpService } from '../otp/otp.service';
import { MailService } from '../mail/mail.service';
import { OtpCodeDto } from './dto/otp-code.dto';
import { EmailDto } from './dto/email.dto';
import { ConfigService } from '@nestjs/config';
import { ResetPasswordDto } from './dto/reset-password.dto';

const BCRYPT_ROUNDS = 12;
const INVALID_CODE = 'Invalid or expired code';
const RESET_PURPOSE = 'password_reset';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private resetSecret: string;

  constructor(
    private usersService: UsersService,
    private otpService: OtpService,
    private mailService: MailService,
    private jwtService: JwtService,
    config: ConfigService
  ) {
    this.resetSecret = config.getOrThrow<string>('JWT_RESET_SECRET')!
  }

  private toPublic(user: {
    id: number;
    name: string;
    email: string;
    isVerified: boolean;
    createdAt: Date;
  }) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      isVerified: user.isVerified,
      createdAt: user.createdAt,
    };
  }

  async register(data: RegisterDto) {
    const existing = await this.usersService.findByEmail(data.email);
    if (existing) throw new ConflictException('Email is already registered');

    const password = await bcrypt.hash(data.password, BCRYPT_ROUNDS);

    let user;
    try {
      user = await this.usersService.create({
        name: data.name,
        email: data.email,
        password,
      });
    } catch (err: any) {
      throw err;
    }

    await this.sendOtpToEmail(user, OtpPurpose.EMAIL_VERIFICATION);

    return {
      message:
        'Registration successful, Check your email for a verification code.',
      user: this.toPublic(user),
    };
  }

  // Email failures are logged, not thrown: the user can request a new code
  private async sendOtpToEmail(user: User, purpose: OtpPurpose) {
    try {
      const code = await this.otpService.generateOtp(user.id, purpose);
      await this.mailService.sendOtp(user.email, code, purpose);
    } catch (err) {
      this.logger.error(
        `Failed to send ${purpose} to this email`,
        err as Error,
      );
    }
  }

  async verifyEmail(data: OtpCodeDto) {
    const user = await this.usersService.findByEmail(data.email);
    if (!user || user.isVerified) throw new BadRequestException(INVALID_CODE);

    await this.otpService.verifyOtp(
      user.id,
      OtpPurpose.EMAIL_VERIFICATION,
      data.code,
    );
    await this.usersService.markVerified(user.id);
    return { message: 'Email verified. You can now sign in.' };
  }

  async resendVerification(data: EmailDto) {
    const user = await this.usersService.findByEmail(data.email);
    if (user && !user.isVerified)
      void this.sendOtpToEmail(user, OtpPurpose.EMAIL_VERIFICATION).catch(
        (error) => {
          this.logger.error(
            'Failed to send email verification OTP',
            error as Error,
          );
        },
      );
    return { message: 'The code has been sent.' };
  }

  async login(data: LoginDto) {
    const user = await this.usersService.findByEmailWithPassword(data.email);
    if (!user) throw new UnauthorizedException('No user Found');

    const isPasswordValid = await bcrypt.compare(data.password, user.password);
    if (!isPasswordValid)
      throw new UnauthorizedException('Invalid email or password');

    if (!user.isVerified) {
      throw new ForbiddenException(
        'Please verify your email before signing in',
      );
    }

    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
    });

    return {
      accessToken,
      user: this.toPublic(user),
    };
  }

  // Step 1: request OTP. Same response whether or not the email exists.
  async forgotPassword(data: EmailDto) {
    const user = await this.usersService.findByEmail(data.email);
    if (user && user.isVerified) {
      // we don't wait the function
      // we return response even if the email exists or not
      // so the attacker can't detect the time difference
      // then use catch to handle if any networking errors or errors with smtp or mailtrap

      void this.sendOtpToEmail(user, OtpPurpose.PASSWORD_RESET).catch(
        (error) => {
          this.logger.error(
            'Failed to send password reset OTP',
            error as Error,
          );
        },
      );
    }
    return { message: 'The code has been sent.' };
  }

  // Step 2: verify OTP, receive a short-lived reset token
  async verifyResetOtp(data: OtpCodeDto) {
    const user = await this.usersService.findByEmail(data.email);
    if (!user || !user.isVerified) throw new BadRequestException(INVALID_CODE);
    await this.otpService.verifyOtp(
      user.id,
      OtpPurpose.PASSWORD_RESET,
      data.code,
    );

    const resetToken = await this.jwtService.signAsync(
      { sub: user.id, purpose: RESET_PURPOSE },
      {expiresIn: '10m', secret: this.resetSecret}
    );

    return {resetToken};
  }

  // Step 3: set the new password
  async resetPassword(data: ResetPasswordDto) {
    let payload: { sub: number; purpose: string };
    try {
      payload = await this.jwtService.verifyAsync(data.resetToken, {
        secret: this.resetSecret,
      });
    } catch {
      throw new BadRequestException('Invalid or expired reset token');
    }

    if (payload.purpose !== RESET_PURPOSE) {
      throw new BadRequestException('Invalid or expired reset token');
    }
    
    const passwordHash = await bcrypt.hash(data.newPassword, BCRYPT_ROUNDS);
    await this.usersService.updatePassword(payload.sub, passwordHash)
    return { message: 'Password updated. You can now sign in.' };
  }
}
