import { defineConfig } from 'vitest/config';

// Tests unitaires (jsdom) — notamment les sanitiseurs HTML/SVG face à des charges hostiles.
export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
  },
});
