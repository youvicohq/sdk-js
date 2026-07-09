import type { EmptyResponse, EndpointDefinition } from "../common";

export type Request = { id: string };
export type Response = EmptyResponse;

export const cancelCommentAttachmentUpload: EndpointDefinition<Request, Response> = {
    method: "post",
    path: request => `/comment-attachments/${request.id}/upload.cancel`
};
