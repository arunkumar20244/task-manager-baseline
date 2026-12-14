const { defineConfig } = require('@playwright/test');
const os = require('os');
const path = require('path');

const PORT = process.env.E2E_PORT || '3100';
// Isolated, throwaway database so E2E runs never touch tasks.db.
const DB_PATH = path.join(os.tmpdir(), `task-manager-e2e-${Date.now()}.db`);

module.exports = defineConfig({
  testDir: './tests/e2e',
  workers: 1,
  fullyParallel: false,
  reporter: [['list']],
  use: { baseURL: process.env.BASE_URL || `http://localhost:${PORT}` },
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: 'node server.js',
        url: `http://localhost:${PORT}/api/health`,
        env: { PORT, DB_PATH },
        reuseExistingServer: false,
        timeout: 30000,
      },
});
