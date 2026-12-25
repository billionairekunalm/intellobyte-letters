// These two values are public by design: every visitor's browser receives them, and the
// database rules in supabase/ protect the data. Keeping them here means a host
// such as Vercel builds with no setup. Environment variables still take precedence.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://ntqthckohctfxyqwtkbu.supabase.co";
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_QBGuhlLEARRY2T0hryP2Tw_jWUMAIv3";
