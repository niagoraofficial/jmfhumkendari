import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { RouteError, RouteNotFound } from "@/components/RouteFeedback";

export const getRouter = () => {
  // One client per request: a module-level QueryClient leaks cached data between SSR requests.
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        // Initial reloads can race with session restoration or a brief backend hiccup.
        // Retry transient failures, but never retry authorization or validation errors.
        retry: (failureCount, error) => {
          if (failureCount >= 2) return false;
          const candidate = error as { status?: number; statusCode?: number; code?: string };
          const status = candidate?.status ?? candidate?.statusCode;
          if (status === 400 || status === 401 || status === 403 || status === 404 || status === 422) {
            return false;
          }
          return candidate?.code !== "PGRST301" && candidate?.code !== "JWT_EXPIRED";
        },
        retryDelay: (attempt) => Math.min(500 * 2 ** attempt, 2_000),
      },
    },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultErrorComponent: RouteError,
    defaultNotFoundComponent: RouteNotFound,
    // Lets Query own freshness; set caching defaults on the QueryClient, not the router.
    defaultPreloadStaleTime: 0,
  });

  return router;
};
