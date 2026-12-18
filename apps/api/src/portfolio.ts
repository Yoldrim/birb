import { summarize, type Holding, type Portfolio } from '@du-har-fagel/domain';
import { Controller, Get, Inject, Injectable, NotFoundException, Param } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { TenantDatabase } from './db/client.js';
import { customers, demoHistory } from './db/fixtures.js';
import { holdings, tenants } from './db/schema.js';

@Injectable()
export class PortfolioService {
  constructor(@Inject(TenantDatabase) private readonly database: TenantDatabase) {}

  async report(tenantId: string): Promise<Portfolio> {
    return this.database.read(tenantId, async tx => {
      const [tenant] = await tx.select().from(tenants).where(eq(tenants.id, tenantId));
      if (!tenant) throw new NotFoundException();
      const rows = await tx.select().from(holdings)
        .where(eq(holdings.tenantId, tenantId)).orderBy(holdings.id);
      // Only the typed seed writes details; SQL doesn't preserve the TS discriminant.
      const positions = rows.map(row => ({
        ...row, institution: row.institution ?? undefined,
      })) as Holding[];
      const summary = summarize(positions, tenant.goalSek);
      return {
        tenantId, name: tenant.name, asOfDate: tenant.asOfDate, previousDate: tenant.previousDate,
        holdings: positions, summary, history: demoHistory(tenant, positions),
      };
    });
  }
}

@Controller('portfolios')
export class PortfolioController {
  constructor(@Inject(PortfolioService) private readonly portfolios: PortfolioService) {}

  // The public demo lets anyone choose either fictional customer. This is not authentication.
  @Get(':tenantId')
  get(@Param('tenantId') tenantId: string) {
    if (!customers.some(c => c.id === tenantId)) throw new NotFoundException();
    return this.portfolios.report(tenantId);
  }
}
