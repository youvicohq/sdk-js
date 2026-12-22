import type { ResolvedClientOptions } from "./client-options";
import { YouvicoError, type YouvicoErrorBody } from "./errors";

export type HttpMethod = "GET" | "QUERY" | "POST" | "PATCH" | "DELETE";

export type RequestOptions = {
    method: HttpMethod;
    path: string;

    /** Sent as JSON, or as it is when it is a `FormData`. */
    body?: unknown;
};

export type Transport = {
    request<T = unknown>(options: RequestOptions): Promise<T>;
};

export function createTransport(options: ResolvedClientOptions): Transport {
    const { credentials } = options;
    const credentialsContext = {
        baseUrl: options.baseUrl,
        fetch: options.fetch,
        ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {})
    };

    return {
        async request<T = unknown>(requestOptions: RequestOptions) {
            const token = await credentials.getToken(credentialsContext);
            const controller = options.timeoutMs ? new AbortController() : undefined;
            const timeout = controller ? setTimeout(() => controller.abort(), options.timeoutMs) : undefined;

            try {
                const init: RequestInit = {
                    method: requestOptions.method,
                    headers: buildHeaders(options, requestOptions, token)
                };

                if (requestOptions.body !== undefined) {
                    init.body = requestOptions.body instanceof FormData ? requestOptions.body : JSON.stringify(requestOptions.body);
                }

                if (controller) {
                    init.signal = controller.signal;
                }

                const url = buildUrl(options.baseUrl, requestOptions.path);
                let response = await options.fetch(url, init);

                // A cached token can be revoked or expire early: drop it, get a new one, retry once.
                if (response.status === 401 && credentials.invalidate) {
                    credentials.invalidate(token);
                    await response.body?.cancel();

                    const retryToken = await credentials.getToken(credentialsContext);

                    response = await options.fetch(url, { ...init, headers: buildHeaders(options, requestOptions, retryToken) });
                }

                if (!response.ok) {
                    throw await buildError(response);
                }

                if (response.status === 204) {
                    return undefined as T;
                }

                return (await response.json()) as T;
            }
            finally {
                if (timeout) {
                    clearTimeout(timeout);
                }
            }
        }
    };
}

function buildUrl(baseUrl: string, path: string) {
    const normalizedBase = baseUrl.replace(/\/+$/, "");
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;

    return `${normalizedBase}${normalizedPath}`;
}

function buildHeaders(options: ResolvedClientOptions, requestOptions: RequestOptions, token: string) {
    const headers: Record<string, string> = {
        ...lowercaseHeaders(options.headers),
        authorization: `Bearer ${token}`
    };

    if (requestOptions.body instanceof FormData) {
        // fetch adds the multipart boundary itself.
        delete headers["content-type"];
    }
    else if (requestOptions.body !== undefined) {
        headers["content-type"] = "application/json";
    }

    return headers;
}

function lowercaseHeaders(headers: Record<string, string>) {
    return Object.fromEntries(Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]));
}

async function buildError(response: Response) {
    const body = await readErrorBody(response);
    const error = isErrorBody(body) ? body.error : undefined;

    return new YouvicoError({
        status: response.status,
        message: error?.message ?? (response.statusText || `Request failed with status ${response.status}.`),
        code: error?.code,
        details: error?.details,
        headers: response.headers,
        body
    });
}

async function readErrorBody(response: Response) {
    const contentType = response.headers.get("content-type") ?? "";

    if (contentType.includes("application/json")) {
        return await response.json();
    }

    return await response.text();
}

function isErrorBody(value: unknown): value is YouvicoErrorBody {
    return typeof value === "object" && value !== null && typeof (value as YouvicoErrorBody).error === "object" && (value as YouvicoErrorBody).error !== null;
}
