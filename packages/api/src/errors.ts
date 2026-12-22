export type YouvicoErrorBody = {
    error: {
        code: string;
        message: string;
        details?: Record<string, unknown>;
    };
};

/**
 * Error thrown when the API returns an unsuccessful response.
 */
export class YouvicoError extends Error {
    /**
     * HTTP status code.
     */
    readonly status: number;

    /**
     * API error code. It is the same in every language, so branch on this value.
     */
    readonly code: string | undefined;

    /**
     * Extra information, only for some errors.
     */
    readonly details: Record<string, unknown> | undefined;

    /**
     * ID of the failed request, to include when you report an error.
     */
    readonly requestId: string | undefined;

    /**
     * Response headers.
     */
    readonly headers: Headers;

    /**
     * Parsed response body.
     */
    readonly body: unknown;

    constructor(options: {
        status: number;
        message: string;
        code: string | undefined;
        details?: Record<string, unknown> | undefined;
        headers: Headers;
        body: unknown;
    }) {
        super(options.message);
        this.name = "YouvicoError";
        this.status = options.status;
        this.code = options.code;
        this.details = options.details;
        this.requestId = options.headers.get("x-youvico-request-id") ?? undefined;
        this.headers = options.headers;
        this.body = options.body;
    }
}
