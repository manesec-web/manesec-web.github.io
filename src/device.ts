export const MOBILE_MEDIA_QUERY = "(hover: none) and (pointer: coarse)";

const MOBILE_UA_RE =
  /Android.*Mobile|iPhone|iPod|Windows Phone|IEMobile|Opera Mini/i;

export interface DeviceEnv {
  coarseHoverNone?: boolean;
  userAgentDataMobile?: boolean;
  userAgent?: string;
}

export interface MediaQueryListLike {
  matches: boolean;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

export interface WindowLike {
  matchMedia?: (query: string) => MediaQueryListLike;
  navigator?: {
    userAgent?: string;
    userAgentData?: {
      mobile?: boolean;
    };
  };
}

export interface PreventableEventLike {
  cancelable?: boolean;
  preventDefault: () => void;
  touches?: { length: number };
}

export interface DocumentLike {
  addEventListener: (
    type: string,
    listener: (event: PreventableEventLike) => void,
    options?: AddEventListenerOptions | boolean,
  ) => void;
  removeEventListener: (
    type: string,
    listener: (event: PreventableEventLike) => void,
  ) => void;
}

export function isMobileDevice(env: DeviceEnv): boolean {
  if (env.userAgentDataMobile === true) {
    return true;
  }
  if (env.coarseHoverNone === true) {
    return true;
  }
  if (typeof env.userAgent === "string" && MOBILE_UA_RE.test(env.userAgent)) {
    return true;
  }
  return false;
}

export function linkTargetAttrs(isMobile: boolean): {
  target?: "_blank";
  rel?: "noopener noreferrer";
} {
  if (isMobile) {
    return {};
  }
  return {
    target: "_blank",
    rel: "noopener noreferrer",
  };
}

function defaultWindow(): WindowLike | undefined {
  return typeof window !== "undefined" ? (window as WindowLike) : undefined;
}

function defaultDocument(): DocumentLike | undefined {
  return typeof document !== "undefined"
    ? (document as unknown as DocumentLike)
    : undefined;
}

export function detectMobile(win: WindowLike | undefined = defaultWindow()): boolean {
  if (!win) {
    return false;
  }
  let coarseHoverNone = false;
  if (typeof win.matchMedia === "function") {
    try {
      coarseHoverNone = win.matchMedia(MOBILE_MEDIA_QUERY).matches;
    } catch {
      coarseHoverNone = false;
    }
  }
  const nav = win.navigator;
  return isMobileDevice({
    coarseHoverNone,
    userAgentDataMobile: nav?.userAgentData?.mobile,
    userAgent: nav?.userAgent,
  });
}

export function watchMobile(
  callback: (isMobile: boolean) => void,
  win: WindowLike | undefined = defaultWindow(),
): () => void {
  if (!win || typeof win.matchMedia !== "function") {
    return () => {};
  }
  const mql = win.matchMedia(MOBILE_MEDIA_QUERY);
  if (typeof mql.addEventListener !== "function") {
    return () => {};
  }
  const onChange = () => {
    callback(detectMobile(win));
  };
  mql.addEventListener("change", onChange);
  return () => {
    mql.removeEventListener?.("change", onChange);
  };
}

export function installMobileZoomGuard(
  doc: DocumentLike | undefined = defaultDocument(),
  win: WindowLike | undefined = defaultWindow(),
): () => void {
  if (!doc || typeof doc.addEventListener !== "function") {
    return () => {};
  }

  const preventIfMobile = (event: PreventableEventLike): void => {
    if (event.cancelable !== false && detectMobile(win)) {
      event.preventDefault();
    }
  };

  const onTouchMove = (event: PreventableEventLike): void => {
    if ((event.touches?.length ?? 0) > 1) {
      preventIfMobile(event);
    }
  };

  doc.addEventListener("gesturestart", preventIfMobile, { passive: false });
  doc.addEventListener("gesturechange", preventIfMobile, { passive: false });
  doc.addEventListener("touchmove", onTouchMove, { passive: false });

  return () => {
    doc.removeEventListener("gesturestart", preventIfMobile);
    doc.removeEventListener("gesturechange", preventIfMobile);
    doc.removeEventListener("touchmove", onTouchMove);
  };
}
