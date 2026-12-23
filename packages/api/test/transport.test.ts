import { describe, expect, it, vi } from "vitest";
import { resolveClientOptions } from "../src/client-options";
import { YouvicoError } from "../src/errors";
import { createTransport } from "../src/transport";

function createTestTransport(response: () => Response) {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => response());

    return {
        transport: createTransport(resolveClientOptions({
            credentials: async () => "secret",
            baseUrl: "https://api.example.test/api",
            headers: { "X-App": "demo" },
            fetch: fetchMock as unknown as typeof fetch
        })),
        fetchMock
    };
}

describe("transport", () => {
    it("sends the credential, custom headers, and a JSON body", async () => {
        const { transport, fetchMock } = createTestTransport(() => Response.json({ data: [] }));

        await transport.request({ method: "QUERY", path: "/projects", body: { keyword: "launch" } });

        expect(fetchMock).toHaveBeenCalledWith("https://api.example.test/api/projects", {
            method: "QUERY",
            headers: { "authorization": "Bearer secret", "x-app": "demo", "content-type": "application/json" },
            body: "{\"keyword\":\"launch\"}"
        });
    });

    it("leaves the content type of a form to fetch", async () => {
        const { transport, fetchMock } = createTestTransport(() => Response.json({ data: {} }));
        const form = new FormData();

        await transport.request({ method: "POST", path: "/skills", body: form });

        const init = fetchMock.mock.calls[0]?.[1];

        expect(init?.body).toBe(form);
        expect(init?.headers).not.toHaveProperty("content-type");
    });

    it("returns undefined for 204", async () => {
        const { transport } = createTestTransport(() => new Response(null, { status: 204 }));

        await expect(transport.request({ method: "DELETE", path: "/files/f1" })).resolves.toBeUndefined();
    });

    it("throws a YouvicoError with the API's error", async () => {
        const { transport } = createTestTransport(() => Response.json({
            error: { code: "INVALID_REQUEST_BODY_EXCEPTION", message: "The request contains an invalid value.", details: { property: "keyword" } }
        }, { status: 400, headers: { "x-youvico-request-id": "4bf92f3577b34da6a3ce929d0e0e4736" } }));

        const error = await transport.request({ method: "QUERY", path: "/projects", body: {} }).catch((cause: unknown) => cause);

        expect(error).toBeInstanceOf(YouvicoError);
        expect(error).toMatchObject({
            status: 400,
            code: "INVALID_REQUEST_BODY_EXCEPTION",
            message: "The request contains an invalid value.",
            details: { property: "keyword" },
            requestId: "4bf92f3577b34da6a3ce929d0e0e4736"
        });
    });

    it("throws a YouvicoError for a response that is not JSON", async () => {
        const { transport } = createTestTransport(() => new Response("Bad gateway", { status: 502 }));

        await expect(transport.request({ method: "GET", path: "/ping" })).rejects.toMatchObject({ status: 502, code: undefined, body: "Bad gateway" });
    });
});
