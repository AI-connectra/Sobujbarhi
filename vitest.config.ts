import { defineConfig } from 'vitest/config'
export default defineConfig({
  test: { fileParallelism: process.env.VR_DISPOSABLE_DB !== 'yes', include: ['tests/**/*.test.ts'] },
})
