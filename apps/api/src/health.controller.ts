import { Controller, Get } from '@nestjs/common';
import type { HealthResponse } from '@du-har-fagel/domain';

@Controller('health')
export class HealthController {
  @Get()
  getHealth(): HealthResponse {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
  }
}
