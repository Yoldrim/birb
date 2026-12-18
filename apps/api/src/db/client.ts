import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

// Never fall back to the migration account: table owners normally bypass RLS.
const readerUrl = process.env.READER_DATABASE_URL ?? 'postgresql://fagel_reader:demo@localhost:5439/fagel';

@Injectable()
export class TenantDatabase implements OnModuleDestroy {
  private readonly pool = new Pool({ connectionString: readerUrl });
  private readonly db = drizzle(this.pool);

  read<T>(tenantId: string, query: (tx: NodePgDatabase) => Promise<T>) {
    return this.db.transaction(async tx => {
      await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`);
      return query(tx);
    }, { accessMode: 'read only', isolationLevel: 'repeatable read' });
  }

  onModuleDestroy() {
    return this.pool.end();
  }
}
