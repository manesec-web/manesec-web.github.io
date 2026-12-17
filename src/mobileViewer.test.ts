import { describe, expect, it } from "vitest";
import {
  MOBILE_VIEWER_EXIT_MESSAGE,
  MOBILE_VIEWER_FRAME_NAME,
  MOBILE_VIEWER_THEME_COLOR_MESSAGE,
  buildEmbeddedExitScript,
  computeLaunchTransform,
  isExitMessage,
  isHomePath,
  isHomeUrl,
  measureLaunchOrigin,
  parseThemeColorMessage,
  shouldHandleEmbeddedHomeGuard,
  shouldOpenInMobileViewer,
} from "./mobileViewer";

describe("isHomePath", () => {
  it("matches root and index.html case-insensitively with duplicate slash normalization", () => {
    expect(isHomePath("/")).toBe(true);
    expect(isHomePath("///")).toBe(true);
    expect(isHomePath("/index.html")).toBe(true);
    expect(isHomePath("//INDEX.HTML")).toBe(true);
    expect(isHomePath("/study-app/")).toBe(false);
    expect(isHomePath("/study-app/index.html")).toBe(false);
  });
});

describe("isHomeUrl", () => {
  const host = "https://manesec-web.github.io/";

  it("returns true for same-origin home URLs and relative /", () => {
    expect(isHomeUrl("https://manesec-web.github.io/", host)).toBe(true);
    expect(isHomeUrl("https://manesec-web.github.io/?q=test", host)).toBe(true);
    expect(isHomeUrl("https://manesec-web.github.io/#top", host)).toBe(true);
    expect(isHomeUrl("https://manesec-web.github.io/index.html", host)).toBe(
      true,
    );
    expect(isHomeUrl("/", host)).toBe(true);
  });

  it("returns false for same-origin sub-app paths", () => {
    expect(
      isHomeUrl(
        "https://manesec-web.github.io/study-mane-no-particle-workshop/",
        host,
      ),
    ).toBe(false);
    expect(
      isHomeUrl(
        "https://manesec-web.github.io/study-mane-no-particle-workshop/index.html",
        host,
      ),
    ).toBe(false);
    expect(isHomeUrl("/tools-password-generator/", host)).toBe(false);
  });

  it("returns false for cross-origin URLs, special schemes, and invalid URLs", () => {
    expect(isHomeUrl("https://example.com/", host)).toBe(false);
    expect(isHomeUrl("http://manesec-web.github.io/", host)).toBe(false);
    expect(isHomeUrl("about:blank", host)).toBe(false);
    expect(isHomeUrl("javascript:void(0)", host)).toBe(false);
    expect(isHomeUrl("", host)).toBe(false);
    expect(isHomeUrl("/", "not a url")).toBe(false);
  });
});

describe("shouldOpenInMobileViewer", () => {
  it("returns false on desktop", () => {
    expect(shouldOpenInMobileViewer(false, { button: 0 })).toBe(false);
  });

  it("returns true for normal primary click on mobile", () => {
    expect(shouldOpenInMobileViewer(true)).toBe(true);
    expect(shouldOpenInMobileViewer(true, { button: 0 })).toBe(true);
  });

  it("returns false for prevented or modified/non-primary clicks on mobile", () => {
    expect(
      shouldOpenInMobileViewer(true, { defaultPrevented: true, button: 0 }),
    ).toBe(false);
    expect(shouldOpenInMobileViewer(true, { button: 1 })).toBe(false);
    expect(shouldOpenInMobileViewer(true, { metaKey: true })).toBe(false);
    expect(shouldOpenInMobileViewer(true, { ctrlKey: true })).toBe(false);
    expect(shouldOpenInMobileViewer(true, { shiftKey: true })).toBe(false);
    expect(shouldOpenInMobileViewer(true, { altKey: true })).toBe(false);
  });
});

describe("computeLaunchTransform", () => {
  it("computes offsets from viewport center and clamps scale", () => {
    const t = computeLaunchTransform(
      { left: 20, top: 40, width: 52, height: 52 },
      { width: 390, height: 844 },
    );
    expect(t.dx).toBe(20 + 26 - 195);
    expect(t.dy).toBe(40 + 26 - 422);
    expect(t.scale).toBe(0.18);

    const large = computeLaunchTransform(
      { left: 10, top: 10, width: 380, height: 400 },
      { width: 390, height: 844 },
    );
    expect(large.scale).toBe(0.85);
  });

  it("falls back when origin is null or viewport is non-positive", () => {
    expect(computeLaunchTransform(null, { width: 390, height: 844 })).toEqual({
      dx: 0,
      dy: 24,
      scale: 0.92,
    });
    expect(
      computeLaunchTransform(
        { left: 0, top: 0, width: 40, height: 40 },
        { width: 0, height: 844 },
      ),
    ).toEqual({
      dx: 0,
      dy: 24,
      scale: 0.92,
    });
  });
});

describe("isExitMessage", () => {
  it("matches exit message payload", () => {
    expect(isExitMessage({ type: MOBILE_VIEWER_EXIT_MESSAGE })).toBe(true);
    expect(isExitMessage({ type: "other" })).toBe(false);
    expect(isExitMessage(null)).toBe(false);
    expect(isExitMessage("nav:exit-viewer")).toBe(false);
  });
});

describe("parseThemeColorMessage", () => {
  it("normalizes valid opaque colors from theme-color messages", () => {
    expect(
      parseThemeColorMessage({
        type: MOBILE_VIEWER_THEME_COLOR_MESSAGE,
        color: "#ABC",
      }),
    ).toBe("#aabbcc");
    expect(
      parseThemeColorMessage({
        type: MOBILE_VIEWER_THEME_COLOR_MESSAGE,
        color: "rgb(15, 19, 26)",
      }),
    ).toBe("#0f131a");
  });

  it("rejects invalid payloads, wrong message types, and translucent colors", () => {
    expect(
      parseThemeColorMessage({
        type: MOBILE_VIEWER_THEME_COLOR_MESSAGE,
        color: "rgba(0, 0, 0, 0)",
      }),
    ).toBeNull();
    expect(
      parseThemeColorMessage({
        type: MOBILE_VIEWER_THEME_COLOR_MESSAGE,
        color: "rgba(0, 0, 0, 0.5)",
      }),
    ).toBeNull();
    expect(
      parseThemeColorMessage({
        type: MOBILE_VIEWER_THEME_COLOR_MESSAGE,
        color: 123,
      }),
    ).toBeNull();
    expect(
      parseThemeColorMessage({ type: "other", color: "#ffffff" }),
    ).toBeNull();
    expect(parseThemeColorMessage(null)).toBeNull();
  });
});

describe("shouldHandleEmbeddedHomeGuard", () => {
  it("returns true only inside the named mobile viewer iframe", () => {
    const parent = {};
    const child = {};
    expect(
      shouldHandleEmbeddedHomeGuard({
        self: child,
        top: parent,
        name: MOBILE_VIEWER_FRAME_NAME,
      }),
    ).toBe(true);
    expect(
      shouldHandleEmbeddedHomeGuard({
        self: parent,
        top: parent,
        name: MOBILE_VIEWER_FRAME_NAME,
      }),
    ).toBe(false);
    expect(
      shouldHandleEmbeddedHomeGuard({
        self: child,
        top: parent,
        name: "other-frame",
      }),
    ).toBe(false);
    expect(shouldHandleEmbeddedHomeGuard(undefined)).toBe(false);
  });
});

describe("buildEmbeddedExitScript", () => {
  it("produces inline guard script referencing frame name and exit message", () => {
    const code = buildEmbeddedExitScript();
    expect(code).toContain(MOBILE_VIEWER_FRAME_NAME);
    expect(code).toContain(MOBILE_VIEWER_EXIT_MESSAGE);
    expect(code).toContain("window.parent.postMessage");
  });
});

describe("measureLaunchOrigin", () => {
  it("measures nested .thumb element when available, otherwise falls back to element rect", () => {
    const withThumb = {
      querySelector: () => ({
        getBoundingClientRect: () => ({ left: 10, top: 20, width: 42, height: 42 }),
      }),
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 120, height: 80 }),
    };
    expect(measureLaunchOrigin(withThumb as unknown as EventTarget)).toEqual({
      left: 10,
      top: 20,
      width: 42,
      height: 42,
    });

    const withoutThumb = {
      querySelector: () => null,
      getBoundingClientRect: () => ({ left: 5, top: 15, width: 100, height: 60 }),
    };
    expect(measureLaunchOrigin(withoutThumb as unknown as EventTarget)).toEqual({
      left: 5,
      top: 15,
      width: 100,
      height: 60,
    });

    expect(measureLaunchOrigin(null)).toBeNull();
  });
});
