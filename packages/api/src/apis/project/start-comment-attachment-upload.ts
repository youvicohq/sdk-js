import type { DataResponse, EndpointDefinition, MultipartUpload } from "../common";

export type Request = {
    projectId: string;
    name: string;
    size: number;
};

export type Response = DataResponse<MultipartUpload>;

export const startProjectCommentAttachmentUpload: EndpointDefinition<Request, Response> = {
    method: "post",
    path: request => `/projects/${request.projectId}/comment-attachments/upload.multipart`,
    bodyParams: ["name", "size"]
};
