import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    // Each test file gets its own temporary database, so files can run in parallel.
    include: ['test/**/*.test.ts'],
  },
})
