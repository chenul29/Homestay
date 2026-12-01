import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_SUPABASE_')
  const url = env.VITE_SUPABASE_URL?.trim()
  const key = env.VITE_SUPABASE_ANON_KEY?.trim()

  if (url || key || command === 'build') {
    if (!url || !key) {
      throw new Error('Set both VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY for the existing Supabase project.')
    }
    if (!URL.canParse(url) || !['https:', 'http:'].includes(new URL(url).protocol)) {
      throw new Error('VITE_SUPABASE_URL must be a valid Supabase project URL.')
    }
    if (!key.startsWith('sb_publishable_')) {
      let role: unknown
      try {
        role = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role
      } catch {
        // An invalid JWT does not provide an anon role.
      }
      if (role !== 'anon') {
        throw new Error('VITE_SUPABASE_ANON_KEY must be a Supabase publishable or legacy anon key.')
      }
    }
  }

  return { plugins: [react()] }
})
