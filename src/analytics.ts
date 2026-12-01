export interface AnalyticsConfig {
  gtmId?: string;
  gaMeasurementId?: string;
}

/**
 * Returns true when the given protocol/hostname represents a local, loopback,
 * private-network, or non-HTTP(S) environment where analytics should be skipped.
 */
export function isLocalLocation(protocol: string, hostname: string): boolean {
  if (protocol !== "http:" && protocol !== "https:") {
    return true;
  }

  const h = hostname
    .trim()
    .toLowerCase()
    .replace(/\.$/, "")
    .replace(/^\[|\]$/g, "");

  if (!h) {
    return true;
  }
  if (
    h === "localhost" ||
    h.endsWith(".localhost") ||
    h.endsWith(".local") ||
    h === "0.0.0.0" ||
    h === "::1" ||
    h === "::"
  ) {
    return true;
  }
  if (/^127(?:\.\d{1,3}){3}$/.test(h)) {
    return true;
  }
  if (/^169\.254(?:\.\d{1,3}){2}$/.test(h)) {
    return true;
  }
  if (
    /^10(?:\.\d{1,3}){3}$/.test(h) ||
    /^192\.168(?:\.\d{1,3}){2}$/.test(h) ||
    /^172\.(?:1[6-9]|2\d|3[0-1])(?:\.\d{1,3}){2}$/.test(h)
  ) {
    return true;
  }
  if (/^(?:fe[89ab][0-9a-f]|f[cd][0-9a-f]{2}):/i.test(h)) {
    return true;
  }
  return false;
}

function safeJsonString(value: string): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/**
 * Builds an inline ES5-safe script that initializes GTM and/or GA4 gtag only on
 * non-local HTTP(S) hosts, returning null if both IDs are empty.
 */
export function buildAnalyticsScript(config: AnalyticsConfig): string | null {
  const gtmId = (config.gtmId ?? "").trim();
  const gaId = (config.gaMeasurementId ?? "").trim();
  if (!gtmId && !gaId) {
    return null;
  }

  const lines: string[] = [
    "(function () {",
    "  try {",
    "    var loc = window.location;",
    "    if (!loc) return;",
    "    var p = loc.protocol;",
    '    if (p !== "http:" && p !== "https:") return;',
    '    var h = String(loc.hostname || "").trim().toLowerCase().replace(/\\.$/, "").replace(/^\\[|\\]$/g, "");',
    "    if (",
    "      !h ||",
    '      h === "localhost" ||',
    '      h.slice(-10) === ".localhost" ||',
    '      h.slice(-6) === ".local" ||',
    '      h === "0.0.0.0" ||',
    '      h === "::1" ||',
    '      h === "::" ||',
    "      /^127(?:\\.\\d{1,3}){3}$/.test(h) ||",
    "      /^169\\.254(?:\\.\\d{1,3}){2}$/.test(h) ||",
    "      /^10(?:\\.\\d{1,3}){3}$/.test(h) ||",
    "      /^192\\.168(?:\\.\\d{1,3}){2}$/.test(h) ||",
    "      /^172\\.(?:1[6-9]|2\\d|3[0-1])(?:\\.\\d{1,3}){2}$/.test(h) ||",
    "      /^(?:fe[89ab][0-9a-f]|f[cd][0-9a-f]{2}):/i.test(h)",
    "    ) {",
    "      return;",
    "    }",
    "    window.dataLayer = window.dataLayer || [];",
    "    window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };",
    '    var parent = document.head || document.getElementsByTagName("head")[0] || document.documentElement;',
    "    function load(src) {",
    "      if (!parent) return;",
    '      var s = document.createElement("script");',
    "      s.async = true;",
    "      s.src = src;",
    "      parent.appendChild(s);",
    "    }",
  ];

  if (gtmId) {
    lines.push(
      `    var gtmId = ${safeJsonString(gtmId)};`,
      '    window.dataLayer.push({ "gtm.start": new Date().getTime(), event: "gtm.js" });',
      '    load("https://www.googletagmanager.com/gtm.js?id=" + encodeURIComponent(gtmId));',
    );
  }

  if (gaId) {
    lines.push(
      `    var gaId = ${safeJsonString(gaId)};`,
      '    window.gtag("js", new Date());',
      '    window.gtag("config", gaId);',
      '    load("https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(gaId));',
    );
  }

  lines.push("  } catch (e) {}", "})();");
  return lines.join("\n");
}
