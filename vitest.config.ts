import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    // The Edge Function's pure half is tested here too. It runs on Deno in
    // production, but the retrieval and fencing logic has no Deno in it and is
    // the part worth pinning down.
    include: [
      'src/**/*.test.ts',
      'src/**/*.test.tsx',
      'supabase/functions/**/*.test.ts',
    ],
  },
});
