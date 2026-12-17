import { normalizeOpaqueColor } from "./themeColor";

export const MOBILE_VIEWER_FRAME_NAME = "nav-mobile-app-frame";
export const MOBILE_VIEWER_EXIT_MESSAGE = "nav:exit-viewer";
export const MOBILE_VIEWER_THEME_COLOR_MESSAGE = "nav:theme-color";

export interface LaunchOriginRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface LaunchTransform {
  dx: number;
  dy: number;
  scale: number;
}

export interface ClickEventLike {
  defaultPrevented?: boolean;
  button?: number;
  metaKey?: boolean;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
}

export interface EmbeddedWindowLike {
  self?: unknown;
  top?: unknown;
  name?: string;
}

function normalizePathname(pathname: string): string {
  const collapsed = pathname.replace(/\/{2,}/g, "/");
  return collapsed || "/";
}

export function isHomePath(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  return normalized === "/" || normalized.toLowerCase() === "/index.html";
}

export function isHomeUrl(candidateUrl: string, hostUrl: string): boolean {
  if (!candidateUrl || !hostUrl) {
    return false;
  }
  try {
    const host = new URL(hostUrl);
    if (host.protocol !== "http:" && host.protocol !== "https:") {
      return false;
    }
    const candidate = new URL(candidateUrl, host);
    if (candidate.protocol !== "http:" && candidate.protocol !== "https:") {
      return false;
    }
    if (candidate.origin !== host.origin) {
      return false;
    }
    const candidatePath = normalizePathname(candidate.pathname);
    const hostPath = normalizePathname(host.pathname);
    return isHomePath(candidatePath) || candidatePath === hostPath;
  } catch {
    return false;
  }
}

export function shouldOpenInMobileViewer(
  isMobile: boolean,
  event?: ClickEventLike,
): boolean {
  if (!isMobile) {
    return false;
  }
  if (!event) {
    return true;
  }
  if (event.defaultPrevented) {
    return false;
  }
  if (event.button !== undefined && event.button !== 0) {
    return false;
  }
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return false;
  }
  return true;
}

export function computeLaunchTransform(
  origin: LaunchOriginRect | null,
  viewport: { width: number; height: number },
): LaunchTransform {
  if (!origin || viewport.width <= 0 || viewport.height <= 0) {
    return { dx: 0, dy: 24, scale: 0.92 };
  }
  const dx = origin.left + origin.width / 2 - viewport.width / 2;
  const dy = origin.top + origin.height / 2 - viewport.height / 2;
  const rawScale = Math.max(
    origin.width / viewport.width,
    origin.height / viewport.height,
  );
  const scale = Math.min(0.85, Math.max(0.18, rawScale));
  return { dx, dy, scale };
}

export function isExitMessage(data: unknown): boolean {
  return (
    typeof data === "object" &&
    data !== null &&
    (data as Record<string, unknown>).type === MOBILE_VIEWER_EXIT_MESSAGE
  );
}

export function parseThemeColorMessage(data: unknown): string | null {
  if (typeof data !== "object" || data === null) {
    return null;
  }
  const record = data as Record<string, unknown>;
  if (
    record.type !== MOBILE_VIEWER_THEME_COLOR_MESSAGE ||
    typeof record.color !== "string"
  ) {
    return null;
  }
  return normalizeOpaqueColor(record.color);
}

interface MeasurableElementLike {
  querySelector?: (selector: string) => MeasurableElementLike | null;
  getBoundingClientRect?: () => LaunchOriginRect;
}

export function measureLaunchOrigin(
  target: EventTarget | null,
): LaunchOriginRect | null {
  const el = target as MeasurableElementLike | null;
  const anchor = el?.querySelector?.(".thumb") ?? el;
  const rect = anchor?.getBoundingClientRect?.();
  if (!rect) return null;
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  };
}

export function shouldHandleEmbeddedHomeGuard(
  win?: EmbeddedWindowLike,
): boolean {
  return Boolean(
    win && win.self !== win.top && win.name === MOBILE_VIEWER_FRAME_NAME,
  );
}

export function buildEmbeddedExitScript(): string {
  return `(function(){try{if(window.self!==window.top&&window.name===${JSON.stringify(MOBILE_VIEWER_FRAME_NAME)}){document.documentElement.style.display="none";window.parent.postMessage({type:${JSON.stringify(MOBILE_VIEWER_EXIT_MESSAGE)}},window.location.origin);}}catch(e){}})();`;
}
