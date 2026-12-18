import { Module } from '@nestjs/common';
import { TenantDatabase } from './db/client.js';
import { HealthController } from './health.controller.js';
import { PortfolioController, PortfolioService } from './portfolio.js';

@Module({
  controllers: [HealthController, PortfolioController],
  providers: [TenantDatabase, PortfolioService],
})
export class AppModule {}
