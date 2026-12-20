import { createBrowserClient } from "@supabase/ssr";

type BrowserClient = ReturnType<typeof createBrowserClient>;
let browserClient: BrowserClient | null = null;

export function getSupabaseBrowserConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let validUrl = false;
  try {
    const parsed = url ? new URL(url) : null;
    validUrl = Boolean(parsed && parsed.protocol === "https:" && parsed.hostname.endsWith(".supabase.co"));
  } catch {
    validUrl = false;
  }
  return { url, anonKey, hasUrl: Boolean(url), hasAnonKey: Boolean(anonKey), validUrl };
}

export function createClient() {
  if (browserClient) return browserClient;
  const { url, anonKey, validUrl } = getSupabaseBrowserConfig();
  if (!url || !anonKey || !validUrl) throw new Error("Supabase browser configuration is missing or invalid.");
  browserClient = createBrowserClient(url, anonKey);
  return browserClient;
}
