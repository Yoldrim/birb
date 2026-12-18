import { summarize, type Holding, type Portfolio, type ValuationPoint } from '@du-har-fagel/domain';
import { Controller, Get, Inject, Injectable, NotFoundException, Param } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { TenantDatabase } from './db/client.js';
import { customers, demoHistory } from './db/fixtures.js';
import { holdings, tenants } from './db/schema.js';

@Injectable()
export class PortfolioService {
  constructor(@Inject(TenantDatabase) private readonly database: TenantDatabase) {}

  // The public demo lets anyone choose either fictional customer. This is not authentication.
  async report(tenantId: string): Promise<{ overview: Portfolio; archive: ValuationPoint[] }> {
    if (!customers.some(c => c.id === tenantId)) throw new NotFoundException();
    return this.database.read(tenantId, async tx => {
      const [tenant] = await tx.select().from(tenants).where(eq(tenants.id, tenantId));
      if (!tenant) throw new NotFoundException();
      const rows = await tx.select().from(holdings)
        .where(eq(holdings.tenantId, tenantId)).orderBy(holdings.id);
      // Only the typed seed writes details; SQL doesn't preserve the TS discriminant.
      const positions = rows.map(row => ({
        ...row, institution: row.institution ?? undefined,
      })) as Holding[];
      const history = tenant.marketHistory ?? demoHistory(tenant, positions);
      // A full calendar month plus its baseline, even with daily observations.
      const overview = {
        tenantId, name: tenant.name, asOfDate: tenant.asOfDate, previousDate: tenant.previousDate,
        marketData: tenant.marketHistory !== null, holdings: positions,
        summary: summarize(positions, tenant.goalSek), history: history.slice(-32),
      };
      return { overview, archive: history.slice(0, -32) };
    });
  }
}

@Controller('portfolios')
export class PortfolioController {
  constructor(@Inject(PortfolioService) private readonly portfolios: PortfolioService) {}

  @Get(':tenantId')
  async get(@Param('tenantId') tenantId: string) {
    return (await this.portfolios.report(tenantId)).overview;
  }

  @Get(':tenantId/history')
  async history(@Param('tenantId') tenantId: string) {
    return (await this.portfolios.report(tenantId)).archive;
  }
}
