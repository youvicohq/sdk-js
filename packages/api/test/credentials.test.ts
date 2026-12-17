import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Client, credentials, YouvicoError } from "../src";
import { getTokenUrl } from "../src/credentials";

const BASE_URL = "https://api.example.test/api";
const TOKEN_URL = "https://api.example.test/auth/oauth/token";
const RULE_ID = "11111111-1111-1111-1111-111111111111";

function json(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" }
    });
}

function tokenResponse(token: string, expiresIn = 3600) {
    return json({ access_token: token, token_type: "Bearer", expires_in: expiresIn, scope: "api" });
}

/**
 * Fake API: token exchanges return xwif.test.<n>; API calls echo the bearer token.
 */
function createFakeApi(options: { expiresIn?: number; rejectTokens?: Set<string> } = {}) {
    let exchanges = 0;
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
        if (String(url) === TOKEN_URL) {
            exchanges += 1;
            return tokenResponse(`xwif.test.${exchanges}`, options.expiresIn);
        }

        const authorization = (init?.headers as Record<string, string>)["authorization"]!;

        if (options.rejectTokens?.has(authorization.replace("Bearer ", ""))) {
            return json({ message: "Unauthorized", authenticated: false }, 401);
        }

        return json({ data: { authorization } });
    });

    return { fetchMock, exchangeCount: () => exchanges };
}

function apiCalls(fetchMock: ReturnType<typeof vi.fn>) {
    return fetchMock.mock.calls.filter(([url]) => String(url) !== TOKEN_URL);
}

function authorizationOf(call: unknown[]) {
    return ((call[1] as RequestInit).headers as Record<string, string>)["authorization"];
}

describe("credentials option", () => {
    it("uses a token function per request", async () => {
        const fetchMock = vi.fn(async () => json({ data: {} }));
        let n = 0;
        const client = new Client({
            credentials: async () => `fn-${++n}`,
            baseUrl: BASE_URL,
            fetch: fetchMock as typeof fetch
        });

        await client.ping();
        await client.ping();

        expect(authorizationOf(fetchMock.mock.calls[0]!)).toBe("Bearer fn-1");
        expect(authorizationOf(fetchMock.mock.calls[1]!)).toBe("Bearer fn-2");
    });

    it("uses an object with getToken and passes client context", async () => {
        const fetchMock = vi.fn(async () => json({ data: {} }));
        const getToken = vi.fn(async () => "obj-token");
        const client = new Client({ credentials: { getToken }, baseUrl: BASE_URL, fetch: fetchMock as typeof fetch });

        await client.ping();

        expect(getToken).toHaveBeenCalledWith({ baseUrl: BASE_URL, fetch: fetchMock });
        expect(authorizationOf(fetchMock.mock.calls[0]!)).toBe("Bearer obj-token");
    });

    it("rejects missing or conflicting auth options", () => {
        expect(() => new Client({} as never)).toThrow("Provide apiKey or credentials.");
        expect(() => new Client({ apiKey: "k", credentials: async () => "t" } as never)).toThrow("not both");
    });

    it("does not retry a 401 for credentials without invalidate", async () => {
        const fetchMock = vi.fn(async () => json({ message: "Unauthorized" }, 401));
        const client = new Client({ credentials: async () => "t", baseUrl: BASE_URL, fetch: fetchMock as typeof fetch });

        await expect(client.ping()).rejects.toBeInstanceOf(YouvicoError);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });
});

describe("credentials.apiKey", () => {
    afterEach(() => {
        delete process.env["YOUVICO_API_KEY"];
    });

    it("sends the given key", async () => {
        const fetchMock = vi.fn(async () => json({ data: {} }));
        const client = new Client({ credentials: credentials.apiKey({ key: "k1" }), baseUrl: BASE_URL, fetch: fetchMock as typeof fetch });

        await client.ping();

        expect(authorizationOf(fetchMock.mock.calls[0]!)).toBe("Bearer k1");
    });

    it("defaults to YOUVICO_API_KEY", async () => {
        process.env["YOUVICO_API_KEY"] = "env-key";
        const fetchMock = vi.fn(async () => json({ data: {} }));
        const client = new Client({ credentials: credentials.apiKey(), baseUrl: BASE_URL, fetch: fetchMock as typeof fetch });

        await client.ping();

        expect(authorizationOf(fetchMock.mock.calls[0]!)).toBe("Bearer env-key");
    });

    it("requires a key", () => {
        delete process.env["YOUVICO_API_KEY"];
        expect(() => credentials.apiKey()).toThrow("YOUVICO_API_KEY");
    });

    it("does not retry a 401", async () => {
        const fetchMock = vi.fn(async () => json({ message: "Invalid API key" }, 401));
        const client = new Client({ credentials: credentials.apiKey({ key: "bad" }), baseUrl: BASE_URL, fetch: fetchMock as typeof fetch });

        await expect(client.ping()).rejects.toMatchObject({ status: 401 });
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });
});

describe("credentials.workloadIdentity", () => {
    const savedEnv = { ...process.env };

    beforeEach(() => {
        delete process.env["YOUVICO_WIF_RULE_ID"];
        delete process.env["YOUVICO_IDENTITY_TOKEN_FILE"];
        delete process.env["YOUVICO_IDENTITY_TOKEN"];
    });

    afterEach(() => {
        process.env = { ...savedEnv };
        vi.useRealTimers();
    });

    it("exchanges the platform JWT and sends the access token", async () => {
        const { fetchMock } = createFakeApi();
        const client = new Client({
            credentials: credentials.workloadIdentity({ ruleId: RULE_ID, identityTokenProvider: async () => "platform.jwt\n" }),
            baseUrl: BASE_URL,
            fetch: fetchMock as typeof fetch
        });

        await client.ping();

        const [url, init] = fetchMock.mock.calls[0]!;

        expect(url).toBe(TOKEN_URL);
        expect(init).toMatchObject({
            method: "POST",
            headers: { "content-type": "application/x-www-form-urlencoded" }
        });
        expect(Object.fromEntries(new URLSearchParams(init!.body as string))).toEqual({
            grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
            assertion: "platform.jwt",
            wif_rule_id: RULE_ID
        });
        expect(authorizationOf(fetchMock.mock.calls[1]!)).toBe("Bearer xwif.test.1");
    });

    it("caches the token and shares one in-flight exchange", async () => {
        const { fetchMock, exchangeCount } = createFakeApi();
        const identityTokenProvider = vi.fn(async () => "jwt");
        const client = new Client({
            credentials: credentials.workloadIdentity({ ruleId: RULE_ID, identityTokenProvider }),
            baseUrl: BASE_URL,
            fetch: fetchMock as typeof fetch
        });

        await Promise.all([client.ping(), client.ping(), client.ping()]);
        await client.ping();

        expect(exchangeCount()).toBe(1);
        expect(identityTokenProvider).toHaveBeenCalledTimes(1);
        expect(apiCalls(fetchMock).map(authorizationOf)).toEqual(Array(4).fill("Bearer xwif.test.1"));
    });

    it("refreshes in the background within 120s of expiry and before the request within 30s", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        const { fetchMock, exchangeCount } = createFakeApi({ expiresIn: 3600 });
        const client = new Client({
            credentials: credentials.workloadIdentity({ ruleId: RULE_ID, identityTokenProvider: async () => "jwt" }),
            baseUrl: BASE_URL,
            fetch: fetchMock as typeof fetch
        });

        await client.ping();
        expect(exchangeCount()).toBe(1);

        // 100s left: use the cached token, refresh in the background.
        vi.setSystemTime(Date.now() + 3500_000);
        await client.ping();
        expect(authorizationOf(apiCalls(fetchMock).at(-1)!)).toBe("Bearer xwif.test.1");
        await vi.waitFor(() => expect(exchangeCount()).toBe(2));

        await client.ping();
        expect(authorizationOf(apiCalls(fetchMock).at(-1)!)).toBe("Bearer xwif.test.2");

        // 20s left on token 2: refresh before sending.
        vi.setSystemTime(Date.now() + 3580_000);
        await client.ping();
        expect(exchangeCount()).toBe(3);
        expect(authorizationOf(apiCalls(fetchMock).at(-1)!)).toBe("Bearer xwif.test.3");
    });

    it("keeps the cached token when a background refresh fails", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        let fail = false;
        const { fetchMock: inner } = createFakeApi();
        const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
            if (fail && String(url) === TOKEN_URL) {
                return json({ error: "invalid_request" }, 429);
            }

            return inner(url, init);
        });
        const client = new Client({
            credentials: credentials.workloadIdentity({ ruleId: RULE_ID, identityTokenProvider: async () => "jwt" }),
            baseUrl: BASE_URL,
            fetch: fetchMock as typeof fetch
        });

        await client.ping();
        fail = true;
        vi.setSystemTime(Date.now() + 3500_000);

        await client.ping();
        await client.ping();

        expect(apiCalls(fetchMock).map(authorizationOf)).toEqual(Array(3).fill("Bearer xwif.test.1"));
        // Second request is inside the 10s back-off, so only one failed exchange.
        expect(fetchMock.mock.calls.filter(([url]) => String(url) === TOKEN_URL)).toHaveLength(2);
    });

    it("on 401 drops the cache, exchanges once and retries once", async () => {
        const rejectTokens = new Set(["xwif.test.1"]);
        const { fetchMock, exchangeCount } = createFakeApi({ rejectTokens });
        const client = new Client({
            credentials: credentials.workloadIdentity({ ruleId: RULE_ID, identityTokenProvider: async () => "jwt" }),
            baseUrl: BASE_URL,
            fetch: fetchMock as typeof fetch
        });

        await client.ping();

        expect(exchangeCount()).toBe(2);
        expect(apiCalls(fetchMock).map(authorizationOf)).toEqual(["Bearer xwif.test.1", "Bearer xwif.test.2"]);
    });

    it("retries a 401 only once", async () => {
        const rejectTokens = new Set(["xwif.test.1", "xwif.test.2"]);
        const { fetchMock, exchangeCount } = createFakeApi({ rejectTokens });
        const client = new Client({
            credentials: credentials.workloadIdentity({ ruleId: RULE_ID, identityTokenProvider: async () => "jwt" }),
            baseUrl: BASE_URL,
            fetch: fetchMock as typeof fetch
        });

        await expect(client.ping()).rejects.toMatchObject({ status: 401 });
        expect(exchangeCount()).toBe(2);
        expect(apiCalls(fetchMock)).toHaveLength(2);
    });

    it("throws YouvicoError with the OAuth error code on a rejected exchange", async () => {
        const fetchMock = vi.fn(async () => json({ error: "invalid_grant", error_description: "nope" }, 400));
        const client = new Client({
            credentials: credentials.workloadIdentity({ ruleId: RULE_ID, identityTokenProvider: async () => "jwt" }),
            baseUrl: BASE_URL,
            fetch: fetchMock as typeof fetch
        });

        await expect(client.ping()).rejects.toMatchObject({
            name: "YouvicoError",
            status: 400,
            code: "invalid_grant",
            message: "Workload identity token exchange failed: nope"
        });
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("fetches a fresh JWT after a failed exchange", async () => {
        let attempt = 0;
        const fetchMock = vi.fn(async (url: string | URL | Request) => {
            if (String(url) === TOKEN_URL) {
                return ++attempt === 1 ? json({ error: "invalid_request" }, 429) : tokenResponse("xwif.test.ok");
            }

            return json({ data: {} });
        });
        let jwt = 0;
        const identityTokenProvider = vi.fn(async () => `jwt-${++jwt}`);
        const client = new Client({
            credentials: credentials.workloadIdentity({ ruleId: RULE_ID, identityTokenProvider }),
            baseUrl: BASE_URL,
            fetch: fetchMock as typeof fetch
        });

        await expect(client.ping()).rejects.toMatchObject({ status: 429, code: "invalid_request" });
        await client.ping();

        const assertions = fetchMock.mock.calls
            .filter(([url]) => String(url) === TOKEN_URL)
            .map(call => new URLSearchParams((call as unknown as [string, RequestInit])[1].body as string).get("assertion"));

        expect(assertions).toEqual(["jwt-1", "jwt-2"]);
    });

    it("rejects an assertion over 16KB before calling the API", async () => {
        const fetchMock = vi.fn();
        const client = new Client({
            credentials: credentials.workloadIdentity({ ruleId: RULE_ID, identityTokenProvider: async () => "a".repeat(16 * 1024 + 1) }),
            baseUrl: BASE_URL,
            fetch: fetchMock as typeof fetch
        });

        await expect(client.ping()).rejects.toThrow("exceeds 16384 bytes");
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("reads the rule ID and token from environment variables", async () => {
        process.env["YOUVICO_WIF_RULE_ID"] = RULE_ID;
        process.env["YOUVICO_IDENTITY_TOKEN"] = "env.jwt";
        const { fetchMock } = createFakeApi();
        const client = new Client({ credentials: credentials.workloadIdentity(), baseUrl: BASE_URL, fetch: fetchMock as typeof fetch });

        await client.ping();

        const params = new URLSearchParams(fetchMock.mock.calls[0]![1]!.body as string);

        expect(params.get("wif_rule_id")).toBe(RULE_ID);
        expect(params.get("assertion")).toBe("env.jwt");
    });

    it("prefers YOUVICO_IDENTITY_TOKEN_FILE and reads it on each exchange", async () => {
        const dir = await mkdtemp(join(tmpdir(), "youvico-wif-"));
        const file = join(dir, "token");

        try {
            await writeFile(file, "file.jwt.1\n");
            process.env["YOUVICO_WIF_RULE_ID"] = RULE_ID;
            process.env["YOUVICO_IDENTITY_TOKEN_FILE"] = file;
            process.env["YOUVICO_IDENTITY_TOKEN"] = "ignored";

            vi.useFakeTimers({ toFake: ["Date"] });
            const { fetchMock } = createFakeApi();
            const client = new Client({ credentials: credentials.workloadIdentity(), baseUrl: BASE_URL, fetch: fetchMock as typeof fetch });

            await client.ping();
            await writeFile(file, "file.jwt.2\n");
            vi.setSystemTime(Date.now() + 3590_000);
            await client.ping();

            const assertions = fetchMock.mock.calls
                .filter(([url]) => String(url) === TOKEN_URL)
                .map(call => new URLSearchParams(call[1]!.body as string).get("assertion"));

            expect(assertions).toEqual(["file.jwt.1", "file.jwt.2"]);
        }
        finally {
            await rm(dir, { recursive: true, force: true });
        }
    });

    it("requires a rule ID and an identity token source", () => {
        expect(() => credentials.workloadIdentity({ identityTokenProvider: async () => "jwt" })).toThrow("ruleId");
        expect(() => credentials.workloadIdentity({ ruleId: RULE_ID })).toThrow("identityTokenProvider");
    });
});

describe("credentials.identityTokenFromFile", () => {
    it("reads and trims the file on every call", async () => {
        const dir = await mkdtemp(join(tmpdir(), "youvico-wif-"));
        const file = join(dir, "token");

        try {
            const provider = credentials.identityTokenFromFile(file);

            await writeFile(file, "one\n");
            expect(await provider()).toBe("one");
            await writeFile(file, "two\n");
            expect(await provider()).toBe("two");
        }
        finally {
            await rm(dir, { recursive: true, force: true });
        }
    });
});

describe("getTokenUrl", () => {
    it("drops the /api prefix of baseUrl", () => {
        expect(getTokenUrl("https://api.youvico.com/api")).toBe("https://api.youvico.com/auth/oauth/token");
        expect(getTokenUrl("https://api.youvico.com/api/")).toBe("https://api.youvico.com/auth/oauth/token");
        expect(getTokenUrl("http://localhost:3000")).toBe("http://localhost:3000/auth/oauth/token");
    });
});
