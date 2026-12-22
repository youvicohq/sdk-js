/** Response with a single result. */
export type DataResponse<T> = { data: T };

/** Response with every item at once. */
export type ListResponse<T> = { data: T[] };

/** Response with one page of items. */
export type PaginatedResponse<T> = {
    data: T[];
    page: {
        /** Cursor for the next page, or `null` on the last one. */
        next: string | null;

        /** Cursor for the previous page, or `null` on the first one. */
        prev: string | null;
    };
};

/** Cursor of the page to load. Send only one of `next` and `prev`. */
export type PageParams = {
    /** `page.next` of the current page. */
    next?: string;

    /** `page.prev` of the current page. */
    prev?: string;
};

/** Reference to another resource. */
export type Reference = { id: string };

/** Reference to a person. `workspace` is `null` for a guest or someone who has left. */
export type PersonReference = {
    /** User ID. */
    id: string;
    workspace: { id: string; member: Reference } | null;
};

export type PingResult = {
    pong: true;

    /** Workspace the credential belongs to. */
    workspace: { id: string; name: string; avatarUrl: string | null };

    /** Scopes granted to the credential. */
    scopes: string[];
};

// Projects

export type ProjectAccessRange = "ONLY_PROJECT_MEMBER" | "ALLOW_WORKSPACE_MEMBER";
export type ProjectRole = "PROJECT_OWNER" | "PROJECT_MANAGER" | "PROJECT_MEMBER" | "PROJECT_REVIEWER" | "PROJECT_RESTRICTED_REVIEWER";

/** Role you can give a project member. */
export type AssignableProjectRole = Exclude<ProjectRole, "PROJECT_OWNER">;

/** Role an access link or a guest can have. */
export type GuestProjectRole = Exclude<AssignableProjectRole, "PROJECT_MANAGER">;

type ProjectBase = {
    id: string;
    name: string;
    description: string | null;
    accessRange: ProjectAccessRange;
};

export type Project = ProjectBase & {
    createdAt: string;

    /** When the project will be deleted, once deletion is scheduled. */
    destroyedAt: string | null;
    archivedAt: string | null;
};

export type ProjectSummary = ProjectBase & { archivedAt: string | null; updatedAt: string };
export type ArchivedProject = ProjectBase & { createdAt: string; archivedAt: string };
export type DeletedProject = ProjectBase & { createdAt: string; destroyedAt: string };

export type SearchProjectsParams = PageParams & {
    /** Search keyword, 1-255 characters. */
    keyword: string;
};

export type CreateProjectParams = {
    name: string;
    description?: string;
    accessRange: ProjectAccessRange;

    /** Members to add with the project. Send `[]` for none. */
    members: { user: Reference; role: AssignableProjectRole }[];
};

/** Only the fields you send change. */
export type UpdateProjectParams = {
    name?: string;
    description?: string | null;
    accessRange?: ProjectAccessRange;
};

export type ProjectMember = {
    id: string;
    role: ProjectRole;
    user: { id: string; name: string; email: string; avatarUrl: string | null };
    workspace: {
        id: string;
        member: { id: string; displayName: string | null; avatarUrl: string | null };
    };
};

export type ProjectGuest = {
    id: string;
    role: GuestProjectRole;
    createdAt: string;
    user: { id: string; name: string; email: string; avatarUrl: string | null };
};

export type AddProjectMembersParams = {
    members: {
        user: Reference;

        /** Workspace the person joins through. */
        workspace?: Reference;
        role: AssignableProjectRole;
    }[];
};

export type AccessLink = {
    id: string;
    accessKey: string | null;
    description: string | null;
    role: GuestProjectRole;
    createdAt: string;
};

export type CreateAccessLinkParams = { role: GuestProjectRole; description?: string };

/** Only the fields you send change. */
export type UpdateAccessLinkParams = { role?: GuestProjectRole; description?: string | null };

export type ScheduleColor = "NONE" | "RED" | "ORANGE" | "YELLOW" | "GREEN" | "BLUE" | "PURPLE" | "PINK" | "GRAY";

export type ScheduleSummary = {
    id: string;
    name: string;
    description: string | null;

    /** `YYYY-MM-DD`. */
    startDate: string;

    /** `HH:mm`. */
    startTime: string | null;

    /** `YYYY-MM-DD`. */
    endDate: string | null;

    /** `HH:mm`. */
    endTime: string | null;
    color: ScheduleColor;
};

export type Schedule = ScheduleSummary & { project: Reference };

export type CreateScheduleParams = {
    name: string;
    description?: string;

    /** `YYYY-MM-DD`. */
    startDate: string;

    /** `HH:mm`. */
    startTime: string | null;

    /** `YYYY-MM-DD`. */
    endDate: string | null;

    /** `HH:mm`. */
    endTime: string | null;
    color: ScheduleColor;
};

/** Only the fields you send change. */
export type UpdateScheduleParams = Partial<Omit<CreateScheduleParams, "description">> & { description?: string | null };

// Folders and files

export type Folder = {
    id: string;
    name: string;
    allowRestricted: boolean;
    parent: Reference | null;
};

export type CreateFolderParams = {
    name: string;

    /** Parent folder. The project root when `null` or left out. */
    parent?: Reference | null;

    /** Whether it is shared with restricted reviewers. */
    allowRestricted: boolean;
};

/** Only the fields you send change. */
export type UpdateFolderParams = { name?: string; allowRestricted?: boolean };

export type FileMode = "LOCAL" | "YOUTUBE";
export type FileStatus = "UPLOADING" | "COPYING" | "UPLOADED" | "FAILED";
export type FileTag = "NEED_REVIEW" | "NEED_EDIT" | "ON_HOLD" | "APPROVED" | "REJECTED" | "CLOSED";

export type ProjectFileSummary = {
    id: string;
    createdAt: string;
    updatedAt: string;
    name: string;
    description: string | null;
    mode: FileMode;
    mimeType: string | null;
    status: FileStatus;
    tag: FileTag;

    /** Size in bytes. */
    size: number;

    /** Whether it is shared with restricted reviewers. */
    allowRestricted: boolean;
    folder: Reference | null;
    uploader: PersonReference;
};

export type ProjectFile = ProjectFileSummary & { project: Reference };

/** Only the fields you send change. */
export type UpdateFileParams = { name?: string; description?: string | null; allowRestricted?: boolean };

/** What to upload: a file path in Node.js, or the data itself. */
export type UploadSource =
    | { path: string; data?: undefined } |
    { path?: undefined; data: Blob | Uint8Array | ArrayBuffer | string };

export type UploadFileParams = UploadSource & {
    name: string;

    /** Target folder. The project root when `null` or left out. */
    folder?: Reference | null;

    /** Whether it is shared with restricted reviewers. */
    allowRestricted: boolean;
};

export type UploadAttachmentParams = UploadSource & { name: string };

export type StartFileUploadParams = {
    name: string;

    /** Size in bytes. */
    size: number;
    folder?: Reference | null;
    allowRestricted: boolean;
};

export type StartAttachmentUploadParams = {
    name: string;

    /** Size in bytes. */
    size: number;
};

export type MultipartUpload = {
    id: string;
    parts: { partNumber: number; url: string }[];
};

export type CompleteUploadParams = { parts: { partNumber: number; eTag: string }[] };

export type UploadYoutubeParams = {
    url: string;

    /** Whether it is shared with restricted reviewers. */
    allowRestricted: boolean;
};

export type DownloadUrl = { url: string; expiredAt: string };

/** `url` is the YouTube video URL and `expiredAt` is `null` for a YouTube file. */
export type FileDownloadUrl = { url: string; expiredAt: string | null };

// AI generation

export type GenerationOutputType = "PDF" | "MARKDOWN" | "IMAGE" | "VIDEO" | "3D" | "MUSIC" | "SOUND_EFFECT" | "TTS" | "STT";

export type GenerationModelGroup = {
    outputType: GenerationOutputType;
    models: {
        id: string;
        name: string;
        provider: string;

        /** JSON Schema of the model's `configs`. */
        configs: Record<string, unknown>;
    }[];
};

export type EstimateGenerationParams = {
    output: { type: GenerationOutputType; model: string };

    /** `null` for a model or settings that take no prompt. */
    prompt: string | null;

    /** Project files or generation attachments the settings or the prompt refer to. Send `[]` for none. */
    attachments: Reference[];

    /** Model settings. They must match the model's `configs` schema. */
    configs?: Record<string, unknown>;

    /** Whether to improve the prompt before generating. */
    enhanced?: boolean;
};

export type GenerateFileParams = EstimateGenerationParams & {
    /** Target folder. `null` for the project root. */
    folder: Reference | null;

    /** Whether it is shared with restricted reviewers. */
    allowRestricted: boolean;
};

export type AiJob = {
    id: string;
    status: "PROCESSING" | "COMPLETED" | "FAILED" | "CANCELED";
    output: { type: GenerationOutputType; model: string };
    error: { code: string; message: string } | null;
    configs: Record<string, unknown> | null;
    enhanced: boolean;
    unusedAttachments: { id: string; reason: string }[];
    createdAt: string;
    updatedAt: string;
    endedAt: string | null;
    canceledAt: string | null;
};

// Comments

export type CommentAttachment = { id: string; name: string; mimeType: string | null; size: number };

export type Reaction = {
    emoji: { slug: string };
    count: number;

    /** Whether you reacted with it. */
    me: boolean;
};

type CommentBase = {
    id: string;

    /** Video timestamp in milliseconds, or 1-based document page number. */
    anchor: number | null;

    /** Duration in the same unit as `anchor`. */
    duration: number | null;
    createdAt: string;
    updatedAt: string;
    attachments: CommentAttachment[];
    author: PersonReference | null;
};

export type Comment = CommentBase & {
    content: string;
    deletedAt: string | null;
    parent: Reference | null;
    project: Reference;
    file: Reference | null;
};

export type CommentSummary = CommentBase & {
    content: string | null;
    deletedAt: string | null;
    reply: { count: number; lastCreatedAt: string | null };
    reactions: Reaction[];
    parent: Reference | null;
};

export type CommentReply = CommentBase & { content: string; reactions: Reaction[] };

export type ListCommentsParams = PageParams & {
    sort: { type: "createdAt" | "anchor"; direction: "asc" | "desc" };

    /** Search keyword, 2-255 characters. */
    keyword?: string;

    /** Only comments by these users. */
    users?: Reference[];

    /** Only comments with or without a position in the file. */
    hasAnchor?: boolean;
};

export type CreateProjectCommentParams = {
    content?: string;

    /** Comment to reply to. */
    parent?: Reference;
    attachments?: Reference[];
};

export type CreateFileCommentParams = CreateProjectCommentParams & {
    /** Video timestamp in milliseconds, or 1-based document page number. */
    anchor?: number;

    /** Duration in the same unit as `anchor`. */
    duration?: number;
};

export type UpdateCommentParams = { content?: string };

// Skills

export type SkillSource = "WORKSPACE" | "YOUVICO_MANAGED";
export type SkillSummary = { id: string; source: SkillSource; name: string; description: string };
export type Skill = SkillSummary & {
    default: Reference;
    versions: { id: string; version: number; size: number; createdAt: string }[];
};

/** A zip package of an Agent Skills folder. */
export type UploadSkillParams = UploadSource;

// Workspace

export type WorkspaceMember = {
    id: string;
    role: "WORKSPACE_OWNER" | "WORKSPACE_MANAGER" | "WORKSPACE_MEMBER" | "WORKSPACE_RESTRICTED_MEMBER";
    permissions: string[];
    status: "ACTIVE" | "SUSPENDED";
    avatarUrl: string | null;
    displayName: string | null;
    position: string | null;
    user: { id: string; name: string; email: string; avatarUrl: string | null };
    createdAt: string;
};

export type MemberCredits = {
    /** Workspace member ID. */
    id: string;
    creditLimitMode: "INHERIT" | "FIXED" | "UNLIMITED";

    /** Applies only with `FIXED`. */
    fixedCreditLimit: number;

    /** Limit applied now, or `null` when unlimited. */
    currentCreditLimit: number | null;
    usedCredits: number;
    reservedCredits: number;
};

export type PlanCredit = {
    id: string;
    reason: "MONTHLY_GRANT" | "BILLING_CYCLE" | "SEAT_INCREASE" | "PLAN_CHANGE" | "MIGRATION" | "OFFER" | "ADMIN_GRANT";
    remainCredits: number;
    reservedCredits: number;
    usedCredits: number;
    expiredAt: string | null;
    createdAt: string;
};

export type PurchasedCredit = {
    id: string;
    credit: { id: string; name: string | null };
    quantity: number;
    remainCredits: number;
    reservedCredits: number;
    usedCredits: number;
    expiredAt: string;
    createdAt: string;
};

export type WorkspaceUsage = {
    /** A `max` of 0 means no limit. */
    member: { current: number; max: number };
    project: { current: number; max: number };

    /** In bytes. */
    storage: { current: number; max: number };
    credits: { plan: number; reservedPlan: number; max: number; purchased: number; reservedPurchased: number } | null;
};
