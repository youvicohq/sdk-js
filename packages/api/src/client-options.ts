import type { Credentials, CredentialsContext } from "./credentials";

export const DEFAULT_BASE_URL = "https://api.youvico.com/api";

export type FetchLike = typeof fetch;

/**
 * Options used to configure a Youvico API client.
 */
export type ClientOptions = {
    /**
     * Supplies a bearer token per request, as an async function or an object
     * with `getToken()`. Use `credentials.apiKey()` or `credentials.workloadIdentity()`.
     */
    credentials: Credentials;

    /**
     * Base URL for the Youvico API.
     */
    baseUrl?: string;

    /**
     * Custom fetch implementation.
     */
    fetch?: FetchLike;

    /**
     * Request timeout in milliseconds.
     */
    timeoutMs?: number;

    /**
     * Additional headers sent with every request.
     */
    headers?: Record<string, string>;
};

export type ResolvedCredentials = {
    getToken(context: CredentialsContext): Promise<string>;
    invalidate?(token: string): void;
};

export type ResolvedClientOptions = {
    credentials: ResolvedCredentials;
    baseUrl: string;
    fetch: FetchLike;
    timeoutMs?: number;
    headers: Record<string, string>;
};

export function resolveClientOptions(options: ClientOptions): ResolvedClientOptions {
    const fetchImpl = options.fetch ?? globalThis.fetch;

    if (!fetchImpl) {
        throw new Error("A fetch implementation is required.");
    }

    const resolved: ResolvedClientOptions = {
        credentials: resolveCredentials(options.credentials),
        baseUrl: options.baseUrl ?? DEFAULT_BASE_URL,
        fetch: fetchImpl,
        headers: options.headers ?? {}
    };

    if (options.timeoutMs !== undefined) {
        resolved.timeoutMs = options.timeoutMs;
    }

    return resolved;
}

function resolveCredentials(credentials: Credentials): ResolvedCredentials {
    if (typeof credentials === "function") {
        return { getToken: context => credentials(context) };
    }

    if (typeof credentials?.getToken !== "function") {
        throw new TypeError("credentials must be a function or an object with getToken().");
    }

    return credentials;
}
