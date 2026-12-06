import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://pos_user:pos_password@localhost:5432/hardware_pos',
      JWT_ACCESS_SECRET: 'test-access-secret-minimum-32-characters-long',
      JWT_REFRESH_SECRET: 'test-refresh-secret-minimum-32-characters-long',
    },
  },
});
