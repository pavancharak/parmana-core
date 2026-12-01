import type { GitHubOidcPolicy } from "./GitHubOidcAuthenticator.js";

/**
 * The pinned policy for the kill-switch probe's OIDC identity. The issuer and JWKS
 * are GitHub's and are the same for every deployment. Everything that names this
 * deployment or its repository comes from the caller and has no default: the
 * numeric repository id, the audience (this deployment's own https URL), and the
 * probe workflow. Values and their reasons are in
 * docs/internal/designs/PROBE-OIDC-AUTH.md section 4.2.
 */
export function probeOidcPolicy(
  repositoryId: string,
  audience: string,
  jobWorkflowRef: string,
): GitHubOidcPolicy {
  return {
    issuer: "https://token.actions.githubusercontent.com",
    jwksUrl: "https://token.actions.githubusercontent.com/.well-known/jwks",
    audience,
    repositoryId,
    ref: "refs/heads/main",
    jobWorkflowRef,
    allowedEventNames: ["schedule", "workflow_dispatch"],
    callerId: "github-actions:kill-switch-probe",
    capability: "kill-switch:probe",
    maxLifetimeSeconds: 600,
    clockSkewSeconds: 60,
    jwksRefreshIntervalSeconds: 60,
  };
}
