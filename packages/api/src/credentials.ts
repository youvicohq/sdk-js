import type { FetchLike } from "./client-options";
import { YouvicoError } from "./errors";

/**
 * Client context passed to a credentials provider when a token is needed.
 */
export type CredentialsContext = {
    /**
     * Base URL the client is configured with.
     */
    baseUrl: string;

    /**
     * Fetch implementation the client is configured with.
     */
    fetch: FetchLike;

    /**
     * Request timeout in milliseconds the client is configured with.
     */
    timeoutMs?: number;
};

/**
 * Function that returns a bearer token for the next request.
 */
export type TokenProvider = (context: CredentialsContext) => Promise<string>;

/**
 * Object that returns a bearer token for the next request.
 */
export type CredentialsProvider = {
    getToken(context: CredentialsContext): Promise<string>;

    /**
     * Called when the API rejects `token` with `401`. Providers that cache tokens
     * implement this to drop the cached token; the client then fetches a new token
     * and retries the request once.
     */
    invalidate?(token: string): void;
};

/**
 * Bearer token source used in place of an API key.
 */
export type Credentials = TokenProvider | CredentialsProvider;

/**
 * Options for {@link apiKey}.
 */
export type ApiKeyOptions = {
    /**
     * API key used to authenticate requests.
     *
     * Defaults to the `YOUVICO_API_KEY` environment variable.
     */
    key?: string;
};

/**
 * Options for {@link workloadIdentity}.
 */
export type WorkloadIdentityOptions = {
    /**
     * Trust rule ID registered in the YouViCo workspace.
     *
     * Defaults to the `YOUVICO_WIF_RULE_ID` environment variable.
     */
    ruleId?: string;

    /**
     * Returns the OIDC JWT issued by the workload's platform.
     *
     * Called once per exchange. With `jti` checks on, each JWT can be exchanged
     * only once, so return a fresh JWT on every call.
     *
     * Defaults to reading the file at `YOUVICO_IDENTITY_TOKEN_FILE` on each call,
     * then to the `YOUVICO_IDENTITY_TOKEN` environment variable.
     */
    identityTokenProvider?: () => Promise<string>;
};

export const WIF_TOKEN_PATH = "/auth/oauth/token";

/** The token endpoint sits at the server root, outside the `/api` prefix of `baseUrl`. */
export function getTokenUrl(baseUrl: string) {
    return `${baseUrl.replace(/\/+$/, "").replace(/\/api$/, "")}${WIF_TOKEN_PATH}`;
}
export const JWT_BEARER_GRANT_TYPE = "urn:ietf:params:oauth:grant-type:jwt-bearer";
export const MAX_ASSERTION_BYTES = 16 * 1024;

/** Start a background refresh when less than this remains. */
export const BACKGROUND_REFRESH_MS = 120_000;
/** Refresh before the request when less than this remains. */
export const BLOCKING_REFRESH_MS = 30_000;
/** After a failed exchange, wait at least this long before another background refresh. */
const BACKGROUND_RETRY_MS = 10_000;

type CachedToken = {
    token: string;
    expiresAt: number;
};

type TokenResponse = {
    access_token?: unknown;
    token_type?: unknown;
    expires_in?: unknown;
};

/**
 * Credentials that send an API key with every request.
 *
 * ```ts
 * const client = new Client({
 *     credentials: credentials.apiKey()
 * });
 * ```
 */
export function apiKey(options: ApiKeyOptions = {}): CredentialsProvider {
    const key = options.key ?? readEnv()["YOUVICO_API_KEY"];

    if (!key) {
        throw new TypeError("credentials.apiKey requires key or the YOUVICO_API_KEY environment variable.");
    }

    return { getToken: async () => key };
}

/**
 * Credentials that exchange the workload's platform-issued OIDC JWT for a
 * short-lived YouViCo access token.
 *
 * ```ts
 * const client = new Client({
 *     credentials: credentials.workloadIdentity({ ruleId: "<rule UUID>" })
 * });
 * ```
 */
export function workloadIdentity(options: WorkloadIdentityOptions = {}): CredentialsProvider {
    const env = readEnv();
    const ruleId = options.ruleId ?? env["YOUVICO_WIF_RULE_ID"];

    if (!ruleId) {
        throw new TypeError("credentials.workloadIdentity requires ruleId or the YOUVICO_WIF_RULE_ID environment variable.");
    }

    const identityTokenProvider = options.identityTokenProvider ?? defaultIdentityTokenProvider(env);
    let cached: CachedToken | undefined;
    let inFlight: Promise<CachedToken> | undefined;
    let failedAt: number | undefined;

    function refresh(context: CredentialsContext) {
        if (!inFlight) {
            // Settle cache and failure state before clearing inFlight, so no request sees a gap.
            inFlight = exchange(context, ruleId!, identityTokenProvider).then(
                (next) => {
                    cached = next;
                    failedAt = undefined;
                    inFlight = undefined;
                    return next;
                },
                (error: unknown) => {
                    failedAt = Date.now();
                    inFlight = undefined;
                    throw error;
                }
            );
        }

        return inFlight;
    }

    return {
        async getToken(context) {
            const now = Date.now();
            const remaining = cached ? cached.expiresAt - now : 0;

            if (cached && remaining > BLOCKING_REFRESH_MS) {
                const backgroundAllowed = failedAt === undefined || now - failedAt >= BACKGROUND_RETRY_MS;

                if (remaining <= BACKGROUND_REFRESH_MS && !inFlight && backgroundAllowed) {
                    refresh(context).catch(() => {
                        // The cached token is still usable; a later request tries again.
                    });
                }

                return cached.token;
            }

            return (await refresh(context)).token;
        },

        invalidate(token) {
            if (cached?.token === token) {
                cached = undefined;
            }
        }
    };
}

/**
 * Returns an identity token provider that reads the JWT from `path` on each call.
 *
 * Use it for tokens the platform rotates on disk, such as Kubernetes projected
 * service account tokens. Node.js only.
 */
export function identityTokenFromFile(path: string): () => Promise<string> {
    return async () => {
        const { readFile } = await import("node:fs/promises");

        return (await readFile(path, "utf8")).trim();
    };
}

function defaultIdentityTokenProvider(env: Record<string, string | undefined>): () => Promise<string> {
    const tokenFile = env["YOUVICO_IDENTITY_TOKEN_FILE"];

    if (tokenFile) {
        return identityTokenFromFile(tokenFile);
    }

    if (env["YOUVICO_IDENTITY_TOKEN"]) {
        return async () => {
            const token = readEnv()["YOUVICO_IDENTITY_TOKEN"];

            if (!token) {
                throw new TypeError("The YOUVICO_IDENTITY_TOKEN environment variable is empty.");
            }

            return token;
        };
    }

    throw new TypeError(
        "credentials.workloadIdentity requires identityTokenProvider, YOUVICO_IDENTITY_TOKEN_FILE, or YOUVICO_IDENTITY_TOKEN."
    );
}

async function exchange(context: CredentialsContext, ruleId: string, identityTokenProvider: () => Promise<string>): Promise<CachedToken> {
    const assertion = (await identityTokenProvider()).trim();

    if (!assertion) {
        throw new TypeError("The identity token provider returned an empty token.");
    }

    if (new TextEncoder().encode(assertion).byteLength > MAX_ASSERTION_BYTES) {
        throw new TypeError(`The identity token exceeds ${MAX_ASSERTION_BYTES} bytes.`);
    }

    const controller = context.timeoutMs ? new AbortController() : undefined;
    const timeout = controller ? setTimeout(() => controller.abort(), context.timeoutMs) : undefined;

    try {
        const init: RequestInit = {
            method: "POST",
            headers: {
                "content-type": "application/x-www-form-urlencoded",
                "accept": "application/json"
            },
            body: new URLSearchParams({
                grant_type: JWT_BEARER_GRANT_TYPE,
                assertion,
                wif_rule_id: ruleId
            }).toString()
        };

        if (controller) {
            init.signal = controller.signal;
        }

        const requestedAt = Date.now();
        const response = await context.fetch(getTokenUrl(context.baseUrl), init);
        const body = await readBody(response);

        if (!response.ok) {
            throw buildOAuthError(response, body);
        }

        const tokenResponse = (typeof body === "object" && body !== null ? body : {}) as TokenResponse;

        if (typeof tokenResponse.access_token !== "string" || typeof tokenResponse.expires_in !== "number") {
            throw new YouvicoError({
                status: response.status,
                message: "Token exchange returned an invalid response.",
                code: undefined,
                authenticated: undefined,
                headers: response.headers,
                body
            });
        }

        return {
            token: tokenResponse.access_token,
            // Measured from when the request was sent, so the cache never outlives the token.
            expiresAt: requestedAt + tokenResponse.expires_in * 1000
        };
    }
    finally {
        if (timeout) {
            clearTimeout(timeout);
        }
    }
}

async function readBody(response: Response) {
    const contentType = response.headers.get("content-type") ?? "";

    if (contentType.includes("application/json")) {
        return await response.json();
    }

    return await response.text();
}

function buildOAuthError(response: Response, body: unknown) {
    const oauth = typeof body === "object" && body !== null ? body as { error?: unknown; error_description?: unknown } : {};
    const code = typeof oauth.error === "string" ? oauth.error : undefined;
    const description = typeof oauth.error_description === "string" ? oauth.error_description : undefined;

    return new YouvicoError({
        status: response.status,
        message: `Workload identity token exchange failed: ${description ?? code ?? response.statusText}`,
        code,
        authenticated: false,
        headers: response.headers,
        body
    });
}

function readEnv(): Record<string, string | undefined> {
    const processLike = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;

    return processLike?.env ?? {};
}
