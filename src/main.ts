import { createApp } from "vue";
import App from "./App.vue";
import {
  MOBILE_VIEWER_EXIT_MESSAGE,
  shouldHandleEmbeddedHomeGuard,
} from "./mobileViewer";
import "./styles.css";

if (shouldHandleEmbeddedHomeGuard(window)) {
  try {
    window.parent.postMessage(
      { type: MOBILE_VIEWER_EXIT_MESSAGE },
      window.location.origin,
    );
  } catch {
    // Ignore cross-origin postMessage errors.
  }
} else {
  createApp(App).mount("#app");
}
