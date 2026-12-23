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

/** A project you joined. */
export type JoinedProject = ProjectBase & { createdAt: string };
export type ProjectSummary = ProjectBase & { archivedAt: string | null; updatedAt: string };
export type ArchivedProject = ProjectBase & { createdAt: string; archivedAt: string };
export type DeletedProject = ProjectBase & { createdAt: string; destroyedAt: string };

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

export type UpdateFolderOrderParams = {
    /** Folder to put the folders in. `null` for the project root. */
    parent: Reference | null;

    /** Every folder of the parent in display order, including the ones already there. */
    folders: Reference[];
};

export type FileMode = "LOCAL" | "YOUTUBE";
export type FileStatus = "UPLOADING" | "COPYING" | "UPLOADED" | "FAILED";
export type FileTag = "NEED_REVIEW" | "NEED_EDIT" | "ON_HOLD" | "APPROVED" | "REJECTED" | "CLOSED";

/** The original's media details, in the units a draft node's `file` uses. */
export type FileMedia = {
    /** In seconds. 0 for an image. */
    duration: number;

    /** In px. 0 for audio. */
    width: number;

    /** In px. 0 for audio. */
    height: number;
    frameRate: number | null;
    hasAudio: boolean;
};

/** The AI job that generates a file. */
export type FileGeneration = {
    id: string;
    status: "PROCESSING" | "COMPLETED" | "FAILED" | "CANCELED" | null;

    /** Why it failed. */
    error: { code: string; message: string } | null;
};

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

    /** `null` until the file is analyzed, and for files without a duration or dimensions. */
    media: FileMedia | null;

    /** `null` for a file that AI did not generate. */
    generation: FileGeneration | null;

    /** Whether it is shared with restricted reviewers. */
    allowRestricted: boolean;
    folder: Reference | null;
    uploader: PersonReference;
};

export type ProjectFile = ProjectFileSummary & { project: Reference };

/** Only the fields you send change. */
export type UpdateFileParams = { name?: string; description?: string | null; allowRestricted?: boolean };

export type UpdateFileOrderParams = {
    /** Folder to put the files in. `null` for the project root. */
    folder: Reference | null;

    /** Every file of the folder in display order, including the ones already there. */
    files: Reference[];
};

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

// Drafts

export type DraftType = "VIDEO" | "IMAGE";

export type DraftSummary = {
    id: string;
    name: string;
    type: DraftType;
    author: PersonReference;
    createdAt: string;
    updatedAt: string;
};

export type Draft = DraftSummary & {
    project: Reference;

    /** Opens the draft in the YouViCo editor. */
    editorUrl: string;
};

export type DraftNodeType =
    | "SEQUENCE" | "TRACK" | "VIDEO" | "IMAGE" | "AUDIO" | "TEXT" | "SUBTITLE" | "SHAPE" |
    "LINE" | "COMPOSITION" | "MASK" | "PAGE" | "GROUP" | "GUIDE" | "MARKER" | "AI_EDIT";

export type DraftNode = {
    id: string;

    /** `null` at the top level. */
    parent: Reference | null;
    type: DraftNodeType;

    /** Follows the `schema` of the type in `drafts.listNodeRules`. */
    data: Record<string, unknown>;
};

export type ListDraftNodesParams = PageParams & {
    /** Only nodes under this node, at any depth. */
    ancestor?: Reference;

    /** Only nodes of these types. */
    types?: DraftNodeType[];

    /** Maximum nodes per page, 1-1,000. 50 when left out. A page has fewer when its nodes are large. */
    limit?: number;
};

export type DraftNodeRule = {
    type: DraftNodeType;

    /** Types it can be under. `null` means the top level. */
    parentTypes: (DraftNodeType | null)[];

    /** JSON Schema of the node's `data`. */
    schema: Record<string, unknown>;
};

export type NewDraftNode = {
    /** 16 letters and digits. Send it only when another node in the request refers to this one. */
    id?: string;
    type: DraftNodeType;

    /** `null` for the top level. A parent created in the same request must come first. */
    parent: Reference | null;

    /** Sibling to put it right after. `null` for the first place, left out for the last. */
    after?: Reference | null;
    data: Record<string, unknown>;
};

export type DraftNodeUpdate = {
    id: string;

    /** Node to move it under. `null` for the top level, left out to keep the parent. */
    parent?: Reference | null;

    /** Sibling to move it right after. `null` for the first place. */
    after?: Reference | null;

    /** Only the keys to change. `null` removes a key. */
    data?: Record<string, unknown>;
};

/** Applied in the order `created`, `updated`, `deleted`. Up to 1,000 nodes in each. */
export type UpdateDraftNodesParams = {
    created?: NewDraftNode[];
    updated?: DraftNodeUpdate[];

    /** Every node under them is deleted too. */
    deleted?: Reference[];
};

/** `isApplied` is `false` for a node that was skipped, such as one whose parent does not exist. */
export type DraftNodeResult = { id: string; isApplied: boolean };

export type UpdateDraftNodesResult = {
    created: DraftNodeResult[];
    updated: DraftNodeResult[];
    deleted: DraftNodeResult[];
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
    draft: Reference | null;

    /** Draft node it is on. The node may have been deleted since. */
    node: Reference | null;
};

export type CommentSummary = CommentBase & {
    content: string | null;
    deletedAt: string | null;
    reply: { count: number; lastCreatedAt: string | null };
    reactions: Reaction[];
    parent: Reference | null;
};

/** `node` is `null` for a comment on the whole draft. The node may have been deleted since. */
export type DraftCommentSummary = CommentSummary & { node: Reference | null };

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

export type CreateDraftCommentParams = CreateProjectCommentParams & {
    /** Node to comment on. Leave it out to comment on the whole draft or to reply. */
    node?: Reference;

    /** Video drafts only. Milliseconds from the start of the node, or of the video without `node`. */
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

export type SearchType = "PROJECT" | "FILE" | "COMMENT" | "ATTACHMENT";

export type SearchParams<Type extends SearchType = SearchType> = PageParams & {
    /** What to search. `ATTACHMENT` searches comment attachments by name. */
    type: Type;

    /** Search keyword, 1-255 characters. */
    keyword: string;
} & (Type extends "PROJECT" ? { project?: undefined; users?: undefined } : {
    /** Search only this project. */
    project?: Reference;

    /** Only results these users uploaded or wrote. */
    users?: Reference[];
});

export type FileSearchResult = {
    id: string;
    name: string;
    mimeType: string | null;
    tag: FileTag;

    /** Size in bytes. */
    size: number;
    updatedAt: string;
    project: Reference;
    folder: Reference | null;
};

export type CommentSearchResult = {
    id: string;
    content: string;

    /** Video timestamp in milliseconds, or 1-based document page number. */
    anchor: number | null;
    createdAt: string;
    parent: Reference | null;
    project: Reference;
    file: Reference | null;
    draft: Reference | null;
    node: Reference | null;
    author: PersonReference | null;
};

export type AttachmentSearchResult = CommentAttachment & {
    createdAt: string;
    comment: { id: string; parent: Reference | null };
    project: Reference;
    file: Reference | null;
    draft: Reference | null;
    author: PersonReference | null;
};

/** Result of `workspace.search` for each `type`. */
export type SearchResults = {
    PROJECT: ProjectSummary;
    FILE: FileSearchResult;
    COMMENT: CommentSearchResult;
    ATTACHMENT: AttachmentSearchResult;
};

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
