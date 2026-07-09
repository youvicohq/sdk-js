import { describe, expect, it, vi } from "vitest";
import { Client } from "../src";

function createClient(responseBody: unknown = { data: [] }) {
    const fetchMock = vi.fn(async () =>
        new Response(JSON.stringify(responseBody), {
            status: 200,
            headers: { "content-type": "application/json" }
        })
    );

    return {
        client: new Client({
            apiKey: "secret",
            baseUrl: "https://api.example.test/api",
            fetch: fetchMock as typeof fetch
        }),
        fetchMock
    };
}

describe("Client", () => {
    it("maps resource methods to documented paths", async () => {
        const { client, fetchMock } = createClient();

        await client.ping();
        await client.projects.create({
            name: "Launch Review",
            description: "Public API project",
            members: [{
                user: { id: "00000000-0000-0000-0000-000000000001" },
                role: "PROJECT_REVIEWER"
            }],
            accessRange: "ALLOW_WORKSPACE_MEMBER"
        });
        await client.projects.search({ query: "launch", sort: { type: "createdAt", direction: "desc" } });
        await client.projects.get("p1");
        await client.projects.update("p1", {
            name: "Updated Launch Review",
            description: null,
            accessRange: "ONLY_PROJECT_MEMBER"
        });
        await client.projects.scheduleDeletion("p1");
        await client.projects.cancelDeletion("p1");
        await client.folders.list("p1");
        await client.folders.create("p1", { name: "Renders" });
        await client.folders.update("f1", { name: "Finals" });
        await client.folders.delete("f1");
        await client.files.list("p1");
        await client.files.get("file1");
        await client.files.startMultipartUpload("p1", { name: "a.mp4", size: 10 });
        await client.files.completeUpload("file1", { parts: [{ partNumber: 1, eTag: "etag" }] });
        await client.files.uploadYoutube("p1", { url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" });
        await client.files.update("file1", { description: "Ready", folder: { id: "folder1" } });
        await client.files.updateTag("file1", { tag: "APPROVED" });
        await client.files.delete("file1");
        await client.comments.listForFile("file1", { next: "next-cursor" });
        await client.comments.listForProject("p1", { prev: "prev-cursor" });
        await client.comments.createForFile("file1", { content: "Nice", anchor: 12, duration: 3, attachments: [{ id: "CA1234567890ABCD" }] });
        await client.comments.createForFile("file1", { attachments: [{ id: "CA2234567890ABCD" }] });
        await client.comments.createForProject("p1", { content: "Project note", parent: { id: "comment1" } });
        await client.comments.update("comment1", { content: "Updated" });
        await client.comments.delete("comment1");
        await client.comments.replies("comment1");
        await client.commentAttachments.startForProject("p1", { name: "project.txt", size: 10 });
        await client.commentAttachments.startForFile("file1", { name: "file.txt", size: 20 });
        await client.commentAttachments.completeUpload("CA1234567890ABCD", { parts: [{ partNumber: 1, eTag: "etag" }] });
        await client.commentAttachments.cancelUpload("CA1234567890ABCD");
        await client.commentAttachments.delete("CA1234567890ABCD");
        await client.reactions.list("comment1");
        await client.reactions.create("comment1", { type: "👍" });
        await client.reactions.delete("comment1", { type: "👍" });
        await client.skills.list();
        await client.skills.create({
            name: "Review Helper",
            description: "Summarizes review context.",
            metadata: { category: "review" },
            allowedTools: ["browser"],
            license: "MIT"
        });
        await client.skills.get("SK1234567890ABCD");
        await client.skills.update("SK1234567890ABCD", {
            name: "Updated Helper",
            default: { id: "SV1234567890ABCD" }
        });
        await client.skills.update("SK1234567890ABCD", {
            metadata: null,
            allowedTools: null,
            license: null
        });
        await client.skills.delete("SK1234567890ABCD");
        await client.skills.publishVersion("SK1234567890ABCD", {
            content: "Review body.",
            note: "Initial release.",
            isDefault: true
        });
        await client.skillVersions.get("SV1234567890ABCD");
        await client.skillVersions.delete("SV1234567890ABCD");

        const calls = (fetchMock.mock.calls as unknown as Array<[string, RequestInit]>).map(([url, init]) => ({ url, method: init.method }));
        const bodies = (fetchMock.mock.calls as unknown as Array<[string, RequestInit]>).map(([, init]) => init.body);
        expect(calls).toContainEqual({ url: "https://api.example.test/api/ping", method: "GET" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/projects", method: "POST" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/projects/search?query=launch&sort.type=createdAt&sort.direction=desc", method: "GET" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/projects/p1", method: "GET" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/projects/p1", method: "PATCH" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/projects/p1/delete", method: "POST" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/projects/p1/delete.cancel", method: "POST" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/projects/p1/folders", method: "GET" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/folders/f1", method: "PATCH" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/projects/p1/files", method: "GET" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/files/file1/upload.complete", method: "POST" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/files/file1/tag", method: "PATCH" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/files/file1/comments?next=next-cursor", method: "GET" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/projects/p1/comments?prev=prev-cursor", method: "GET" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/projects/p1/comments", method: "POST" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/comments/comment1", method: "PATCH" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/comments/comment1", method: "DELETE" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/projects/p1/comment-attachments/upload.multipart", method: "POST" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/files/file1/comment-attachments/upload.multipart", method: "POST" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/comment-attachments/CA1234567890ABCD/upload.complete", method: "POST" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/comment-attachments/CA1234567890ABCD/upload.cancel", method: "POST" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/comment-attachments/CA1234567890ABCD", method: "DELETE" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/comments/comment1/reactions", method: "DELETE" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/skills", method: "GET" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/skills", method: "POST" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/skills/SK1234567890ABCD", method: "GET" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/skills/SK1234567890ABCD", method: "PATCH" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/skills/SK1234567890ABCD", method: "DELETE" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/skills/SK1234567890ABCD/versions", method: "POST" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/skill-versions/SV1234567890ABCD", method: "GET" });
        expect(calls).toContainEqual({ url: "https://api.example.test/api/skill-versions/SV1234567890ABCD", method: "DELETE" });
        expect(bodies).toContain(JSON.stringify({
            name: "Launch Review",
            description: "Public API project",
            members: [{
                user: { id: "00000000-0000-0000-0000-000000000001" },
                role: "PROJECT_REVIEWER"
            }],
            accessRange: "ALLOW_WORKSPACE_MEMBER"
        }));
        expect(bodies).toContain(JSON.stringify({
            name: "Updated Launch Review",
            description: null,
            accessRange: "ONLY_PROJECT_MEMBER"
        }));
        expect(bodies).toContain(JSON.stringify({ description: "Ready", folder: { id: "folder1" } }));
        expect(bodies).toContain(JSON.stringify({ content: "Nice", anchor: 12, duration: 3, attachments: [{ id: "CA1234567890ABCD" }] }));
        expect(bodies).toContain(JSON.stringify({ attachments: [{ id: "CA2234567890ABCD" }] }));
        expect(bodies).toContain(JSON.stringify({ content: "Project note", parent: { id: "comment1" } }));
        expect(bodies).toContain(JSON.stringify({ name: "project.txt", size: 10 }));
        expect(bodies).toContain(JSON.stringify({ name: "file.txt", size: 20 }));
        expect(bodies).toContain(JSON.stringify({ parts: [{ partNumber: 1, eTag: "etag" }] }));
        expect(bodies).toContain(JSON.stringify({ content: "Updated" }));
        expect(bodies).toContain(JSON.stringify({
            name: "Review Helper",
            description: "Summarizes review context.",
            metadata: { category: "review" },
            allowedTools: ["browser"],
            license: "MIT"
        }));
        expect(bodies).toContain(JSON.stringify({
            name: "Updated Helper",
            default: { id: "SV1234567890ABCD" }
        }));
        expect(bodies).toContain(JSON.stringify({
            metadata: null,
            allowedTools: null,
            license: null
        }));
        expect(bodies).toContain(JSON.stringify({
            content: "Review body.",
            note: "Initial release.",
            isDefault: true
        }));
    });

    it("sends comment replies with parent object", async () => {
        const { client, fetchMock } = createClient();

        await client.comments.createForFile("file1", { content: "Reply", parent: { id: "comment1" } });

        const body = (fetchMock.mock.calls as unknown as Array<[string, RequestInit]>)[0]?.[1].body;

        expect(body).toBe(JSON.stringify({ content: "Reply", parent: { id: "comment1" } }));
    });

    it("allows project creation without members", async () => {
        const { client, fetchMock } = createClient();

        await client.projects.create({
            name: "No Member Project",
            accessRange: "ONLY_PROJECT_MEMBER"
        });

        const body = (fetchMock.mock.calls as unknown as Array<[string, RequestInit]>)[0]?.[1].body;

        expect(body).toBe(JSON.stringify({
            name: "No Member Project",
            accessRange: "ONLY_PROJECT_MEMBER"
        }));
    });

    it("rejects unsupported reaction emoji before sending a request", async () => {
        const { client, fetchMock } = createClient();

        expect(() => client.reactions.create("comment1", { type: "not-emoji" })).toThrow("Unsupported reaction emoji");
        expect(fetchMock).not.toHaveBeenCalled();
    });
});
