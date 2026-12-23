import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Client } from "../src";

const tempDirs: string[] = [];

afterEach(async () => {
    await Promise.all(tempDirs.splice(0).map(dir => rm(dir, { recursive: true, force: true })));
});

/** An API that splits uploads into parts of `partSize`, and refuses a part of any other size, as the real one does. */
function createClient(partSize: number, failures: Record<number, number> = {}, failureStatus = 500) {
    const calls: { url: string; body: unknown }[] = [];
    let expected: number[] = [];
    let received = new Uint8Array();
    const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
        if (url.startsWith("https://upload.test/")) {
            const partNumber = Number(url.split("/").at(-1));
            const bytes = new Uint8Array(await new Response(init.body).arrayBuffer());

            if (failures[partNumber]) {
                failures[partNumber] -= 1;

                return new Response(null, { status: failureStatus });
            }

            if (bytes.length !== expected[partNumber - 1]) {
                return new Response(null, { status: 403 });
            }

            received.set(bytes, (partNumber - 1) * partSize);

            return new Response(null, { status: 200, headers: { etag: `"${partNumber}"` } });
        }

        const body = init.body === undefined ? undefined : JSON.parse(init.body as string) as { size: number };

        calls.push({ url: url.replace("https://api.example.test/api", ""), body });

        if (!body || url.endsWith("/upload.complete")) {
            return new Response(null, { status: 204 });
        }

        expected = Array.from({ length: Math.ceil(body.size / partSize) }, (_, index) => Math.min(partSize, body.size - index * partSize));
        received = new Uint8Array(body.size);

        return Response.json({ data: { id: "new1", parts: expected.map((_, index) => ({ partNumber: index + 1, url: `https://upload.test/${index + 1}` })) } }, { status: 201 });
    });

    return {
        client: new Client({ credentials: async () => "secret", baseUrl: "https://api.example.test/api", fetch: fetchMock as unknown as typeof fetch }),
        calls,
        received: () => received
    };
}

const bytes = (size: number) => Uint8Array.from({ length: size }, (_, index) => index % 251);

describe("uploads", () => {
    it("sends a file in 10,000,000-byte parts", async () => {
        const { client, calls, received } = createClient(10_000_000);
        const data = bytes(25_000_000);

        await expect(client.files.upload("p1", { name: "launch.mp4", data, allowRestricted: true })).resolves.toEqual({ id: "new1" });

        expect(Buffer.compare(received(), data)).toBe(0);
        expect(calls).toEqual([
            { url: "/projects/p1/files/upload.multipart", body: { name: "launch.mp4", allowRestricted: true, size: 25_000_000 } },
            { url: "/files/new1/upload.complete", body: { parts: [1, 2, 3].map(partNumber => ({ partNumber, eTag: `"${partNumber}"` })) } }
        ]);
    });

    it("reads a file from its path", async () => {
        const dir = await mkdtemp(join(tmpdir(), "youvico-sdk-"));
        const path = join(dir, "asset.bin");
        const data = bytes(12_000_000);

        tempDirs.push(dir);
        await writeFile(path, data);

        const { client, received } = createClient(10_000_000);

        await client.files.upload("p1", { name: "asset.bin", path, folder: { id: "d1" }, allowRestricted: false });

        expect(Buffer.compare(received(), data)).toBe(0);
    });

    it.each([
        ["a string", "hello"],
        ["a Blob", new Blob(["hello"])],
        ["an ArrayBuffer", new TextEncoder().encode("hello").buffer]
    ])("sends %s", async (_name, data) => {
        const { client, received } = createClient(10_000_000);

        await client.files.upload("p1", { name: "a.txt", data, allowRestricted: false });

        expect(new TextDecoder().decode(received())).toBe("hello");
    });

    it("sends attachments in 100,000,000-byte parts", async () => {
        const { client, calls } = createClient(100_000_000);
        const data = new Uint8Array(100_000_001);

        await client.generationAttachments.upload("p1", { name: "ref.mp4", data });
        await client.commentAttachments.uploadForFile("f1", { name: "note.txt", data: "hi" });
        await client.commentAttachments.uploadForProject("p1", { name: "note.txt", data: "hi" });

        expect(calls.map(call => call.url)).toEqual([
            "/projects/p1/generation-attachments/upload.multipart",
            "/generation-attachments/new1/upload.complete",
            "/files/f1/comment-attachments/upload.multipart",
            "/comment-attachments/new1/upload.complete",
            "/projects/p1/comment-attachments/upload.multipart",
            "/comment-attachments/new1/upload.complete"
        ]);
    });

    it("tries a failed part again", async () => {
        const { client, received } = createClient(10_000_000, { 2: 2 });
        const data = bytes(15_000_000);

        await client.files.upload("p1", { name: "a.mp4", data, allowRestricted: false });

        expect(Buffer.compare(received(), data)).toBe(0);
    });

    it("rejects without completing when a part keeps failing", async () => {
        const { client, calls } = createClient(10_000_000, { 1: 3 });

        await expect(client.files.upload("p1", { name: "a.mp4", data: "hello", allowRestricted: false })).rejects.toThrow("Failed to upload part 1: 500");

        expect(calls).toHaveLength(1);
    });

    it("does not try an expired part URL again", async () => {
        const { client, calls } = createClient(10_000_000, { 1: 1 }, 403);

        await expect(client.files.upload("p1", { name: "a.mp4", data: "hello", allowRestricted: false })).rejects.toThrow("Failed to upload part 1: 403");

        expect(calls).toHaveLength(1);
    });

    it("cancels a comment attachment upload whose part fails", async () => {
        const { client, calls } = createClient(100_000_000, { 1: 3 });

        await expect(client.commentAttachments.uploadForFile("f1", { name: "note.txt", data: "hi" })).rejects.toThrow("Failed to upload part 1: 500");

        expect(calls.map(call => call.url)).toEqual([
            "/files/f1/comment-attachments/upload.multipart",
            "/comment-attachments/new1/upload.cancel"
        ]);
    });
});
