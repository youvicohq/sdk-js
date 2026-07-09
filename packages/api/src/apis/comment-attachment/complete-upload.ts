import type { CompleteUploadPart, EmptyResponse, EndpointDefinition } from "../common";

export type Request = {
    id: string;
    parts: CompleteUploadPart[];
};

export type Response = EmptyResponse;

export const completeCommentAttachmentUpload: EndpointDefinition<Request, Response> = {
    method: "post",
    path: request => `/comment-attachments/${request.id}/upload.complete`,
    bodyParams: ["parts"]
};
