import type { CreateFileCommentParams, DataResponse, EndpointDefinition } from "../common";

export type Request = { fileId: string } & CreateFileCommentParams;

export type Response = DataResponse<{ id: string }>;

export const createComment: EndpointDefinition<Request, Response> = {
    method: "post",
    path: request => `/files/${request.fileId}/comments`,
    bodyParams: ["content", "anchor", "duration", "parent", "attachments"]
};
