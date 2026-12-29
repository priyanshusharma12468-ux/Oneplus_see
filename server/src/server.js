import {scheduleRetention} from './services/retention.js';
import { createApp } from './app.js';
import { config } from './config/env.js';
import { logger } from './utils/logger.js';

const app = createApp();
scheduleRetention();

app.listen(config.PORT, () => {
  logger.info('server_started', {
    port: config.PORT,
    environment: config.NODE_ENV,
    supabaseConfigured: config.isSupabaseConfigured,
    geminiConfigured: config.isGeminiConfigured,
  });
});
