/**
 * Renders the governance console's screens as HTML (governance design, sections 3 and 6).
 *
 * Plain HTML from the console's data. No framework, no server, no scripts. Access
 * is checked by the console functions this calls, so a role that may not open a
 * screen gets an error and no HTML. The screens show what each role may see, and
 * they do not contain buttons that change anything. Acting on an item is done
 * through the API routes.
 *
 * Every value is escaped. An alert is shown in full, has no close control, and
 * stays at the top of every screen while it is open.
 */

import type { Alert } from "./alerts.js";
import { viewDigest, type ApprovalView } from "./approvals.js";
import {
  auditScreen,
  requireScreen,
  changesScreen,
  decisionsScreen,
  gateScreen,
  homeScreen,
  registerScreen,
  reviewsScreen,
  approvalsScreen,
  type ConsoleSources,
  type Screen,
  type Viewer,
} from "./console.js";

export function escapeHtml(value: unknown): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** The open alerts for a viewer, shown in full. There is no close or snooze control. */
function alertBar(alerts: readonly Alert[]): string {
  if (alerts.length === 0) return "";
  const items = alerts
    .map(
      (a) => `<article class="alert" data-alert="${escapeHtml(a.id)}">
  <h2>${escapeHtml(a.kind)}: ${escapeHtml(a.ref)}</h2>
  <p>${escapeHtml(a.explanation)}</p>
  <p><strong>If nothing is done:</strong> ${escapeHtml(a.consequence)}</p>
  <p><strong>Next step:</strong> ${escapeHtml(a.steps[a.stepIndex] ?? a.steps[a.steps.length - 1] ?? "")} (step ${a.stepIndex + 1} of ${a.steps.length})</p>
  <p>Deadline: ${escapeHtml(a.deadline)}. Help: ${escapeHtml(a.helpRef)}</p>
</article>`,
    )
    .join("\n");
  return `<section class="alerts" aria-live="assertive">
<p>${alerts.length} open alert(s). They stay here until their task is complete.</p>
${items}
</section>`;
}

/**
 * The request as an approver reads it before signing (governance design 3.4 and 3.5).
 *
 * The values Parmana established are listed in one table, each with its provenance.
 * The requester's reason is shown apart, in a block labelled as unverified text. It
 * is text the caller wrote, so it can say anything, including instructions to the
 * approver. It is never used to fill a value, and it sits outside the values table.
 * The digest shown is the one the approver's signature covers.
 */
export function renderApprovalView(view: ApprovalView): string {
  const valueRows = Object.entries(view.values).map(([name, v]) => [
    name,
    String(v.value),
    v.provenance,
    v.source ?? "",
    v.claim ?? "",
  ]);
  const missing =
    view.missing.length === 0
      ? "<p>Nothing is missing.</p>"
      : `<ul>${view.missing.map((m) => `<li>${escapeHtml(m)}</li>`).join("")}</ul>`;
  return `<section class="approval-view" data-digest="${escapeHtml(viewDigest(view))}">
<h2>Request</h2>
<p>Action: ${escapeHtml(view.capability)}. Target: ${escapeHtml(view.target)}.</p>
<h3>Values Parmana established</h3>
${table(["Name", "Value", "Provenance", "Source", "Source's claim"], valueRows)}
<h3>Missing or untrusted</h3>
${missing}
<section class="requester-text" data-untrusted="true">
<h3>Requester's stated reason (written by the requester, not verified by Parmana)</h3>
<blockquote>${escapeHtml(view.callerReason)}</blockquote>
</section>
<p>Digest you are confirming: <code>${escapeHtml(viewDigest(view))}</code></p>
</section>`;
}

function table(
  headers: readonly string[],
  rows: readonly (readonly string[])[],
): string {
  const head = headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("");
  const body =
    rows.length === 0
      ? `<tr><td colspan="${headers.length}">Nothing here.</td></tr>`
      : rows
          .map(
            (r) =>
              `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join("")}</tr>`,
          )
          .join("\n");
  return `<table><thead><tr>${head}</tr></thead><tbody>\n${body}\n</tbody></table>`;
}

function page(
  title: string,
  viewer: Viewer,
  alerts: readonly Alert[],
  body: string,
): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
</head>
<body>
<header><p>Signed in as ${escapeHtml(viewer.id)} (${escapeHtml(viewer.roles.join(", ") || "no role")})</p></header>
${alertBar(alerts)}
<main>
<h1>${escapeHtml(title)}</h1>
${body}
</main>
</body>
</html>`;
}

/** Renders one screen for a viewer. Throws if the viewer may not open it. */
export function renderScreen(
  screen: Screen,
  viewer: Viewer,
  src: ConsoleSources,
  options: {
    capability?: string;
    usedSources?: readonly string[];
    usedThresholds?: readonly string[];
  } = {},
): string {
  requireScreen(viewer, screen);
  const alerts = src.alerts.visibleFor({ id: viewer.id, roles: viewer.roles });
  switch (screen) {
    case "home": {
      const home = homeScreen(viewer, src);
      const body = `<h2>Blocked</h2>${table(
        ["Action", "Missing"],
        home.blocked.map((b) => [
          b.capability,
          b.missing.join("; ") || "nothing",
        ]),
      )}
<h2>Reviews you can decide</h2>${table(
        ["Item", "Target", "Due"],
        home.reviews.map((r) => [r.id, r.target, r.dueAt]),
      )}
<h2>Changes awaiting approval</h2>${table(
        ["Kind", "Name", "Awaiting"],
        home.changes.map((c) => [c.kind, c.name, c.awaiting.join("; ")]),
      )}`;
      return page("Home", viewer, alerts, body);
    }
    case "register": {
      const reg = registerScreen(viewer, src);
      const body = `<h2>Sources</h2>${table(
        ["Name", "Data owner", "Signer", "Status"],
        reg.sources.map((s) => [s.name, s.dataOwner, s.signer.kind, s.status]),
      )}
<h2>Thresholds</h2>${table(
        ["Threshold", "Value", "Status"],
        reg.thresholds.map((t) => [
          `${t.action}/${t.name}`,
          `${t.value} ${t.unit}`,
          t.status,
        ]),
      )}
<h2>Actions</h2>${table(
        ["Capability", "Owner", "Live"],
        reg.actions.map((a) => [a.capability, a.owner, a.live ? "yes" : "no"]),
      )}`;
      return page("Register", viewer, alerts, body);
    }
    case "changes": {
      const rows = changesScreen(viewer, src);
      return page(
        "Changes",
        viewer,
        alerts,
        table(
          ["Kind", "Name", "Proposed by", "Awaiting"],
          rows.map((c) => [
            c.kind,
            c.name,
            c.proposedBy,
            c.awaiting.join("; ") || "nothing",
          ]),
        ),
      );
    }
    case "reviews": {
      const rows = reviewsScreen(viewer, src);
      const body = table(
        [
          "Item",
          "Capability",
          "Target",
          "Status",
          "Due",
          "High value",
          "You can decide",
        ],
        rows.map((r) => [
          r.id,
          r.capability,
          r.target,
          r.status,
          r.dueAt,
          r.highValue ? "yes" : "no",
          r.canDecide ? "yes" : "no",
        ]),
      );
      return page("Reviews", viewer, alerts, body);
    }
    case "approvals": {
      const rows = approvalsScreen(viewer, src);
      const body =
        rows.length === 0
          ? "<p>No requests are waiting for your decision.</p>"
          : rows
              .map(
                (
                  r,
                ) => `<article class="approval-item" data-item="${escapeHtml(r.id)}">
<p>Due ${escapeHtml(r.dueAt)}${r.highValue ? " (high value)" : ""}. Reason for review: ${escapeHtml(r.reason)}</p>
${renderApprovalView(r.view)}
</article>`,
              )
              .join("\n");
      return page(
        "Approvals",
        viewer,
        alerts,
        `<p>Read each request in full, then sign it in the approval tool. Signing covers the digest shown.</p>\n${body}`,
      );
    }
    case "gate": {
      if (options.capability === undefined)
        throw new Error("The gate screen needs the action's capability.");
      const rows = gateScreen(
        viewer,
        src,
        options.capability,
        options.usedSources ?? [],
        options.usedThresholds ?? [],
      );
      return page(
        "Go-live checklist",
        viewer,
        alerts,
        table(
          ["Item", "Done"],
          rows.map((r) => [r.item, r.done ? "yes" : "no"]),
        ),
      );
    }
    case "decisions": {
      const rows = decisionsScreen(viewer, src);
      return page(
        "Decisions",
        viewer,
        alerts,
        table(
          [
            "Recorded",
            "Capability",
            "Target",
            "Outcome",
            "Rule",
            "Tier",
            "Policy hash",
          ],
          rows.map((r) => [
            r.decidedAt,
            r.capability,
            r.target,
            r.outcome,
            r.matchedRuleId ?? "",
            r.tier ?? "",
            r.policyHash,
          ]),
        ),
      );
    }
    case "audit": {
      const rows = auditScreen(viewer, src);
      return page(
        "Audit",
        viewer,
        alerts,
        table(
          ["At", "By", "Event", "Detail"],
          rows.map((e) => [e.at, e.by, e.event, e.detail]),
        ),
      );
    }
  }
}
