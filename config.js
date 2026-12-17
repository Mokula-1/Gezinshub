// Gegevens van het Supabase-project van de GEZINSHUB (niet die van Studio).
// De publishable key mag publiek zijn: de beveiliging zit in de regels (RLS) in supabase/schema.sql.
// Nooit de secret key (sb_secret_...) of het databankwachtwoord hier zetten.
window.HUB_CONFIG = {
  supabaseUrl: "https://bjoojqymawofvyfqblvp.supabase.co",
  supabaseAnonKey: "sb_publishable_UvQHKK8ZtrInGjOOlccdJA_ABxUQypt",
  // Publieke sleutel voor meldingen (web push). De geheime helft staat alleen in Vercel als VAPID_PRIVATE_KEY.
  vapidPublicKey: "BNfxuV70DLbtSqdWW9rSPQZyhaVvhJdGabGWteQkOqFli0FRh-S4YvUkRdrXq7bnDq-6DtpqNLzDNorw2dH8va0"
};
