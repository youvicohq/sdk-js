import type { DataResponse, EndpointDefinition, MultipartUpload } from "../common";

export type Request = {
    fileId: string;
    name: string;
    size: number;
};

export type Response = DataResponse<MultipartUpload>;

export const startFileCommentAttachmentUpload: EndpointDefinition<Request, Response> = {
    method: "post",
    path: request => `/files/${request.fileId}/comment-attachments/upload.multipart`,
    bodyParams: ["name", "size"]
};
