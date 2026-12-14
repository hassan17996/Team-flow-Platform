import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';

export function configureApp(app: NestExpressApplication) {
  const config = app.get(ConfigService);
  const isProd = process.env.NODE_ENV === 'production';

  // Render
  app.set('trust proxy', 1);

  app.use(
    helmet({
      // Relaxed only so Swagger UI can load; this API returns JSON, so CSP barely matters for it
      contentSecurityPolicy: {
        directives: {
          ...helmet.contentSecurityPolicy.getDefaultDirectives(),
          'script-src': ["'self'", "'unsafe-inline'"],
          'img-src': ["'self'", 'data:'],
          // over plain http on localhost this directive breaks Swagger's assets
          'upgrade-insecure-requests': isProd ? [] : null,
        },
      },
    }),
  );

  // Validate Client Data
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const origins = config.get<string>('CORS_ORIGINS');
  app.enableCors({
    origin: origins ? origins.split(',').map((o)=> o.trim()) : false,
    credentials: true
  })
}
