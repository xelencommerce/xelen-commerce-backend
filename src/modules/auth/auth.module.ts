import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller.js';
import { AdminSetupService } from './admin-setup.service.js';
import { AuthService } from './auth.service.js';
import { MfaService } from './mfa.service.js';
import { PasswordService } from './password.service.js';
import { SessionService } from './session.service.js';
import { RegistrationFlowService } from './registration-flow.service.js';
@Global()
@Module({
  imports: [JwtModule.register({})],
  controllers: [AuthController],
  providers: [
    AdminSetupService,
    AuthService,
    MfaService,
    PasswordService,
    SessionService,
    RegistrationFlowService,
  ],
  exports: [SessionService],
})
export class AuthModule {}
