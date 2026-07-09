import type { EmptyResponse, EndpointDefinition } from "../common";

export type Request = { id: string };
export type Response = EmptyResponse;

export const deleteCommentAttachment: EndpointDefinition<Request, Response> = {
    method: "delete",
    path: request => `/comment-attachments/${request.id}`
};
