import handler from "vinext/server/fetch-handler";
import { runWithConnectorBinding } from "../lib/connector-context";
import type { ConnectorBinding } from "../lib/connector-contract.mjs";
import { handleApi } from '../server/api.js';
import { handleJourneySharePage } from '../server/journey-share-http.js';
import {handleCatalogShare} from '../server/catalog-share.js';
import { runMaintenance } from '../server/jobs.js';

const worker = {
  fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext<{ CONNECTORS?: ConnectorBinding }>) {
    if (new URL(request.url).pathname.startsWith('/r/')) return handleCatalogShare(request, { ...env, AUTH_MODE: 'sites' });
    if (new URL(request.url).pathname.startsWith('/s/')) return handleJourneySharePage(request, { ...env, AUTH_MODE: 'sites' });
    if (new URL(request.url).pathname.startsWith('/api/v1/')) return handleApi(request, { ...env, AUTH_MODE: 'sites' }, ctx);
    let binding = ctx.props?.CONNECTORS;
    // Local preview emulates the same request-scoped capability. This branch and
    // the auxiliary service binding are absent from production builds.
    if (import.meta.env.DEV && !binding && env.CONNECTORS) {
      const preview = env.CONNECTORS;
      const expiresAt = Date.now() + 60_000;
      binding = {
        async getContext() {
          if (Date.now() >= expiresAt) return { status: "request_context_expired" };
          return preview.getContext?.() ?? { status: "binding_unavailable" };
        },
        async invoke(connectorId, actionName, args) {
          if (Date.now() >= expiresAt) {
            return { status: "request_context_expired", message: "This request has expired. Please try again." };
          }
          return preview.invoke(connectorId, actionName, args);
        },
      };
    }
    return runWithConnectorBinding(binding, () => handler.fetch(request, env, ctx));
  },
  scheduled(_controller: unknown, env: Cloudflare.Env, ctx: ExecutionContext) { ctx.waitUntil(runMaintenance({ ...env, JOB_SOURCE: 'worker_cron' })); },
};

export default worker;

