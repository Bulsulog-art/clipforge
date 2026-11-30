import Foundation

enum Secrets {
    // RevenueCat Public iOS API key (Project Settings → API keys).
    // Live key for the ClipForge project (4db5a480).
    static let revenueCatIOSKey = "appl_CugNKpblXJVUQYbPqBJFpYsmdrk"

    // Supabase — live values for the cloud project "AuraGlow" (ref rgtxjjnalesquhnexfez,
    // schema `clipforge`). The web app is being moved to Liman (liman.bulsulabs.com,
    // supabase/liman/0017_clipforge_schema.sql, scripts/clipforge-liman-copy.mjs); its URL
    // comes from NEXT_PUBLIC_SUPABASE_URL, which the repo leaves blank. Switch these two
    // values only together with the web app's cut-over, using Liman's anon key: a
    // mismatch splits users between two auth systems, and the web API at apiBaseURL
    // would reject this app's access tokens. Shipped builds keep the old value until
    // users update, so the cloud project must stay up until then.
    static let supabaseURL = URL(string: "https://rgtxjjnalesquhnexfez.supabase.co")!
    static let supabaseAnonKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJndHhqam5hbGVzcXVobmV4ZmV6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYxNzEyMzQsImV4cCI6MjA5MTc0NzIzNH0.0rxQE5pyiSMVQEgyQZeRoMxwJ_VWR-s9XiufM8f1Ino"

    static let apiBaseURL = URL(string: "https://clipforge.bulsulabs.com")!

    /// Sentry DSN. Empty string = telemetry disabled (safe default for dev).
    /// Get one from https://sentry.io → Projects → ClipForge iOS → Settings → SDK Setup.
    static let sentryDSN = ""
}
