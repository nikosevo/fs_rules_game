// Team tests: talks to Supabase's REST API (PostgREST) with plain fetch, no library.
// Connection comes from js/team/config.js, or, for trying things out, from a URL + key
// saved in this browser only (the setup form on the team pages).
(function () {
  const LOCAL = "fsrules.team.connection";

  function connection() {
    const c = window.TEAM_CONFIG || {};
    if (c.supabaseUrl && c.supabaseAnonKey) return { url: c.supabaseUrl, key: c.supabaseAnonKey, from: "config" };
    try {
      const l = JSON.parse(localStorage.getItem(LOCAL) || "null");
      if (l && l.url && l.key) return { ...l, from: "browser" };
    } catch {}
    return null;
  }

  const conn = connection();
  const base = conn ? conn.url.trim().replace(/\/+$/, "") + "/rest/v1/" : "";
  const enc = encodeURIComponent;

  async function req(path, { method = "GET", body, prefer } = {}) {
    if (!conn) throw new Error("Supabase isn't set up yet (js/team/config.js).");
    const headers = { apikey: conn.key, "Content-Type": "application/json" };
    if (conn.key.startsWith("eyJ")) headers.Authorization = "Bearer " + conn.key; // legacy JWT anon key
    if (prefer) headers.Prefer = prefer;
    let r;
    try {
      r = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch (e) {
      throw new Error("Can't reach Supabase. Check your connection (or the project may be paused: restore it in the Supabase dashboard).");
    }
    if (!r.ok) {
      let msg = r.statusText;
      try { const j = await r.json(); msg = j.message || j.msg || j.error || JSON.stringify(j); } catch {}
      if (r.status === 404 && /relation|schema cache|Could not find the table/i.test(msg)) msg = "The tables don't exist yet: run supabase/schema.sql in the SQL Editor.";
      throw new Error(`${r.status}: ${msg}`);
    }
    const text = await r.text();
    return text ? JSON.parse(text) : null;
  }

  App.db = {
    connection: conn,
    saveLocalConnection(url, key) { localStorage.setItem(LOCAL, JSON.stringify({ url: url.trim(), key: key.trim() })); },
    forgetLocalConnection() { localStorage.removeItem(LOCAL); },

    listTests: (all = false) =>
      req(`tests?select=id,title,settings,is_open,question_count,created_at,updated_at&order=updated_at.desc${all ? "" : "&is_open=is.true"}`),
    getTest: async (id) => (await req(`tests?id=eq.${enc(id)}&select=*`))[0] || null,
    testExists: async (id) => (await req(`tests?id=eq.${enc(id)}&select=id`)).length > 0,
    saveTest: (t) => req("tests?on_conflict=id", { method: "POST", body: t, prefer: "resolution=merge-duplicates,return=minimal" }),
    setOpen: (id, open) => req(`tests?id=eq.${enc(id)}`, { method: "PATCH", body: { is_open: open }, prefer: "return=minimal" }),
    deleteTest: (id) => req(`tests?id=eq.${enc(id)}`, { method: "DELETE", prefer: "return=minimal" }),

    submit: (s) => req("submissions", { method: "POST", body: s, prefer: "return=minimal" }),
    submissions: (testId) => req(`submissions?test_id=eq.${enc(testId)}&select=*&order=finished_at.desc`),
    submissionCounts: async () => {
      const rows = await req("submissions?select=test_id");
      const out = {};
      for (const r of rows) out[r.test_id] = (out[r.test_id] || 0) + 1;
      return out;
    },
    deleteSubmission: (id) => req(`submissions?id=eq.${enc(id)}`, { method: "DELETE", prefer: "return=minimal" }),
  };
})();
