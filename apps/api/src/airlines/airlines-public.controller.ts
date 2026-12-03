import { Body, Controller, Post, UnauthorizedException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AirlinesService } from './airlines.service.js';
import { LoginAttemptLimiter } from '../auth/login-attempt-limiter.js';
import { VehicleLoginDto } from './dto/vehicle-login.dto.js';

@ApiTags('airlines')
@Controller('airlines')
export class AirlinesPublicController {
  constructor(
    private readonly svc: AirlinesService,
    private readonly loginAttempts: LoginAttemptLimiter,
  ) {}

  @Post('vehicles/login')
  async vehicleLogin(@Body() body: VehicleLoginDto) {
    this.loginAttempts.assertAllowed('vehicle', body.plateNumber);
    try {
      const session = await this.svc.vehicleLogin(body.plateNumber, body.pin);
      this.loginAttempts.recordSuccess('vehicle', body.plateNumber);
      return session;
    } catch (error) {
      if (error instanceof UnauthorizedException) this.loginAttempts.recordFailure('vehicle', body.plateNumber);
      throw error;
    }
  }
}
