import { defineConfig } from 'vitest/config'
// 長程生涯測試同時保留快轉與逐半月兩份世界。避免多組重播同時爭用記憶體。
export default defineConfig({ test: { include: ['tests/**/*.test.ts'], maxWorkers: 2, testTimeout: 30_000, hookTimeout: 90_000 } })
