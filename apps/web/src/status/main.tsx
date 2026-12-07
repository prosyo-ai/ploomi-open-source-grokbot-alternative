import "../zod-config";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { bootstrapI18n } from "../lib/locale/i18n";
import { resolveUiLocale } from "../lib/locale/ui-locale";
import "../styles.css";
import { StatusPage } from "./StatusPage";

// The public status page: its own small entry, so it loads none of the signed-in app.
// activateUiLocale already falls back to English when a catalog fails.
void bootstrapI18n(resolveUiLocale()).finally(() => {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <I18nProvider i18n={i18n}>
        <StatusPage />
      </I18nProvider>
    </StrictMode>,
  );
});
