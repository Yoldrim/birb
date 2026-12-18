import 'reflect-metadata';
import { mkdir, writeFile } from 'node:fs/promises';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { customers } from './db/fixtures.js';
import { PortfolioService } from './portfolio.js';

const output = new URL('../../web/dist/browser/data/', import.meta.url);
const app = await NestFactory.createApplicationContext(AppModule);
try {
  const portfolios = app.get(PortfolioService);
  await mkdir(output, { recursive: true });
  for (const { id } of customers) {
    const { overview, archive } = await portfolios.report(id);
    await writeFile(new URL(`${id}.json`, output), JSON.stringify(overview));
    await writeFile(new URL(`${id}.${overview.asOfDate}.history.json`, output), JSON.stringify(archive));
  }
} finally {
  await app.close();
}
