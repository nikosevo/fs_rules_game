// Small helpers shared by every module. Everything hangs off window.App
// because ES modules don't load from file:// in most browsers.
window.App = window.App || {};
App.views = {}; // each file in js/views/ registers itself here

App.util = {
  esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  },

  shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  },

  pct(n, d) {
    return d ? Math.round((100 * n) / d) : 0;
  },

  timeAgo(ts) {
    const s = Math.round((Date.now() - ts) / 1000);
    if (s < 60) return "just now";
    const m = Math.round(s / 60);
    if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60);
    if (h < 24) return `${h} h ago`;
    const d = Math.round(h / 24);
    return d === 1 ? "yesterday" : `${d} days ago`;
  },

  plural(n, word, many = word + "s") {
    return `${n} ${n === 1 ? word : many}`;
  },

  // Build a hash link: link("setup", "section", "EV 4.10") -> "#/setup/section/EV%204.10"
  link(...parts) {
    return "#/" + parts.map(encodeURIComponent).join("/");
  },

  critLabel(level) {
    return { critical: "Critical", important: "Important", good_to_know: "Good to know" }[level] || level;
  },

  typeLabel(type) {
    return { multiple_choice: "Multiple choice", true_false: "True / false", open: "Recall", select_all: "Select all", order: "Put in order" }[type] || type;
  },
};
