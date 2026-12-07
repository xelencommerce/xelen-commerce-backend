import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import { writeSync } from 'node:fs';
import { AppModule } from './app.module.js';
import { configureApplication } from './bootstrap.js';
import { Configuration, parseEnvironment } from './config/environment.js';
import { startupDiagnostic } from './infrastructure/logging/startup-diagnostic.js';
import type { StartupPhase } from './common/exceptions/startup-failure.js';
async function main() {
  let app: INestApplication | undefined;
  let phase: StartupPhase = 'configuration';
  try {
    // Validate before Nest constructs providers, so errors can be logged without environment values.
    parseEnvironment(process.env);
    phase = 'application-create';
    app = await NestFactory.create(AppModule, {
      bufferLogs: true,
      bodyParser: false,
      abortOnError: false,
      logger: false,
    });
    configureApplication(app);
    phase = 'application-init';
    await app.init();
    phase = 'http-listen';
    await app.listen(app.get(Configuration).values.PORT, app.get(Configuration).values.HOST);
  } catch (error) {
    writeSync(2, `${JSON.stringify(startupDiagnostic(error, phase))}\n`);
    if (app) {
      let timeout: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([
        app.close().catch(() => undefined),
        new Promise<void>((resolve) => {
          timeout = setTimeout(resolve, 2000);
        }),
      ]);
      if (timeout) clearTimeout(timeout);
    }
    // A partial startup can leave a driver handle alive. Never leave an unhealthy instance running.
    process.exit(1);
  }
}
void main();
