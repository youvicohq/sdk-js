import type { FetchLike } from "../client-options";
import type { CompleteUploadParams, MultipartUpload } from "../types";
import type { NormalizedUploadSource } from "./source";

/** Part size of project files. The API checks the exact size of each part. */
export const FILE_PART_SIZE = 10_000_000;

/** Part size of comment and generation attachments. */
export const ATTACHMENT_PART_SIZE = 100_000_000;

const PART_CONCURRENCY = 3;
const PART_ATTEMPTS = 3;

/** Uploads each part to its URL and returns the parts to complete the upload with. */
export async function uploadParts(options: {
    fetch: FetchLike;
    source: NormalizedUploadSource;
    upload: MultipartUpload;
    partSize: number;
}): Promise<CompleteUploadParams> {
    const { fetch, source, upload, partSize } = options;
    const queue = [...upload.parts];
    const parts: CompleteUploadParams["parts"] = [];

    async function putPart({ partNumber, url }: MultipartUpload["parts"][number]) {
        const start = (partNumber - 1) * partSize;
        const body = await source.readPart(start, Math.min(start + partSize, source.size));
        const response = await fetch(url, { method: "PUT", body });

        if (!response.ok) {
            throw new PartUploadError(partNumber, response.status);
        }

        const eTag = response.headers.get("etag");

        if (!eTag) {
            throw new Error(`Upload part ${partNumber} did not return an ETag header.`);
        }

        return eTag;
    }

    async function work() {
        for (let part = queue.shift(); part; part = queue.shift()) {
            for (let attempt = 1; ; attempt += 1) {
                try {
                    parts.push({ partNumber: part.partNumber, eTag: await putPart(part) });
                    break;
                }
                catch (error) {
                    // An expired or invalid part URL (403) or a gone upload (404) fails the same way on every attempt.
                    if (attempt === PART_ATTEMPTS || (error instanceof PartUploadError && [403, 404].includes(error.status))) {
                        // Nothing more to send once a part has failed for good.
                        queue.length = 0;
                        throw error;
                    }
                }
            }
        }
    }

    await Promise.all(Array.from({ length: Math.min(PART_CONCURRENCY, queue.length) }, work));

    return { parts: parts.sort((a, b) => a.partNumber - b.partNumber) };
}

class PartUploadError extends Error {
    constructor(partNumber: number, readonly status: number) {
        super(`Failed to upload part ${partNumber}: ${status}`);
    }
}
