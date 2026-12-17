// Team tests: which Supabase project the team pages (team.html, leader.html) talk to.
//
// 1. Create a Supabase project and run supabase/schema.sql in its SQL Editor.
// 2. Dashboard → Project Settings → API (or "API Keys"): copy the Project URL and the
//    anon / publishable key into the two lines below, then commit and push.
//
// The anon / publishable key is meant to be public (it's in every visitor's browser anyway);
// what it can do is limited by the policies in schema.sql. NEVER put the service_role /
// secret key here.
window.TEAM_CONFIG = {
  supabaseUrl: "",      // e.g. "https://abcdefghijkl.supabase.co"
  supabaseAnonKey: "",  // e.g. "sb_publishable_..." or the legacy "eyJ..." anon key
};
