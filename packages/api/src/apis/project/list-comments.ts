import type { Comment, CursorPaginatedResponse, EndpointDefinition } from "../common";

export type Request = {
    projectId: string;
    next?: string;
    prev?: string;
};

export type Response = CursorPaginatedResponse<Comment>;

export const listProjectComments: EndpointDefinition<Request, Response> = {
    method: "get",
    path: request => `/projects/${request.projectId}/comments`,
    queryParams: ["next", "prev"]
};
