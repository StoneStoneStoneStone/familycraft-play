// FamilyCraft online settings (the family's own Supabase project "familycraft").
// Used for: playing together over the internet (engine/net/net.js), the game numbers the back office publishes
// (engine/data/tuning.js reads the newest published row), and the back-office sign-in (admin.html).
// The publishable key is public on purpose; who may change what is enforced by row-level security in Supabase.
// Never put the database password or a service_role / secret key here: this file is public to every player.
// Empty both values to play on one device or over home Wi-Fi only (node serve.mjs).
window.FC_CONFIG = window.FC_CONFIG || {
  supabaseUrl: "https://qswxafrthgbwtigdjiqm.supabase.co",
  supabaseAnonKey: "sb_publishable_mgEPRcVIqDKg6RxJOm6f9A_K1_pCd33"
};
