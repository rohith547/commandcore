import { actionRegistry } from '../registry';
import { alertService } from '../../alerts/service';

actionRegistry.register({
  name: 'send_test_alert',
  description: 'Send a test alert to verify the alert system',
  handler: async (_input) => {
    const alert = await alertService.create({
      severity: 'info',
      title: 'Test Alert',
      message: `This is a test alert from CommandCore. Triggered at ${new Date().toISOString()}`,
      source: 'manual',
    });

    return {
      success: true,
      message: `Test alert created successfully (ID: ${alert.id.slice(0, 8)})`,
      data: { alertId: alert.id },
      summary: '✅ Test alert sent',
    };
  },
});
