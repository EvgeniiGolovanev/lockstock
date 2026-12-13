import type { Instrumentation } from "next";
import { createCorrelationId } from "@/lib/api/correlation-id";

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  const endpoint = process.env.OBSERVABILITY_ENDPOINT;
  if (!endpoint) return;

  const token = process.env.OBSERVABILITY_BEARER_TOKEN;
  const correlationId = createCorrelationId("obs");
  const errorType = error instanceof Error ? error.name : "UnknownError";
  const digest = typeof error === "object" && error !== null && "digest" in error ? String(error.digest) : undefined;
  const path = request.path.split("?", 1)[0] || "/";

  console.error("Server error observed", {
    correlationId,
    errorType,
    digest,
    path,
    method: request.method,
    routePath: context.routePath
  });

  try {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (token) headers.authorization = `Bearer ${token}`;

    const payload = token ? {
      message: "LockStock server error",
      level: "error",
      correlationId,
      route: context.routePath,
      method: request.method,
      routeType: context.routeType
    } : {
      correlationId,
      error: { type: errorType, digest },
      request: { path, method: request.method },
      context: {
        routerKind: context.routerKind,
        routePath: context.routePath,
        routeType: context.routeType
      }
    };
    const response = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      redirect: token ? "error" : "follow",
      signal: AbortSignal.timeout(2_000)
    });
    if (!response.ok) throw new Error(`Observability endpoint returned HTTP ${response.status}.`);
  } catch (reportingError) {
    console.error("Observability error reporting failed", {
      message: reportingError instanceof Error ? reportingError.message : String(reportingError)
    });
  }
};
