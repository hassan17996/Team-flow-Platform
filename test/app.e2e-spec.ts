import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { DataSource } from 'typeorm';
import { configureApp } from '../src/app.setup';
import { MailService } from '../src/mail/mail.service';
import { OtpPurpose } from '../src/common/enums';
import { APP_GUARD } from '@nestjs/core';

jest.setTimeout(30_000);

describe('API (e2e)', () => {
  let app: NestExpressApplication;
  const codes = new Map<string, string>(); // otp codes will be sent to email

  const mail = {
    sendOtp: jest.fn(async (to: string, ...args: unknown[]) => {
      const code = args.find((a) => typeof a === 'string' && /^\d{6}$/.test(a));
      if (typeof code === 'string') codes.set(to, code);
    }),
  };

  const run = Date.now().toString(36);
  const email = (n: string) => `${n}-${run}@e2e.test`;
  const PASSWORD = 'Password123';

  const api = () => request(app.getHttpServer());
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  // forgot-password sends its email without awaiting, so wait for the code
  const waitForCode = async (to: string) => {
    for (let i = 0; i < 50; i++) {
      const code = codes.get(to);
      if (code) return code;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error(`No OTP captured for ${to}`);
  };

  async function signUp(name: string) {
    const e = email(name);
    await api()
      .post('/auth/register')
      .send({ name, email: e, password: PASSWORD })
      .expect(201);

    const code = await waitForCode(e);
    const verify = await api()
      .post('/auth/verify-email')
      .send({ email: e, code });

    if (verify.status !== 200) {
      // Temporary diagnostics: shows why the API rejected the code
      const rows = await app.get(DataSource, { strict: false }).query(
        `SELECT u.id AS user_id, u.is_verified, o.id AS otp_id, o.purpose,
              o.attempts, o.consumed_at, o.expires_at, now() AS db_now
       FROM users u LEFT JOIN otps o ON o.user_id = u.id
       WHERE u.email = $1 ORDER BY o.id DESC`,
        [e],
      );
      throw new Error(
        `verify-email ${verify.status}, code="${code}", body=${JSON.stringify(verify.body)}, rows=${JSON.stringify(rows)}`,
      );
    }

    const res = await api()
      .post('/auth/login')
      .send({ email: e, password: PASSWORD })
      .expect(200);
    return {
      token: res.body.accessToken as string,
      id: res.body.user.id as number,
      email: e,
    };
  }

  beforeAll(async () => {
    if (!/test/i.test(process.env.DATABASE_NAME ?? '')) {
      throw new Error(
        'Refusing to run e2e tests against a database whose name does not contain "test"',
      );
    }
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MailService)
      .useValue(mail)
      // .overrideGuard(ThrottlerGuard)
      // .useValue({ canActivate: () => true })
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('errors', () => {
    it('uses one error shape everywhere', async () => {
      const res = await api().get('/workspaces').expect(401);
      expect(res.body).toEqual(
        expect.objectContaining({
          statusCode: 401,
          error: expect.any(String),
          message: expect.anything(),
        }),
      );
    });
  });

  describe('auth flow', () => {
    const e = email('flow');

    it('registers without leaking the password', async () => {
      const res = await api()
        .post('/auth/register')
        .send({ name: 'Flow', email: e, password: PASSWORD })
        .expect(201);
      expect(JSON.stringify(res.body)).not.toMatch(/password/i);
    });

    it('rejects duplicate registration', async () => {
      await api()
        .post('/auth/register')
        .send({ name: 'Flow', email: e, password: PASSWORD })
        .expect(409);
    });

    it('blocks login until the email is verified', async () => {
      await api()
        .post('/auth/login')
        .send({ email: e, password: PASSWORD })
        .expect(403);
    });

    it('rejects a wrong code and accepts the right one', async () => {
      const code = await waitForCode(e);
      const wrong = code === '000000' ? '111111' : '000000';
      await api()
        .post('/auth/verify-email')
        .send({ email: e, code: wrong })
        .expect(400);
      await api()
        .post('/auth/verify-email')
        .send({ email: e, code })
        .expect(200);
    });

    it('logs in and reads the profile', async () => {
      const res = await api()
        .post('/auth/login')
        .send({ email: e, password: PASSWORD })
        .expect(200);
      await api().get('/auth/me').expect(401);
      await api().get('/auth/me').set(bearer(res.body.accessToken)).expect(200);
      await api()
        .get('/users/me')
        .set(bearer(res.body.accessToken))
        .expect(200);
    });

    it('resets the password with OTP, and the reset token is not an access token', async () => {
      codes.delete(e);
      const unknown = await api()
        .post('/auth/forgot-password')
        .send({ email: email('nobody') })
        .expect(200);
      const known = await api()
        .post('/auth/forgot-password')
        .send({ email: e })
        .expect(200);
      expect(known.body).toEqual(unknown.body);

      const code = await waitForCode(e);
      const verified = await api()
        .post('/auth/verify-reset-otp')
        .send({ email: e, code })
        .expect(200);
      const resetToken = verified.body.resetToken as string;

      await api().get('/auth/me').set(bearer(resetToken)).expect(401);

      await api()
        .post('/auth/reset-password')
        .send({ resetToken, newPassword: 'NewPassword456' })
        .expect(200);
      await api()
        .post('/auth/login')
        .send({ email: e, password: PASSWORD })
        .expect(401);
      await api()
        .post('/auth/login')
        .send({ email: e, password: 'NewPassword456' })
        .expect(200);
    });
  });

  describe('workspace → project → task → comment flow', () => {
    let owner: { token: string; id: number };
    let member: { token: string; id: number };
    let outsider: { token: string; id: number };
    let workspaceId: number;
    let projectId: number;
    let taskId: number;
    let commentId: number;

    beforeAll(async () => {
      owner = await signUp('owner');
      member = await signUp('member');
      outsider = await signUp('outsider');
    });
    
    it('rejects malformed ids with a 4xx, not a 500', async () => {
      await api().get('/workspaces/abc').set(bearer(owner.token)).expect(404);
      await api()
        .get('/projects/99999999999')
        .set(bearer(owner.token))
        .expect(400);
    });
  });
});
