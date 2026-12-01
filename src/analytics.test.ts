import { describe, expect, it } from "vitest";
import { buildAnalyticsScript, isLocalLocation } from "./analytics";

interface MockScriptEl {
  async: boolean;
  src: string;
}

function runInjectedScript(
  script: string,
  protocol: string,
  hostname: string,
) {
  const appended: MockScriptEl[] = [];
  const head = {
    appendChild(el: MockScriptEl) {
      appended.push(el);
    },
  };
  const win: {
    location: { protocol: string; hostname: string };
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  } = {
    location: { protocol, hostname },
  };
  const doc = {
    head,
    documentElement: head,
    getElementsByTagName() {
      return [head];
    },
    createElement(): MockScriptEl {
      return { async: false, src: "" };
    },
  };

  const fn = new Function("window", "document", script);
  fn(win, doc);
  return { win, appended };
}

describe("isLocalLocation", () => {
  it("identifies local, loopback, private-network, and non-http(s) hosts", () => {
    const localCases: Array<[string, string]> = [
      ["http:", "localhost"],
      ["https:", "LOCALHOST"],
      ["http:", "localhost."],
      ["http:", "sub.localhost"],
      ["http:", "mybox.local"],
      ["http:", "127.0.0.1"],
      ["http:", "127.0.0.2"],
      ["http:", "0.0.0.0"],
      ["http:", "::1"],
      ["http:", "[::1]"],
      ["http:", "10.0.0.1"],
      ["http:", "192.168.1.20"],
      ["http:", "172.16.0.1"],
      ["http:", "172.31.255.254"],
      ["http:", "169.254.1.1"],
      ["http:", "fe80::1"],
      ["http:", "fc00::1"],
      ["file:", ""],
      ["file:", "nav.manesec.com"],
    ];

    for (const [protocol, hostname] of localCases) {
      expect(
        isLocalLocation(protocol, hostname),
        `${protocol}//${hostname}`,
      ).toBe(true);
    }
  });

  it("allows public http(s) hosts", () => {
    const publicCases: Array<[string, string]> = [
      ["https:", "nav.manesec.com"],
      ["https:", "example.com"],
      ["http:", "172.15.0.1"],
      ["http:", "172.32.0.1"],
      ["https:", "8.8.8.8"],
      ["https:", "my-localhost.com"],
    ];

    for (const [protocol, hostname] of publicCases) {
      expect(
        isLocalLocation(protocol, hostname),
        `${protocol}//${hostname}`,
      ).toBe(false);
    }
  });
});

describe("buildAnalyticsScript", () => {
  it("returns null when both IDs are omitted or blank", () => {
    expect(buildAnalyticsScript({})).toBeNull();
    expect(buildAnalyticsScript({ gtmId: "   ", gaMeasurementId: "" })).toBeNull();
  });

  it("skips loading and initializing dataLayer/gtag on local origins", () => {
    const script = buildAnalyticsScript({
      gtmId: "GTM-M5SRSMT7",
      gaMeasurementId: "G-VL797W46W2",
    });
    expect(script).not.toBeNull();

    const skippedOrigins: Array<[string, string]> = [
      ["http:", "localhost"],
      ["http:", "127.0.0.1"],
      ["http:", "[::1]"],
      ["http:", "192.168.1.5"],
      ["file:", ""],
    ];

    for (const [protocol, hostname] of skippedOrigins) {
      const { win, appended } = runInjectedScript(script!, protocol, hostname);
      expect(appended).toEqual([]);
      expect(win.dataLayer).toBeUndefined();
      expect(win.gtag).toBeUndefined();
    }
  });

  it("loads GTM and GA4 gtag on public origins", () => {
    const script = buildAnalyticsScript({
      gtmId: "GTM-M5SRSMT7",
      gaMeasurementId: "G-VL797W46W2",
    });
    expect(script).not.toBeNull();

    const { win, appended } = runInjectedScript(
      script!,
      "https:",
      "nav.manesec.com",
    );

    expect(appended).toEqual([
      {
        async: true,
        src: "https://www.googletagmanager.com/gtm.js?id=GTM-M5SRSMT7",
      },
      {
        async: true,
        src: "https://www.googletagmanager.com/gtag/js?id=G-VL797W46W2",
      },
    ]);

    expect(Array.isArray(win.dataLayer)).toBe(true);
    expect(win.dataLayer).toHaveLength(3);
    expect(win.dataLayer![0]).toMatchObject({ event: "gtm.js" });
    expect(typeof (win.dataLayer![0] as { "gtm.start": unknown })["gtm.start"]).toBe(
      "number",
    );
    expect(Array.from(win.dataLayer![1] as IArguments)[0]).toBe("js");
    expect(Array.from(win.dataLayer![1] as IArguments)[1]).toBeInstanceOf(Date);
    expect(Array.from(win.dataLayer![2] as IArguments)).toEqual([
      "config",
      "G-VL797W46W2",
    ]);
  });
});
