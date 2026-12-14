import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OtpPurpose } from '../common/enums';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly apiKey?: string;
  private readonly fromEmail: string;
  private readonly fromName: string;
  private readonly isProd: boolean;

  constructor(config: ConfigService) {
    this.apiKey = config.get<string>('BREVO_API_KEY');
    this.fromEmail =
      config.get<string>('MAIL_FROM_EMAIL') ?? 'Teamflow@gmail.com';
    this.fromName = config.get<string>('MAIL_FROM_NAME') ?? 'Task Platform';
    this.isProd = config.get<string>('NODE_ENV') === 'production';
  }

  async sendOtp(to: string, code: string, purpose: OtpPurpose) {
    const isVerify = purpose === OtpPurpose.EMAIL_VERIFICATION;
    const subject = isVerify ? 'Verify your email' : 'Reset your password';
    const intro = isVerify
      ? 'Use this code to verify your email address:'
      : 'Use this code to reset your password:';

    // Dev convenience: no API key configured, print the code instead
    if (!this.apiKey) {
      if (this.isProd) throw new Error('BREVO_API_KEY is not configured');
      this.logger.warn(`[DEV] ${purpose} code for ${to}: ${code}`);
      return;
    }

    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': this.apiKey,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: this.fromName, email: this.fromEmail },
        to: [{ email: to}],
        subject,
        textContent: `Hi,\n\n${intro} ${code}\n\nIt expires in 5 minutes. If you didn't request it, ignore this email.`,
        htmlContent: `<p>Hi,</p><p>${intro}</p>
          <p style="font-size:24px;letter-spacing:4px"><b>${code}</b></p>
          <p>It expires in 5 minutes. If you didn't request it, ignore this email.</p>`,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      // AuthService catches and logs this, so the cause shows up in Render's logs
      const detail = (await res.text()).slice(0, 300);
      throw new Error(`Brevo responded ${res.status}: ${detail}`);
    }
  }
}

// import { ConfigService } from '@nestjs/config';
// import { Transporter } from 'nodemailer';
// import nodemailer from 'nodemailer';
// import { OtpPurpose } from '../common/enums';
// import { Injectable } from '@nestjs/common';

// @Injectable()
// export class MailService {
//   private transporter: Transporter;
//   private from: string;

//   constructor(config: ConfigService) {
//     this.from =
//       config.get<string>('MAIL_FROM') ??
//       'TeamFlow Platform <Teamflow@gmail.com>';

//     this.transporter = nodemailer.createTransport({
//       host: config.get<string>('MAIL_HOST'),
//       port: Number(config.get<string>('MAIL_PORT') ?? '587'),
//       secure: false,
//       auth: {
//         user: config.get<string>('MAIL_USER'),
//         pass: config.get<string>('MAIL_PASS'),
//       },
//     });
//   }

//   async sendOtp(to: string, code: string, purpose: OtpPurpose) {
//     const isVerify = purpose === OtpPurpose.EMAIL_VERIFICATION;
//     const subject = isVerify ? 'Verify your email' : 'Reset your password';
//     const intro = isVerify
//       ? 'Use this code to verify your email address:'
//       : 'Use this code to reset your password:';

//     try {
//       const result = await this.transporter.sendMail({
//         from: this.from,
//         to,
//         subject,
//         text: `Hi,\n\n${intro}: ${code}\n\nIt expires in 5 minutes. If you didn't request it, ignore this email.`,
//         html: `<p>Hi,</p>
//              <p>${intro}</p>
//              <p style="font-size:24px;letter-spacing:4px"><b>${code}</b></p>
//              <p>It expires in 5 minutes. If you didn't request it, ignore this email.</p>`,
//       });

//       console.log('Email sent successfully:', result.messageId);

//       return result;
//     } catch (error) {
//       console.error('Email sending failed:', error);
//       throw error;
//     }
//   }
// }
