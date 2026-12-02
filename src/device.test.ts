import { describe, expect, it, vi } from "vitest";
import {
  MOBILE_MEDIA_QUERY,
  detectMobile,
  installMobileZoomGuard,
  isMobileDevice,
  linkTargetAttrs,
  watchMobile,
  type DocumentLike,
  type MediaQueryListLike,
  type PreventableEventLike,
  type WindowLike,
} from "./device";

describe("isMobileDevice", () => {
  it("returns true for mobile user agents", () => {
    expect(
      isMobileDevice({
        userAgent:
          "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15",
      }),
    ).toBe(true);
    expect(
      isMobileDevice({
        userAgent:
          "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Mobile Safari/537.36",
      }),
    ).toBe(true);
    expect(isMobileDevice({ userAgent: "iPod touch" })).toBe(true);
    expect(isMobileDevice({ userAgent: "Windows Phone 10.0" })).toBe(true);
  });

  it("returns true when userAgentDataMobile is true", () => {
    expect(isMobileDevice({ userAgentDataMobile: true })).toBe(true);
  });

  it("returns true when coarseHoverNone is true even with desktop UA and userAgentDataMobile false", () => {
    expect(
      isMobileDevice({
        coarseHoverNone: true,
        userAgentDataMobile: false,
        userAgent:
          "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
      }),
    ).toBe(true);
  });

  it("returns false for desktop browsers including touchscreen laptops", () => {
    expect(
      isMobileDevice({
        coarseHoverNone: false,
        userAgentDataMobile: false,
        userAgent:
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
      }),
    ).toBe(false);
    expect(isMobileDevice({})).toBe(false);
  });
});

describe("linkTargetAttrs", () => {
  it("omits target and rel on mobile", () => {
    expect(linkTargetAttrs(true)).toEqual({});
  });

  it("sets _blank and noopener noreferrer on desktop", () => {
    expect(linkTargetAttrs(false)).toEqual({
      target: "_blank",
      rel: "noopener noreferrer",
    });
  });
});

describe("detectMobile & watchMobile", () => {
  it("detects mobile via mock window and updates on media query change", () => {
    let matches = false;
    const listeners = new Set<() => void>();
    const mql: MediaQueryListLike = {
      get matches() {
        return matches;
      },
      addEventListener(_type, listener) {
        listeners.add(listener);
      },
      removeEventListener(_type, listener) {
        listeners.delete(listener);
      },
    };
    const mockWin: WindowLike = {
      matchMedia(query) {
        expect(query).toBe(MOBILE_MEDIA_QUERY);
        return mql;
      },
      navigator: {
        userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
        userAgentData: { mobile: false },
      },
    };

    expect(detectMobile(mockWin)).toBe(false);

    const onChange = vi.fn();
    const stop = watchMobile(onChange, mockWin);

    matches = true;
    for (const listener of listeners) listener();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith(true);

    matches = false;
    for (const listener of listeners) listener();
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(onChange).toHaveBeenLastCalledWith(false);

    stop();
    expect(listeners.size).toBe(0);
  });

  it("handles undefined window safely", () => {
    expect(detectMobile(undefined)).toBe(false);
    const stop = watchMobile(() => {}, undefined);
    expect(() => stop()).not.toThrow();
  });
});

describe("installMobileZoomGuard", () => {
  function createMockDoc() {
    const handlers = new Map<
      string,
      Set<(event: PreventableEventLike) => void>
    >();
    const doc: DocumentLike = {
      addEventListener(type, listener) {
        if (!handlers.has(type)) handlers.set(type, new Set());
        handlers.get(type)!.add(listener);
      },
      removeEventListener(type, listener) {
        handlers.get(type)?.delete(listener);
      },
    };
    const dispatch = (type: string, event: PreventableEventLike) => {
      for (const fn of handlers.get(type) ?? []) {
        fn(event);
      }
    };
    return { doc, handlers, dispatch };
  }

  it("prevents gesture and multi-touch pinch events on mobile, allows single-finger scroll, and detaches cleanly", () => {
    const { doc, handlers, dispatch } = createMockDoc();
    const mobileWin: WindowLike = {
      matchMedia: () => ({ matches: true }),
      navigator: { userAgent: "iPhone" },
    };

    const cleanup = installMobileZoomGuard(doc, mobileWin);

    const gestureStart = { cancelable: true, preventDefault: vi.fn() };
    dispatch("gesturestart", gestureStart);
    expect(gestureStart.preventDefault).toHaveBeenCalledTimes(1);

    const gestureChange = { cancelable: true, preventDefault: vi.fn() };
    dispatch("gesturechange", gestureChange);
    expect(gestureChange.preventDefault).toHaveBeenCalledTimes(1);

    const pinchMove = {
      cancelable: true,
      touches: { length: 2 },
      preventDefault: vi.fn(),
    };
    dispatch("touchmove", pinchMove);
    expect(pinchMove.preventDefault).toHaveBeenCalledTimes(1);

    const singleFingerMove = {
      cancelable: true,
      touches: { length: 1 },
      preventDefault: vi.fn(),
    };
    dispatch("touchmove", singleFingerMove);
    expect(singleFingerMove.preventDefault).not.toHaveBeenCalled();

    cleanup();
    expect(handlers.get("gesturestart")?.size ?? 0).toBe(0);
    expect(handlers.get("gesturechange")?.size ?? 0).toBe(0);
    expect(handlers.get("touchmove")?.size ?? 0).toBe(0);
  });

  it("does not prevent events on desktop", () => {
    const { doc, dispatch } = createMockDoc();
    const desktopWin: WindowLike = {
      matchMedia: () => ({ matches: false }),
      navigator: { userAgent: "Mozilla/5.0 (X11; Linux x86_64)" },
    };

    const cleanup = installMobileZoomGuard(doc, desktopWin);

    const gestureStart = { cancelable: true, preventDefault: vi.fn() };
    dispatch("gesturestart", gestureStart);
    expect(gestureStart.preventDefault).not.toHaveBeenCalled();

    const multiTouchMove = {
      cancelable: true,
      touches: { length: 2 },
      preventDefault: vi.fn(),
    };
    dispatch("touchmove", multiTouchMove);
    expect(multiTouchMove.preventDefault).not.toHaveBeenCalled();

    cleanup();
  });
});
