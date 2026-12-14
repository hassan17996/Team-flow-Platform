import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import bcrypt from 'bcryptjs';
import { DataSource } from 'typeorm';
import { OtpPurpose } from '../common/enums';
import { Otp } from '../otps/entities/otp.entity'
import { OtpService } from './otp.service';

describe('OtpService.verifyOtp', () => {
  let service: OtpService;
  let hash: string;

  const otpRepo = {
    findOne: jest.fn(),
    increment: jest.fn(),
    update: jest.fn(),
  };

  const makeOtp = (over: Record<string, unknown> = {}) => ({
    id: 1, attempts: 0, code: hash, expiresAt: new Date(Date.now() + 60_000), ...over,
  });
  const verify = (code = '123456') => service.verifyOtp(1, OtpPurpose.EMAIL_VERIFICATION, code);

  beforeAll(async () => {
    hash = await bcrypt.hash('123456', 3);
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        OtpService,
        { provide: getRepositoryToken(Otp), useValue: otpRepo },
        { provide: DataSource, useValue: {} },
      ],
    }).compile();
    service = moduleRef.get(OtpService);
  });

  it('rejects when no code exists', async () => {
    otpRepo.findOne.mockResolvedValue(null);
    await expect(verify()).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects an expired code', async () => {
    otpRepo.findOne.mockResolvedValue(makeOtp({ expiresAt: new Date(Date.now() - 1000) }));
    await expect(verify()).rejects.toBeInstanceOf(BadRequestException);
    expect(otpRepo.update).not.toHaveBeenCalled();
  });

  it('rejects once 5 attempts are used, even with the correct code', async () => {
    otpRepo.findOne.mockResolvedValue(makeOtp({ attempts: 5 }));
    await expect(verify('123456')).rejects.toBeInstanceOf(BadRequestException);
    expect(otpRepo.update).not.toHaveBeenCalled();
  });

  it('counts a wrong guess', async () => {
   otpRepo.findOne.mockResolvedValue(makeOtp());
    await expect(verify('000000')).rejects.toBeInstanceOf(BadRequestException);
    expect(otpRepo.increment).toHaveBeenCalledWith({ id: 1 }, 'attempts', 1);
  });

  it('consumes the code on success', async () => {
    otpRepo.findOne.mockResolvedValue(makeOtp());
    otpRepo.update.mockResolvedValue({ affected: 1 });
    await expect(verify()).resolves.toBeUndefined();
    expect(otpRepo.update).toHaveBeenCalled();
  });

  it('rejects when another request consumed the code first', async () => {
    otpRepo.findOne.mockResolvedValue(makeOtp());
    otpRepo.update.mockResolvedValue({ affected: 0 });
    await expect(verify()).rejects.toBeInstanceOf(BadRequestException);
  });
});