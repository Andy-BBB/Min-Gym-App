const utils = {
  id() {
    return `id-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 8)}`;
  },

  // Kalenderdatum i svensk tid, oberoende av enhetens tidszon.
  formatSwedishDate(value = new Date()) {
    return new Date(value).toLocaleDateString("sv-SE", {
      timeZone: "Europe/Stockholm",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    });
  },

  isDateKey(value) {
    if (typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        value < "0001-01-01") {
      return false;
    }

    const date = new Date(`${value}T12:00:00.000Z`);
    return Number.isFinite(date.getTime()) &&
      date.toISOString().slice(0, 10) === value;
  },

  clone(value) {
    return JSON.parse(JSON.stringify(value));
  },

  unique(values) {
    const map = new Map();

    values.forEach(value => {
      const cleanValue = String(value || "").trim();

      if (cleanValue) {
        map.set(cleanValue.toLowerCase(), cleanValue);
      }
    });

    return [...map.values()].sort((a, b) =>
      a.localeCompare(b, "sv")
    );
  },

  escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }
};

window.utils = utils;