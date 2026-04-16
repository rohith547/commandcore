import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  console.log('🌱 Seeding database...');

  // App settings
  const settings = [
    { key: 'app.name', value: 'CommandCore', description: 'Application name' },
    { key: 'app.maxJobsDisplayed', value: '10', description: 'Max jobs shown in /jobs command' },
    { key: 'app.logRetentionDays', value: '7', description: 'Job log retention in days' },
  ];

  for (const setting of settings) {
    await prisma.appSetting.upsert({
      where: { key: setting.key },
      update: { value: setting.value },
      create: setting,
    });
  }

  // Feature flags
  const flags = [
    { name: 'ai_tasks_enabled', enabled: true, description: 'Enable AI task execution' },
    { name: 'webhook_mode', enabled: false, description: 'Use Telegram webhooks instead of polling' },
    { name: 'admin_api_enabled', enabled: false, description: 'Enable HTTP admin API' },
  ];

  for (const flag of flags) {
    await prisma.featureFlag.upsert({
      where: { name: flag.name },
      update: { enabled: flag.enabled },
      create: flag,
    });
  }

  console.log('✅ Seed complete.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
