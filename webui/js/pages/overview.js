// Page: Overview — readiness checklist, metrics, resources and token usage.
import * as store from "../store.js";
import { $, bindTabs, el, emptyRow, formatNumber, timeOnly } from "../ui.js";
import { t, onChange } from "../i18n.js";

function renderChecklist() {
  const config = store.get("config");
  const monitor = store.get("monitor");
  if (!config || !monitor) return;
  const resources = monitor.resources;
  const models = resources.models || {};
  const modelDescription = models.stale
    ? t(
        `Catalog loaded from ${models.cache_source || "disk"} cache, awaiting background refresh.`,
        "guide.models.cached",
        models.cache_source || t("disk", "common.disk"),
      )
    : t("Upstream catalog refreshed with routable models.", "guide.models.ready");
  const checks = [
    [
      t("Configure a Server Key", "guide.step.serverkey"),
      t("Clients use a Server Key to authenticate with this Gateway.", "guide.step.serverkey.desc"),
      (config.server_keys || []).length > 0,
    ],
    [
      t("Configure an upstream lane", "guide.step.upstream"),
      t("Add at least one Zen / Go Key or enable anonymous free-tier access.", "guide.step.upstream.desc"),
      (config.zen_keys || []).length + (config.go_keys || []).length > 0 || config.anonymous,
    ],
    [
      t("Verify proxy egress", "guide.step.proxy"),
      t("At least one proxy node is healthy, or WARP is active for free traffic.", "guide.step.proxy.desc"),
      (resources.warp?.active || 0) > 0 ||
        (resources.proxies || []).some((proxy) => proxy.healthy),
    ],
    [
      t("Model catalog ready", "guide.step.models"),
      modelDescription,
      models.exposed > 0 && !!models.updated_at,
    ],
  ];
  const card = $("#overview-checklist");
  const ready = checks.every(([, , done]) => done);
  card.classList.toggle("hidden", ready);
  if (ready) return;
  const host = $("#guide-steps");
  host.replaceChildren();
  checks.forEach(([title, description, done]) => {
    host.append(
      el("article", { class: "guide-step" }, [
        el("h3", { text: title }),
        el("p", { text: description }),
        el("div", {
          class: `status step-state ${done ? "ok" : "warn"}`,
          text: done ? t("Ready", "guide.done") : t("Pending", "guide.todo"),
        }),
      ]),
    );
  });
}

function renderResources(resources) {
  const proxyList = resources.proxies || [];
  const healthyCount = proxyList.filter((proxy) => proxy.healthy).length;
  const proxyBadge = $("#proxy-health-badge");
  if (proxyBadge) {
    proxyBadge.textContent = t("{0}/{1} healthy", "overview.proxy.healthBadge", healthyCount, proxyList.length);
    const tone =
      proxyList.length === 0
        ? "neutral"
        : healthyCount === proxyList.length
          ? "ok"
          : healthyCount > 0
            ? "warn"
            : "bad";
    proxyBadge.className = `status-pill ${tone}`;
  }

  const proxies = $("#proxy-table");
  proxies.replaceChildren();
  proxyList.forEach((proxy) => {
    proxies.append(
      el("tr", {}, [
        el("td", { class: "mono", text: proxy.address }),
        el("td", {}, [
          el("span", {
            class: `status ${proxy.healthy ? "ok" : "bad"}`,
            text: proxy.healthy ? t("Healthy", "state.healthy") : t("Unavailable", "state.unavailable"),
          }),
        ]),
        el("td", {
          class: "mono",
          text: `Z ${proxy.zen_keys} · G ${proxy.go_keys} · A ${
            proxy.anonymous ? t("On", "common.on") : t("Off", "common.off")
          }`,
        }),
      ]),
    );
  });
  const warp = resources.warp;
  if (warp?.enabled) {
    proxies.append(
      el("tr", {}, [
        el("td", { class: "mono", text: `WARP · ${warp.stack}` }),
        el("td", {}, [
          el("span", {
            class: `status ${warp.active > 0 ? "ok" : "bad"}`,
            text: warp.active > 0 ? t("Healthy", "state.healthy") : t("Unavailable", "state.unavailable"),
          }),
        ]),
        el("td", {
          class: "mono",
          text: `${warp.active}/${warp.size} · ${(warp.egress || []).join(", ") || "-"}`,
        }),
      ]),
    );
  }
  if (!proxies.children.length) emptyRow(proxies, 3);

  const keyList = resources.keys || [];
  const activeKeyCount = keyList.filter((k) => !k.cooldown_until).length + (resources.anonymous ? 1 : 0);
  const keyBadge = $("#key-count-badge");
  if (keyBadge) {
    keyBadge.textContent = t("{0} active", "overview.keys.countBadge", activeKeyCount);
    keyBadge.className = `status-pill ${activeKeyCount > 0 ? "ok" : "warn"}`;
  }

  const keys = $("#key-table");
  keys.replaceChildren();
  if (resources.anonymous) {
    keys.append(
      el("tr", {}, [
        el("td", { class: "mono", text: "anonymous" }),
        el("td", { text: "zen" }),
        el("td", {}, [el("span", { class: "status ok", text: t("Enabled", "state.enabled") })]),
      ]),
    );
  }
  keyList.forEach((key) => {
    keys.append(
      el("tr", {}, [
        el("td", { class: "mono", text: key.id }),
        el("td", { text: key.tier }),
        el("td", {}, [
          el("span", {
            class: `status ${key.cooldown_until ? "warn" : "ok"}`,
            text: key.cooldown_until ? t("Cooling down", "state.cooling") : t("Ready", "state.available"),
          }),
        ]),
      ]),
    );
  });
  if (!keys.children.length) emptyRow(keys, 3);
}

function statusCodeTone(code) {
  const text = String(code);
  if (text.startsWith("2") || text.startsWith("3")) return "ok";
  if (text.startsWith("4")) return "warn";
  if (text.startsWith("5")) return "bad";
  return "";
}

function renderBreakdowns(metrics) {
  const host = $("#breakdowns");
  host.replaceChildren();
  [
    [t("Endpoint", "breakdown.endpoint"), metrics.endpoints, false],
    [t("Status code", "breakdown.status"), metrics.statuses, true],
    [t("Model", "breakdown.model"), metrics.models, false],
    ["Tier", metrics.tiers, false],
  ].forEach(([title, data, isStatus]) => {
    const body = el("tbody");
    const entries = Object.entries(data || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);
    entries.forEach(([key, value]) => {
      const tone = isStatus ? statusCodeTone(key) : "";
      body.append(
        el("tr", {}, [
          el("td", { class: tone ? `mono ${tone}` : "mono", text: key }),
          el("td", { class: "num", text: formatNumber(value) }),
        ]),
      );
    });
    if (!body.children.length) emptyRow(body, 2, t("No requests yet", "breakdown.empty"));
    host.append(
      el("div", { class: "breakdown" }, [
        el("h3", { text: title }),
        el("div", { class: "table-wrap" }, [el("table", { class: "table" }, [body])]),
      ]),
    );
  });
}

function renderSummary(monitor) {
  const metrics = monitor.metrics;
  const total = metrics.last_hour.total || 0;
  const ratePct = (metrics.last_hour.success_rate || 0) * 100;
  $("#m-total").textContent = formatNumber(total);
  const rateEl = $("#m-rate");
  rateEl.textContent = `${ratePct.toFixed(1)}%`;
  rateEl.className = "metric-value";
  if (total > 0) {
    rateEl.classList.add(ratePct >= 95 ? "ok" : ratePct >= 80 ? "warn" : "bad");
  }
  $("#m-p95").textContent = `${metrics.last_hour.p95_ms || 0} ms`;
  $("#m-active").textContent = `${metrics.active_requests || 0} / ${metrics.active_streams || 0}`;
  renderResources(monitor.resources);
  renderBreakdowns(metrics);
}

function renderTrend(metrics) {
  const trend = $("#usage-trend");
  const hoverNode = $("#usage-trend-hover");
  const series = metrics?.series || [];
  const rawMax = Math.max(0, ...series.map((point) => point.total_tokens || 0));
  const maximum = Math.max(1, rawMax);
  const defaultHint = t("Hover a bar to inspect input, output, and total tokens", "usage.trend.hoverHint");
  if (hoverNode) hoverNode.textContent = series.length ? defaultHint : "";

  trend.replaceChildren();
  series.forEach((point) => {
    const totalTokens = point.total_tokens || 0;
    const isPeak = rawMax > 0 && totalTokens === rawMax;
    const detail = t(
      "{0} · In {1} · Out {2} · Total {3}",
      "usage.trend.point",
      timeOnly(point.minute),
      formatNumber(point.input_tokens),
      formatNumber(point.output_tokens),
      formatNumber(totalTokens),
    );
    const bar = el("div", {
      class: isPeak ? "trend-bar is-peak" : "trend-bar",
      tabindex: "0",
      title: detail,
      "aria-label": detail,
    });
    bar.style.height = `${Math.max(3, Math.round((totalTokens / maximum) * 100))}%`;
    const showDetail = () => {
      if (hoverNode) hoverNode.textContent = detail;
    };
    const clearDetail = () => {
      if (hoverNode) hoverNode.textContent = defaultHint;
    };
    bar.addEventListener("mouseenter", showDetail);
    bar.addEventListener("focus", showDetail);
    bar.addEventListener("blur", clearDetail);
    trend.append(bar);
  });
  trend.onmouseleave = () => {
    if (hoverNode) hoverNode.textContent = series.length ? defaultHint : "";
  };
  $("#usage-trend-meta").textContent = series.length
    ? t(
        `Peak ${formatNumber(rawMax)} tokens/min · ${series.length} active minutes`,
        "usage.trend.peak",
        formatNumber(rawMax),
        series.length,
      )
    : t("No trend data yet", "usage.trend.empty");
}

function renderUsageModels(usage) {
  const host = $("#usage-models");
  host.replaceChildren();
  Object.entries(usage.models || {})
    .sort((a, b) => (b[1].total_tokens || 0) - (a[1].total_tokens || 0))
    .slice(0, 15)
    .forEach(([model, value]) => {
      host.append(
        el("tr", {}, [
          el("td", { class: "mono", text: model }),
          el("td", { class: "num", text: formatNumber(value.input_tokens) }),
          el("td", { class: "num", text: formatNumber(value.output_tokens) }),
          el("td", { class: "num", text: formatNumber(value.total_tokens) }),
        ]),
      );
    });
  if (!host.children.length) emptyRow(host, 4, t("No token usage recorded yet", "usage.empty.models"));
}

function renderTiers(usage) {
  const host = $("#usage-tiers");
  const entries = Object.entries(usage.tiers || {}).sort(
    (a, b) => (b[1].total_tokens || 0) - (a[1].total_tokens || 0),
  );
  const total = Math.max(1, ...entries.map(([, value]) => value.total_tokens || 0));
  host.replaceChildren();
  entries.forEach(([tier, value]) => {
    const fill = el("div", { class: "tier-fill" });
    fill.style.width = `${Math.round(((value.total_tokens || 0) / total) * 100)}%`;
    host.append(
      el("div", { class: "tier-row" }, [
        el("strong", { text: tier }),
        el("div", { class: "tier-track" }, [fill]),
        el("span", { class: "tier-value", text: formatNumber(value.total_tokens) }),
      ]),
    );
  });
  if (!entries.length)
    host.append(el("div", { class: "empty", text: t("No per-Tier token usage yet", "usage.empty.tiers") }));
}

function renderUsage(monitor) {
  const usage = monitor.usage?.last_hour || {};
  const tokens = usage.tokens || {};
  $("#u-coverage").textContent = `${((usage.coverage || 0) * 100).toFixed(1)}%`;
  $("#u-total").textContent = formatNumber(tokens.total_tokens);
  $("#u-cached").textContent = formatNumber(tokens.cached_tokens);
  $("#u-reasoning").textContent = formatNumber(tokens.reasoning_tokens);
  renderTrend(monitor.metrics);
  renderUsageModels(usage);
  renderTiers(usage);
}

function render() {
  renderChecklist();
  const monitor = store.get("monitor");
  if (!monitor) return;
  renderSummary(monitor);
  renderUsage(monitor);
}

export default {
  id: "overview",
  title: "Overview",
  sub: "Last hour traffic, proxy pool health, and token telemetry.",
  init() {
    bindTabs($("#page-overview"));
    store.on("monitor", render);
    store.on("config", renderChecklist);
    onChange(render);
  },
  show: render,
};
