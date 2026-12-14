import { BadRequestException, Injectable } from '@nestjs/common';
import { randomInt } from 'crypto';
import bcrypt from 'bcryptjs';
import { DataSource, IsNull, Repository } from 'typeorm';
import { Otp } from '../otps/entities/otp.entity';
import { OtpPurpose } from '../common/enums';
import { InjectRepository } from '@nestjs/typeorm';

const OTP_TTL_MS = 5 * 60000;
const MAX_ATTEMPTS = 5;
const INVALID_CODE = 'Invalid or expired code';

@Injectable()
export class OtpService {
  constructor(
    private dataSource: DataSource,
    @InjectRepository(Otp) private otpRepo: Repository<Otp>,
  ) {}

  async generateOtp(userId: number, purpose: OtpPurpose): Promise<string> {
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const hashedCode = await bcrypt.hash(code, 10);

    await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(Otp);

      await repo.update(
        { userId, purpose, consumedAt: IsNull() },
        { consumedAt: new Date() },
      );

      await repo.save(
        repo.create({
          userId,
          purpose,
          code: hashedCode,
          expiresAt: new Date(Date.now() + OTP_TTL_MS),
        }),
      );
    });

    return code;
  }

  async verifyOtp(userId: number, purpose: OtpPurpose, code: string) {
    // 'Invalid or expired code'
    const otpRecord = await this.otpRepo.findOne({
      where: { userId, purpose, consumedAt: IsNull() },
      order: { createdAt: 'DESC' },
    });

    if (
      !otpRecord ||
      otpRecord.expiresAt.getTime() < Date.now() ||
      otpRecord.attempts >= MAX_ATTEMPTS
    ) {
      throw new BadRequestException(INVALID_CODE);
    }

    const matches = await bcrypt.compare(code, otpRecord.code);
    if (!matches) {
      await this.otpRepo.increment({ id: otpRecord.id }, 'attempts', 1);
      throw new BadRequestException(INVALID_CODE);
    }

    const result = await this.otpRepo.update(
      { id: otpRecord.id, consumedAt: IsNull() },
      { consumedAt: new Date() },
    );
    if (!result.affected) throw new BadRequestException(INVALID_CODE);
  }
}
