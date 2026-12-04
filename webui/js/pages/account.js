// Page: Admin security — update credentials and inspect local WebUI session policy.
import { api } from "../api.js";
import * as store from "../store.js";
import { onChange, t } from "../i18n.js";
import { $, renderFacts, toast } from "../ui.js";

function renderSessionFacts() {
  const host = $("#account-session-facts");
  if (!host) return;
  const webui = store.get("config")?.webui || {};
  const ttl = webui.session_ttl_minutes;
  renderFacts(host, [
    [t("WebUI listen", "account.security.listen"), webui.listen || "—"],
    [
      t("Session lifetime", "account.security.ttl"),
      ttl ? t("{0} minutes", "account.security.ttlValue", ttl) : "—",
    ],
    [
      t("Cookie boundary", "account.security.cookie"),
      t("HttpOnly + CSRF double-submit", "account.security.cookieValue"),
    ],
    [
      t("Session revocation", "account.security.revocation"),
      t("All sessions expire on save", "account.security.revocationValue"),
      "warn",
    ],
  ]);
}

export default {
  id: "account",
  title: "Account",
  sub: "Updating admin credentials revokes all active WebUI sessions.",
  init() {
    store.on("config", renderSessionFacts);
    onChange(renderSessionFacts);
    $("#account-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      try {
        await api("/api/account", {
          method: "PUT",
          body: JSON.stringify({
            current_password: $("#a-current").value,
            username: $("#a-user").value,
            new_password: $("#a-new").value,
          }),
        });
        toast(t("Credentials updated — please sign in again", "toast.account.updated"));
        setTimeout(() => location.reload(), 800);
      } catch (error) {
        toast(error.message, true);
      }
    });
  },
  show: renderSessionFacts,
};
