import type { CreateProjectCommentParams, DataResponse, EndpointDefinition } from "../common";

export type Request = { projectId: string } & CreateProjectCommentParams;
export type Response = DataResponse<{ id: string }>;

export const createProjectComment: EndpointDefinition<Request, Response> = {
    method: "post",
    path: request => `/projects/${request.projectId}/comments`,
    bodyParams: ["content", "parent", "attachments"]
};
