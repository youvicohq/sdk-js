import { describe, expect, it, vi } from "vitest";
import { Client } from "../src";

function createClient() {
    const calls: { request: string; body: unknown }[] = [];
    const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
        const body = typeof init.body === "string" ? JSON.parse(init.body) as unknown : init.body;

        calls.push({ request: `${init.method} ${url.replace("https://api.example.test/api", "")}`, body });

        return Response.json({ data: [] });
    });

    return {
        client: new Client({ credentials: async () => "secret", baseUrl: "https://api.example.test/api", fetch: fetchMock as unknown as typeof fetch }),
        calls
    };
}

const sort = { type: "createdAt", direction: "desc" } as const;
const upload = { name: "a.mp4", size: 10 };
const parts = { parts: [{ partNumber: 1, eTag: "etag" }] };
const schedule = { name: "Shoot", startDate: "2026-12-24", startTime: null, endDate: null, endTime: null, color: "BLUE" } as const;
const generation = { output: { type: "IMAGE", model: "seedream-5.5" }, prompt: "A sneaker", attachments: [] } as const;

type Case = [request: string, call: (client: Client) => Promise<unknown>, body?: unknown];

const cases: Case[] = [
    ["GET /ping", c => c.ping()],

    ["GET /workspace/projects", c => c.projects.list()],
    ["GET /projects/p1", c => c.projects.get("p1")],
    ["POST /projects", c => c.projects.create({ name: "Launch", accessRange: "ONLY_PROJECT_MEMBER", members: [] }), { name: "Launch", accessRange: "ONLY_PROJECT_MEMBER", members: [] }],
    ["PATCH /projects/p1", c => c.projects.update("p1", { description: null }), { description: null }],
    ["POST /projects/p1/archive", c => c.projects.archive("p1")],
    ["POST /projects/p1/unarchive", c => c.projects.unarchive("p1")],
    ["QUERY /workspace/projects.archived", c => c.projects.listArchived(), {}],
    ["POST /projects/p1/delete", c => c.projects.scheduleDeletion("p1")],
    ["POST /projects/p1/delete.cancel", c => c.projects.cancelDeletion("p1")],
    ["GET /workspace/projects.deleted", c => c.projects.listDeleted()],

    ["GET /projects/p1/members", c => c.projectMembers.list("p1")],
    ["GET /projects/p1/guests", c => c.projectMembers.listGuests("p1")],
    ["POST /projects/p1/members", c => c.projectMembers.add("p1", { members: [{ user: { id: "u1" }, role: "PROJECT_MEMBER" }] }), { members: [{ user: { id: "u1" }, role: "PROJECT_MEMBER" }] }],
    ["PATCH /project-members/m1", c => c.projectMembers.update("m1", { role: "PROJECT_REVIEWER" }), { role: "PROJECT_REVIEWER" }],
    ["DELETE /project-members/m1", c => c.projectMembers.remove("m1")],

    ["GET /projects/p1/access-links", c => c.accessLinks.list("p1")],
    ["GET /project-access-links/l1", c => c.accessLinks.get("l1")],
    ["POST /projects/p1/access-links", c => c.accessLinks.create("p1", { role: "PROJECT_REVIEWER" }), { role: "PROJECT_REVIEWER" }],
    ["PATCH /project-access-links/l1", c => c.accessLinks.update("l1", { description: null }), { description: null }],
    ["DELETE /project-access-links/l1", c => c.accessLinks.delete("l1")],

    ["GET /projects/p1/schedules", c => c.schedules.list("p1")],
    ["GET /project-schedules/s1", c => c.schedules.get("s1")],
    ["POST /projects/p1/schedules", c => c.schedules.create("p1", schedule), schedule],
    ["PATCH /project-schedules/s1", c => c.schedules.update("s1", { color: "RED" }), { color: "RED" }],
    ["DELETE /project-schedules/s1", c => c.schedules.delete("s1")],

    ["GET /projects/p1/folders", c => c.folders.list("p1")],
    ["GET /folders/d1", c => c.folders.get("d1")],
    ["POST /projects/p1/folders", c => c.folders.create("p1", { name: "Renders", allowRestricted: true }), { name: "Renders", allowRestricted: true }],
    ["PATCH /folders/d1", c => c.folders.update("d1", { name: "Finals" }), { name: "Finals" }],
    ["PATCH /projects/p1/folders.order", c => c.folders.updateOrder("p1", { parent: null, folders: [{ id: "d1" }] }), { parent: null, folders: [{ id: "d1" }] }],
    ["DELETE /folders/d1", c => c.folders.delete("d1")],

    ["GET /projects/p1/files", c => c.files.list("p1")],
    ["GET /files/f1", c => c.files.get("f1")],
    ["POST /projects/p1/files/upload.multipart", c => c.files.startMultipartUpload("p1", { ...upload, allowRestricted: false }), { ...upload, allowRestricted: false }],
    ["POST /files/f1/upload.complete", c => c.files.completeUpload("f1", parts), parts],
    ["POST /projects/p1/files/upload.youtube", c => c.files.uploadYoutube("p1", { url: "https://youtu.be/dQw4w9WgXcQ", allowRestricted: true }), { url: "https://youtu.be/dQw4w9WgXcQ", allowRestricted: true }],
    ["PATCH /files/f1", c => c.files.update("f1", { name: "b.mp4" }), { name: "b.mp4" }],
    ["PATCH /projects/p1/files.order", c => c.files.updateOrder("p1", { folder: { id: "d1" }, files: [{ id: "f1" }] }), { folder: { id: "d1" }, files: [{ id: "f1" }] }],
    ["PATCH /files/f1/tag", c => c.files.updateTag("f1", { tag: "APPROVED" }), { tag: "APPROVED" }],
    ["POST /files/f1/download.url", c => c.files.getDownloadUrl("f1")],
    ["DELETE /files/f1", c => c.files.delete("f1")],
    ["POST /projects/p1/files/upload.generate", c => c.files.generate("p1", { ...generation, attachments: [], folder: null, allowRestricted: true }), { ...generation, folder: null, allowRestricted: true }],
    ["POST /projects/p1/files/upload.generate/estimate", c => c.files.estimateGeneration("p1", { ...generation, attachments: [] }), generation],

    ["GET /projects/p1/drafts", c => c.drafts.list("p1")],
    ["GET /drafts/r1", c => c.drafts.get("r1")],
    ["POST /projects/p1/drafts", c => c.drafts.create("p1", { name: "Teaser", type: "VIDEO" }), { name: "Teaser", type: "VIDEO" }],
    ["POST /drafts/r1/duplicate", c => c.drafts.duplicate("r1", { name: "Teaser 2" }), { name: "Teaser 2" }],
    ["QUERY /drafts/r1/nodes", c => c.drafts.listNodes("r1"), {}],
    ["QUERY /drafts/r1/nodes", c => c.drafts.listNodes("r1", { types: ["TRACK"], limit: 1000 }), { types: ["TRACK"], limit: 1000 }],
    ["QUERY /drafts/r1/node-rules", c => c.drafts.listNodeRules("r1", { types: ["TRACK"] }), { types: ["TRACK"] }],
    ["PATCH /drafts/r1/nodes", c => c.drafts.updateNodes("r1", { deleted: [{ id: "n1" }] }), { deleted: [{ id: "n1" }] }],

    ["GET /ai/models", c => c.aiModels.list()],
    ["POST /projects/p1/generation-attachments/upload.multipart", c => c.generationAttachments.startUpload("p1", upload), upload],
    ["POST /generation-attachments/g1/upload.complete", c => c.generationAttachments.completeUpload("g1", parts), parts],

    ["QUERY /files/f1/comments", c => c.comments.listForFile("f1", { sort, next: "cursor" }), { sort, next: "cursor" }],
    ["QUERY /projects/p1/comments", c => c.comments.listForProject("p1", { sort }), { sort }],
    ["QUERY /drafts/r1/comments", c => c.comments.listForDraft("r1", { sort }), { sort }],
    ["QUERY /comments/c1/replies", c => c.comments.replies("c1"), {}],
    ["GET /comments/c1", c => c.comments.get("c1")],
    ["POST /files/f1/comments", c => c.comments.createForFile("f1", { content: "Nice", anchor: 12000 }), { content: "Nice", anchor: 12000 }],
    ["POST /projects/p1/comments", c => c.comments.createForProject("p1", { content: "Reply", parent: { id: "c1" } }), { content: "Reply", parent: { id: "c1" } }],
    ["POST /drafts/r1/comments", c => c.comments.createForDraft("r1", { content: "Trim", node: { id: "n1" } }), { content: "Trim", node: { id: "n1" } }],
    ["PATCH /comments/c1", c => c.comments.update("c1", { content: "Updated" }), { content: "Updated" }],
    ["DELETE /comments/c1", c => c.comments.delete("c1")],

    ["POST /files/f1/comment-attachments/upload.multipart", c => c.commentAttachments.startForFile("f1", upload), upload],
    ["POST /projects/p1/comment-attachments/upload.multipart", c => c.commentAttachments.startForProject("p1", upload), upload],
    ["POST /comment-attachments/a1/upload.complete", c => c.commentAttachments.completeUpload("a1", parts), parts],
    ["POST /comment-attachments/a1/upload.cancel", c => c.commentAttachments.cancelUpload("a1")],
    ["POST /comment-attachments/a1/download.url", c => c.commentAttachments.getDownloadUrl("a1")],
    ["DELETE /comment-attachments/a1", c => c.commentAttachments.delete("a1")],

    ["GET /comments/c1/reactions", c => c.reactions.list("c1")],
    ["POST /comments/c1/reactions", c => c.reactions.create("c1", { emoji: { slug: "thumbs_up" } }), { emoji: { slug: "thumbs_up" } }],
    ["DELETE /comments/c1/reactions/thumbs_up", c => c.reactions.delete("c1", "thumbs_up")],

    ["GET /skills", c => c.skills.list()],
    ["GET /skills/k1", c => c.skills.get("k1")],
    ["POST /skills", c => c.skills.create({ data: "zip" }), expect.any(FormData)],
    ["POST /skills/k1/versions", c => c.skills.publishVersion("k1", { data: "zip" }), expect.any(FormData)],
    ["PATCH /skills/k1", c => c.skills.update("k1", { default: { id: "v1" } }), { default: { id: "v1" } }],
    ["DELETE /skills/k1", c => c.skills.delete("k1")],
    ["POST /skill-versions/v1/download.url", c => c.skillVersions.getDownloadUrl("v1")],
    ["DELETE /skill-versions/v1", c => c.skillVersions.delete("v1")],

    ["QUERY /workspace/search", c => c.workspace.search({ type: "FILE", keyword: "cut", project: { id: "p1" } }), { type: "FILE", keyword: "cut", project: { id: "p1" } }],
    ["GET /workspace/members", c => c.workspace.listMembers()],
    ["GET /workspace/members/credits", c => c.workspace.listMemberCredits()],
    ["QUERY /workspace/plan-credits", c => c.workspace.listPlanCredits(), {}],
    ["QUERY /workspace/purchased-credits", c => c.workspace.listPurchasedCredits({ prev: "cursor" }), { prev: "cursor" }],
    ["GET /workspace/usage", c => c.workspace.getUsage()]
];

describe("Client", () => {
    it.each(cases)("%s", async (request, call, body) => {
        const { client, calls } = createClient();

        await call(client);

        expect(calls).toEqual([{ request, body }]);
    });

    it("escapes values in the path", async () => {
        const { client, calls } = createClient();

        await client.files.get("../projects/p1");

        expect(calls[0]?.request).toBe("GET /files/..%2Fprojects%2Fp1");
    });
});
