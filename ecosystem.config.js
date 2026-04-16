// PM2 Ecosystem Configuration for CommandCore
// ─────────────────────────────────────────────
// Usage:
//   pm2 start ecosystem.config.js          # start all apps
//   pm2 restart commandcore                # restart the bot
//   pm2 stop commandcore                   # stop gracefully
//   pm2 logs commandcore                   # stream logs
//   pm2 monit                              # live dashboard
//   pm2 save                               # persist process list
//   pm2 startup                            # generate reboot startup script
//
// After first deploy:
//   pm2 start ecosystem.config.js
//   pm2 save
//   pm2 startup   ← run the printed command as root to survive reboots

'use strict';

module.exports = {
  apps: [
    {
      // ── CommandCore (main bot + API server) ──────────────────
      name: 'commandcore',
      script: './dist/index.js',

      // Working directory
      cwd: __dirname,

      // Instances: 1 (single-user Pi app, no clustering needed)
      instances: 1,
      exec_mode: 'fork',

      // Auto-restart on crash
      autorestart: true,
      max_restarts: 10,
      min_uptime: '10s',          // must stay up 10s to count as "started"
      restart_delay: 3000,        // wait 3s between restarts

      // Watch for dist/ changes and auto-reload (disable in production)
      watch: false,

      // Memory ceiling — restart if RSS exceeds 400MB
      max_memory_restart: '400M',

      // Environment variables (loaded from .env too, but explicit here for PM2)
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
        LOG_LEVEL: 'info',
      },

      // Production env override: pm2 start --env production
      env_production: {
        NODE_ENV: 'production',
        LOG_LEVEL: 'info',
      },

      // Dev env: pm2 start --env development
      env_development: {
        NODE_ENV: 'development',
        LOG_LEVEL: 'debug',
        // Uncomment to watch for changes during dev:
        // watch: ['dist'],
        // watch_delay: 1000,
      },

      // Log files
      out_file: './logs/commandcore-out.log',
      error_file: './logs/commandcore-err.log',
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',

      // Graceful shutdown: send SIGINT and wait up to 5s
      kill_timeout: 5000,
      listen_timeout: 8000,

      // Source maps for readable stack traces
      source_map_support: true,
    },
  ],
};
