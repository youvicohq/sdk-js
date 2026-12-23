import { resolveClientOptions, type ClientOptions, type ResolvedClientOptions } from "./client-options";
import { createTransport, type HttpMethod, type Transport } from "./transport";
import type * as T from "./types";
import { ATTACHMENT_PART_SIZE, FILE_PART_SIZE, uploadParts } from "./upload/multipart";
import { normalizeUploadSource, type NormalizedUploadSource } from "./upload/source";

/**
 * Client for the YouViCo API.
 *
 * Methods resolve to the response body, or to the new ID for `upload` helpers, and reject with a `YouvicoError` when the API returns an error.
 */
export class Client {
    private readonly options: ResolvedClientOptions;
    private readonly transport: Transport;

    constructor(options: ClientOptions) {
        this.options = resolveClientOptions(options);
        this.transport = createTransport(this.options);
    }

    /** Check that the credential works, and see its workspace and scopes. */
    public ping = () => this.request<T.DataResponse<T.PingResult>>("GET", "/ping");

    /** Projects. */
    public readonly projects = {
        /** List the projects you joined. Archived projects and ones scheduled for deletion are left out. */
        list: () => {
            return this.request<T.ListResponse<T.JoinedProject>>("GET", "/workspace/projects");
        },

        /** Get a project. */
        get: (id: string) => {
            return this.request<T.DataResponse<T.Project>>("GET", path`/projects/${id}`);
        },

        /** Create a project. */
        create: (params: T.CreateProjectParams) => {
            return this.request<T.DataResponse<T.Reference>>("POST", "/projects", params);
        },

        /** Update a project. */
        update: (id: string, params: T.UpdateProjectParams) => {
            return this.request<void>("PATCH", path`/projects/${id}`, params);
        },

        /** Archive a project. */
        archive: (id: string) => {
            return this.request<void>("POST", path`/projects/${id}/archive`);
        },

        /** Unarchive a project. */
        unarchive: (id: string) => {
            return this.request<void>("POST", path`/projects/${id}/unarchive`);
        },

        /** List archived projects. */
        listArchived: (params: T.PageParams = {}) => {
            return this.request<T.PaginatedResponse<T.ArchivedProject>>("QUERY", "/workspace/projects.archived", params);
        },

        /** Schedule a project for deletion. */
        scheduleDeletion: (id: string) => {
            return this.request<void>("POST", path`/projects/${id}/delete`);
        },

        /** Cancel a scheduled project deletion. */
        cancelDeletion: (id: string) => {
            return this.request<void>("POST", path`/projects/${id}/delete.cancel`);
        },

        /** List projects scheduled for deletion. */
        listDeleted: () => {
            return this.request<T.ListResponse<T.DeletedProject>>("GET", "/workspace/projects.deleted");
        }
    };

    /** Project members and guests. */
    public readonly projectMembers = {
        /** List project members. */
        list: (projectId: string) => {
            return this.request<T.ListResponse<T.ProjectMember>>("GET", path`/projects/${projectId}/members`);
        },

        /** List project guests. */
        listGuests: (projectId: string) => {
            return this.request<T.ListResponse<T.ProjectGuest>>("GET", path`/projects/${projectId}/guests`);
        },

        /** Add people to a project. */
        add: (projectId: string, params: T.AddProjectMembersParams) => {
            return this.request<T.ListResponse<T.Reference>>("POST", path`/projects/${projectId}/members`, params);
        },

        /** Change a project member's role. */
        update: (id: string, params: { role: T.AssignableProjectRole }) => {
            return this.request<void>("PATCH", path`/project-members/${id}`, params);
        },

        /** Remove a project member. */
        remove: (id: string) => {
            return this.request<void>("DELETE", path`/project-members/${id}`);
        }
    };

    /** Project access links. */
    public readonly accessLinks = {
        /** List a project's access links. */
        list: (projectId: string) => {
            return this.request<T.ListResponse<T.AccessLink>>("GET", path`/projects/${projectId}/access-links`);
        },

        /** Get an access link. */
        get: (id: string) => {
            return this.request<T.DataResponse<T.AccessLink>>("GET", path`/project-access-links/${id}`);
        },

        /** Create an access link. */
        create: (projectId: string, params: T.CreateAccessLinkParams) => {
            return this.request<T.DataResponse<T.Reference>>("POST", path`/projects/${projectId}/access-links`, params);
        },

        /** Update an access link. */
        update: (id: string, params: T.UpdateAccessLinkParams) => {
            return this.request<void>("PATCH", path`/project-access-links/${id}`, params);
        },

        /** Delete an access link. */
        delete: (id: string) => {
            return this.request<void>("DELETE", path`/project-access-links/${id}`);
        }
    };

    /** Project schedules. */
    public readonly schedules = {
        /** List a project's schedules. */
        list: (projectId: string) => {
            return this.request<T.ListResponse<T.ScheduleSummary>>("GET", path`/projects/${projectId}/schedules`);
        },

        /** Get a schedule. */
        get: (id: string) => {
            return this.request<T.DataResponse<T.Schedule>>("GET", path`/project-schedules/${id}`);
        },

        /** Create a schedule. */
        create: (projectId: string, params: T.CreateScheduleParams) => {
            return this.request<T.DataResponse<T.Reference>>("POST", path`/projects/${projectId}/schedules`, params);
        },

        /** Update a schedule. */
        update: (id: string, params: T.UpdateScheduleParams) => {
            return this.request<void>("PATCH", path`/project-schedules/${id}`, params);
        },

        /** Delete a schedule. */
        delete: (id: string) => {
            return this.request<void>("DELETE", path`/project-schedules/${id}`);
        }
    };

    /** Folders. */
    public readonly folders = {
        /** List a project's folders. */
        list: (projectId: string) => {
            return this.request<T.ListResponse<T.Folder>>("GET", path`/projects/${projectId}/folders`);
        },

        /** Get a folder. */
        get: (id: string) => {
            return this.request<T.DataResponse<T.Folder>>("GET", path`/folders/${id}`);
        },

        /** Create a folder. */
        create: (projectId: string, params: T.CreateFolderParams) => {
            return this.request<T.DataResponse<T.Reference>>("POST", path`/projects/${projectId}/folders`, params);
        },

        /** Update a folder. */
        update: (id: string, params: T.UpdateFolderParams) => {
            return this.request<void>("PATCH", path`/folders/${id}`, params);
        },

        /** Move folders into a parent and set their display order. */
        updateOrder: (projectId: string, params: T.UpdateFolderOrderParams) => {
            return this.request<void>("PATCH", path`/projects/${projectId}/folders.order`, params);
        },

        /** Delete a folder. */
        delete: (id: string) => {
            return this.request<void>("DELETE", path`/folders/${id}`);
        }
    };

    /** Project files. */
    public readonly files = {
        /** List a project's files. */
        list: (projectId: string) => {
            return this.request<T.ListResponse<T.ProjectFileSummary>>("GET", path`/projects/${projectId}/files`);
        },

        /** Get a file. */
        get: (id: string) => {
            return this.request<T.DataResponse<T.ProjectFile>>("GET", path`/files/${id}`);
        },

        /** Upload a file: split it into parts, send them, and complete the upload. */
        upload: async (projectId: string, { path, data, ...params }: T.UploadFileParams): Promise<T.Reference> => {
            const source = await normalizeUploadSource({ path, data } as T.UploadSource);
            const upload = await this.files.startMultipartUpload(projectId, { ...params, size: source.size });

            await this.files.completeUpload(upload.data.id, await this.sendParts(source, upload.data, FILE_PART_SIZE));

            return { id: upload.data.id };
        },

        /** Start a multipart upload to send in 10,000,000-byte parts yourself. `upload` does it for you. */
        startMultipartUpload: (projectId: string, params: T.StartFileUploadParams) => {
            return this.request<T.DataResponse<T.MultipartUpload>>("POST", path`/projects/${projectId}/files/upload.multipart`, params);
        },

        /** Complete a multipart upload. */
        completeUpload: (id: string, params: T.CompleteUploadParams) => {
            return this.request<void>("POST", path`/files/${id}/upload.complete`, params);
        },

        /** Add a YouTube video. */
        uploadYoutube: (projectId: string, params: T.UploadYoutubeParams) => {
            return this.request<T.DataResponse<T.Reference>>("POST", path`/projects/${projectId}/files/upload.youtube`, params);
        },

        /** Update a file. */
        update: (id: string, params: T.UpdateFileParams) => {
            return this.request<void>("PATCH", path`/files/${id}`, params);
        },

        /** Move files into a folder and set their display order. */
        updateOrder: (projectId: string, params: T.UpdateFileOrderParams) => {
            return this.request<void>("PATCH", path`/projects/${projectId}/files.order`, params);
        },

        /** Change a file's review tag. */
        updateTag: (id: string, params: { tag: T.FileTag }) => {
            return this.request<void>("PATCH", path`/files/${id}/tag`, params);
        },

        /** Issue a download URL that works for one hour. */
        getDownloadUrl: (id: string) => {
            return this.request<T.DataResponse<T.FileDownloadUrl>>("POST", path`/files/${id}/download.url`);
        },

        /** Delete a file. */
        delete: (id: string) => {
            return this.request<void>("DELETE", path`/files/${id}`);
        },

        /** Start generating a file with AI. The file is ready once its `status` is `UPLOADED`, and `generation.error` says why it failed. */
        generate: (projectId: string, params: T.GenerateFileParams) => {
            return this.request<T.DataResponse<T.Reference>>("POST", path`/projects/${projectId}/files/upload.generate`, params);
        },

        /** Estimate the credits a generation would use. */
        estimateGeneration: (projectId: string, params: T.EstimateGenerationParams) => {
            return this.request<T.DataResponse<{ credits: number }>>("POST", path`/projects/${projectId}/files/upload.generate/estimate`, params);
        }
    };

    /** Video and image drafts being edited. */
    public readonly drafts = {
        /** List a project's drafts. */
        list: (projectId: string) => {
            return this.request<T.ListResponse<T.DraftSummary>>("GET", path`/projects/${projectId}/drafts`);
        },

        /** Get a draft. */
        get: (id: string) => {
            return this.request<T.DataResponse<T.Draft>>("GET", path`/drafts/${id}`);
        },

        /** Create an empty draft. */
        create: (projectId: string, params: { name: string; type: T.DraftType }) => {
            return this.request<T.DataResponse<T.Reference>>("POST", path`/projects/${projectId}/drafts`, params);
        },

        /** Copy a draft into the same project. */
        duplicate: (id: string, params: { name: string }) => {
            return this.request<T.DataResponse<T.Reference>>("POST", path`/drafts/${id}/duplicate`, params);
        },

        /** List a draft's nodes. A parent comes before its children, and siblings are in display order. */
        listNodes: (id: string, params: T.ListDraftNodesParams = {}) => {
            return this.request<T.PaginatedResponse<T.DraftNode>>("QUERY", path`/drafts/${id}/nodes`, params);
        },

        /** List the allowed parents and the `data` schema of node types. Types the draft does not use are left out. */
        listNodeRules: (id: string, params: { types: T.DraftNodeType[] }) => {
            return this.request<T.ListResponse<T.DraftNodeRule>>("QUERY", path`/drafts/${id}/node-rules`, params);
        },

        /** Add, change, move and delete nodes. This cannot be undone, and skipped nodes come back with `isApplied: false`. */
        updateNodes: (id: string, params: T.UpdateDraftNodesParams) => {
            return this.request<T.DataResponse<T.UpdateDraftNodesResult>>("PATCH", path`/drafts/${id}/nodes`, params);
        }
    };

    /** AI models for `files.generate`. */
    public readonly aiModels = {
        /** List the output types and models with each model's settings schema. */
        list: () => {
            return this.request<T.ListResponse<T.GenerationModelGroup>>("GET", "/ai/models");
        }
    };

    /** Reference files for `files.generate`. */
    public readonly generationAttachments = {
        /** Upload a reference file. Use it within 23 hours. */
        upload: async (projectId: string, { path, data, ...params }: T.UploadAttachmentParams): Promise<T.Reference> => {
            const source = await normalizeUploadSource({ path, data } as T.UploadSource);
            const upload = await this.generationAttachments.startUpload(projectId, { ...params, size: source.size });

            await this.generationAttachments.completeUpload(upload.data.id, await this.sendParts(source, upload.data, ATTACHMENT_PART_SIZE));

            return { id: upload.data.id };
        },

        /** Start a multipart upload to send in 100,000,000-byte parts yourself. `upload` does it for you. */
        startUpload: (projectId: string, params: T.StartAttachmentUploadParams) => {
            return this.request<T.DataResponse<T.MultipartUpload>>("POST", path`/projects/${projectId}/generation-attachments/upload.multipart`, params);
        },

        /** Complete a multipart upload. */
        completeUpload: (id: string, params: T.CompleteUploadParams) => {
            return this.request<void>("POST", path`/generation-attachments/${id}/upload.complete`, params);
        }
    };

    /** Comments on files, projects and drafts. */
    public readonly comments = {
        /** List a file's comments. */
        listForFile: (fileId: string, params: T.ListCommentsParams) => {
            return this.request<T.PaginatedResponse<T.CommentSummary>>("QUERY", path`/files/${fileId}/comments`, params);
        },

        /** List a project's comments. */
        listForProject: (projectId: string, params: T.ListCommentsParams) => {
            return this.request<T.PaginatedResponse<T.CommentSummary>>("QUERY", path`/projects/${projectId}/comments`, params);
        },

        /** List a draft's comments. */
        listForDraft: (draftId: string, params: T.ListCommentsParams) => {
            return this.request<T.PaginatedResponse<T.DraftCommentSummary>>("QUERY", path`/drafts/${draftId}/comments`, params);
        },

        /** List a comment's replies. */
        replies: (id: string, params: T.PageParams = {}) => {
            return this.request<T.PaginatedResponse<T.CommentReply>>("QUERY", path`/comments/${id}/replies`, params);
        },

        /** Get a comment. */
        get: (id: string) => {
            return this.request<T.DataResponse<T.Comment>>("GET", path`/comments/${id}`);
        },

        /** Comment on a file, or reply with `parent`. */
        createForFile: (fileId: string, params: T.CreateFileCommentParams) => {
            return this.request<T.DataResponse<T.Reference>>("POST", path`/files/${fileId}/comments`, params);
        },

        /** Comment on a project, or reply with `parent`. */
        createForProject: (projectId: string, params: T.CreateProjectCommentParams) => {
            return this.request<T.DataResponse<T.Reference>>("POST", path`/projects/${projectId}/comments`, params);
        },

        /** Comment on a draft or one of its nodes, or reply with `parent`. */
        createForDraft: (draftId: string, params: T.CreateDraftCommentParams) => {
            return this.request<T.DataResponse<T.Reference>>("POST", path`/drafts/${draftId}/comments`, params);
        },

        /** Update your comment. */
        update: (id: string, params: T.UpdateCommentParams) => {
            return this.request<void>("PATCH", path`/comments/${id}`, params);
        },

        /** Delete your comment. */
        delete: (id: string) => {
            return this.request<void>("DELETE", path`/comments/${id}`);
        }
    };

    /** Files attached to comments. */
    public readonly commentAttachments = {
        /** Upload an attachment for a file comment. */
        uploadForFile: async (fileId: string, params: T.UploadAttachmentParams) => {
            return await this.uploadCommentAttachment(params, start => this.commentAttachments.startForFile(fileId, start));
        },

        /** Upload an attachment for a project or draft comment. */
        uploadForProject: async (projectId: string, params: T.UploadAttachmentParams) => {
            return await this.uploadCommentAttachment(params, start => this.commentAttachments.startForProject(projectId, start));
        },

        /** Start a multipart upload for a file comment to send in 100,000,000-byte parts yourself. */
        startForFile: (fileId: string, params: T.StartAttachmentUploadParams) => {
            return this.request<T.DataResponse<T.MultipartUpload>>("POST", path`/files/${fileId}/comment-attachments/upload.multipart`, params);
        },

        /** Start a multipart upload for a project or draft comment to send in 100,000,000-byte parts yourself. */
        startForProject: (projectId: string, params: T.StartAttachmentUploadParams) => {
            return this.request<T.DataResponse<T.MultipartUpload>>("POST", path`/projects/${projectId}/comment-attachments/upload.multipart`, params);
        },

        /** Complete a multipart upload. */
        completeUpload: (id: string, params: T.CompleteUploadParams) => {
            return this.request<void>("POST", path`/comment-attachments/${id}/upload.complete`, params);
        },

        /** Cancel a multipart upload. */
        cancelUpload: (id: string) => {
            return this.request<void>("POST", path`/comment-attachments/${id}/upload.cancel`);
        },

        /** Issue a download URL. */
        getDownloadUrl: (id: string) => {
            return this.request<T.DataResponse<T.DownloadUrl>>("POST", path`/comment-attachments/${id}/download.url`);
        },

        /** Delete an attachment. */
        delete: (id: string) => {
            return this.request<void>("DELETE", path`/comment-attachments/${id}`);
        }
    };

    /** Emoji reactions to comments. */
    public readonly reactions = {
        /** List a comment's reactions. */
        list: (commentId: string) => {
            return this.request<T.ListResponse<T.Reaction>>("GET", path`/comments/${commentId}/reactions`);
        },

        /** React with an emoji slug such as `thumbs_up`. */
        create: (commentId: string, params: { emoji: { slug: string } }) => {
            return this.request<void>("POST", path`/comments/${commentId}/reactions`, params);
        },

        /** Remove your reaction. */
        delete: (commentId: string, slug: string) => {
            return this.request<void>("DELETE", path`/comments/${commentId}/reactions/${slug}`);
        }
    };

    /** Workspace skills. */
    public readonly skills = {
        /** List skills. */
        list: () => {
            return this.request<T.ListResponse<T.SkillSummary>>("GET", "/skills");
        },

        /** Get a skill and its versions. */
        get: (id: string) => {
            return this.request<T.DataResponse<T.Skill>>("GET", path`/skills/${id}`);
        },

        /** Create a skill from the zip package of an Agent Skills folder. */
        create: async (params: T.UploadSkillParams) => {
            return await this.request<T.DataResponse<T.Reference>>("POST", "/skills", await skillPackage(params));
        },

        /** Upload a new version, which becomes the skill's default. */
        publishVersion: async (id: string, params: T.UploadSkillParams) => {
            return await this.request<T.DataResponse<T.Reference>>("POST", path`/skills/${id}/versions`, await skillPackage(params));
        },

        /** Change a skill's default version. */
        update: (id: string, params: { default: T.Reference }) => {
            return this.request<void>("PATCH", path`/skills/${id}`, params);
        },

        /** Delete a skill. */
        delete: (id: string) => {
            return this.request<void>("DELETE", path`/skills/${id}`);
        }
    };

    /** Skill versions. */
    public readonly skillVersions = {
        /** Issue a download URL for a version's package. */
        getDownloadUrl: (id: string) => {
            return this.request<T.DataResponse<T.DownloadUrl>>("POST", path`/skill-versions/${id}/download.url`);
        },

        /** Delete a version. */
        delete: (id: string) => {
            return this.request<void>("DELETE", path`/skill-versions/${id}`);
        }
    };

    /** The workspace the credential belongs to. */
    public readonly workspace = {
        /** Search one type of item you can access by keyword. */
        search: <Type extends T.SearchType>(params: T.SearchParams<Type>) => {
            return this.request<T.PaginatedResponse<T.SearchResults[Type]>>("QUERY", "/workspace/search", params);
        },

        /** List workspace members. */
        listMembers: () => {
            return this.request<T.ListResponse<T.WorkspaceMember>>("GET", "/workspace/members");
        },

        /** List each member's credit limit and use. */
        listMemberCredits: () => {
            return this.request<T.ListResponse<T.MemberCredits>>("GET", "/workspace/members/credits");
        },

        /** List plan credits. */
        listPlanCredits: (params: T.PageParams = {}) => {
            return this.request<T.PaginatedResponse<T.PlanCredit>>("QUERY", "/workspace/plan-credits", params);
        },

        /** List purchased credits. */
        listPurchasedCredits: (params: T.PageParams = {}) => {
            return this.request<T.PaginatedResponse<T.PurchasedCredit>>("QUERY", "/workspace/purchased-credits", params);
        },

        /** Get the workspace's usage and limits. */
        getUsage: () => {
            return this.request<T.DataResponse<T.WorkspaceUsage>>("GET", "/workspace/usage");
        }
    };

    private request<R>(method: HttpMethod, path: string, body?: unknown) {
        return this.transport.request<R>({ method, path, body });
    }

    private sendParts(source: NormalizedUploadSource, upload: T.MultipartUpload, partSize: number) {
        return uploadParts({ fetch: this.options.fetch, source, upload, partSize });
    }

    private async uploadCommentAttachment(
        { path, data, name }: T.UploadAttachmentParams,
        start: (params: T.StartAttachmentUploadParams) => Promise<T.DataResponse<T.MultipartUpload>>
    ): Promise<T.Reference> {
        const source = await normalizeUploadSource({ path, data } as T.UploadSource);
        const upload = await start({ name, size: source.size });
        let parts: T.CompleteUploadParams;

        try {
            parts = await this.sendParts(source, upload.data, ATTACHMENT_PART_SIZE);
        }
        catch (error) {
            // Release the unfinished upload. The part failure is the error to report.
            await this.commentAttachments.cancelUpload(upload.data.id).catch(() => undefined);
            throw error;
        }

        await this.commentAttachments.completeUpload(upload.data.id, parts);

        return { id: upload.data.id };
    }
}

/** Builds a request path with its values escaped. */
function path(strings: TemplateStringsArray, ...values: string[]) {
    return strings.reduce((result, part, index) => result + encodeURIComponent(values[index - 1] ?? "") + part);
}

async function skillPackage(params: T.UploadSkillParams) {
    const source = await normalizeUploadSource(params);
    const form = new FormData();

    form.set("file", new Blob([await source.readPart(0, source.size) as BlobPart], { type: "application/zip" }), "skill.zip");

    return form;
}
