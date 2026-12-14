import { BadRequestException, ConflictException, ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';
import bcrypt from 'bcryptjs';
import { Test } from '@nestjs/testing';
import { UsersService } from '../users/users.service';
import { OtpService } from '../otp/otp.service';
import { MailService } from '../mail/mail.service';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { OtpPurpose } from '../common/enums';

describe('AuthService', () => {
  let service!: AuthService;
  let hash!: string;

  const usersService = {
    findByEmail: jest.fn(),
    findByEmailWithPassword: jest.fn(),
    create: jest.fn(),
    markVerified: jest.fn(),
    updatePassword: jest.fn(),
  };

  const otpService = { generateOtp: jest.fn(), verifyOtp: jest.fn() };
  const mailService = { sendOtp: jest.fn() };
  const jwtService = {
    signAsync: jest.fn().mockResolvedValue('signed-token'),
    verifyAsync: jest.fn(),
  };

  const baseUser = {
    id: 1,
    name: 'Ahmed',
    email: 'a@x.com',
    isVerified: true,
    createdAt: new Date(),
  };

  beforeAll(async () => {
    hash = await bcrypt.hash('Password123', 3);
  });

  beforeEach(async () => {
    jest.clearAllMocks();

    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: usersService },
        { provide: OtpService, useValue: otpService },
        { provide: MailService, useValue: mailService },
        { provide: JwtService, useValue: jwtService },
        { provide: ConfigService, useValue: { getOrThrow: () => 'reset-secret' } },
      ],
    }).compile();
    service = moduleRef.get(AuthService);
  });

  describe('register', () => {
    it('rejects an email that is already registered', async () => {
      usersService.findByEmail.mockResolvedValue(baseUser);

      await expect(
        service.register({
          name: 'A',
          email: 'b@x.com',
          password: 'Password123',
        }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('sends a verification OTP and never returns the password', async () => {
      usersService.findByEmail.mockResolvedValue(null);
      usersService.create.mockResolvedValue({
        ...baseUser, isVerified: false, password: 'HASH'
      })
      otpService.generateOtp.mockResolvedValue('123456');

      const result = await service.register({ name: 'Ahmed', email: 'a@x.com', password: 'Password123' });

      expect(mailService.sendOtp).toHaveBeenCalledWith('a@x.com', '123456', OtpPurpose.EMAIL_VERIFICATION);
      expect(result.user).not.toHaveProperty('password')
    });
  });

  describe('login', () => {
    it('rejects an unknown email', async () => {
      usersService.findByEmailWithPassword.mockResolvedValue(null);
      await expect(service.login({ email: 'no@x.com', password: 'Password123' }))
        .rejects.toBeInstanceOf(NotFoundException);
    });

    it('rejects a wrong password', async () => {
      usersService.findByEmailWithPassword.mockResolvedValue({ ...baseUser, password: hash });
      await expect(service.login({ email: 'a@x.com', password: 'WrongPassword1' }))
        .rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('rejects an unverified user, but only after the password is correct', async () => {
      usersService.findByEmailWithPassword.mockResolvedValue({ ...baseUser, isVerified: false, password: hash });
      await expect(service.login({ email: 'a@x.com', password: 'Password123' }))
        .rejects.toBeInstanceOf(ForbiddenException);
      await expect(service.login({ email: 'a@x.com', password: 'WrongPassword1' }))
        .rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('returns a token and no password for a verified user', async () => {
      usersService.findByEmailWithPassword.mockResolvedValue({ ...baseUser, password: hash });
      const result = await service.login({ email: 'a@x.com', password: 'Password123' });
      expect(result.accessToken).toBe('signed-token');
      expect(result.user).not.toHaveProperty('password');
    });
  });

  describe('verifyEmail', () => {
    it('rejects unknown or already verified users with the same generic error', async () => {
      usersService.findByEmail.mockResolvedValueOnce(null);
      await expect(service.verifyEmail({ email: 'no@x.com', code: '123456' }))
        .rejects.toBeInstanceOf(BadRequestException);

      usersService.findByEmail.mockResolvedValueOnce(baseUser); // already verified
      await expect(service.verifyEmail({ email: 'a@x.com', code: '123456' }))
        .rejects.toBeInstanceOf(BadRequestException);
      expect(otpService.verifyOtp).not.toHaveBeenCalled();
    });

    // it('marks the user verified when the code is valid', async () => {
    //   usersService.findByEmail.mockResolvedValue({ ...baseUser, isVerified: false });
    //   otpService.verifyOtp.mockResolvedValue(undefined);
    //   await service.verifyEmail({ email: 'a@x.com', code: '123456' });
    //   expect(usersService.markVerified).toHaveBeenCalledWith(1);
    // });
  });

  // describe('forgotPassword', () => {
  //   it('returns the same response whether or not the email exists', async () => {
  //     usersService.findByEmail.mockResolvedValueOnce(null);
  //     const unknown = await service.forgotPassword({ email: 'no@x.com' });

  //     usersService.findByEmail.mockResolvedValueOnce(baseUser);
  //     otpService.issue.mockResolvedValue('654321');
  //     const known = await service.forgotPassword({ email: 'a@x.com' });

  //     expect(known).toEqual(unknown);
  //   });
  // });
  
});
