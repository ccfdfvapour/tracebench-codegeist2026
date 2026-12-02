import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Limit discovery to this product's tests. Local tool caches and preserved
    // dependency installations are not part of the application test suite.
    include: ['src/**/*.test.ts'],
  },
});
