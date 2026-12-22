import type { UploadSource } from "../types";

export type NormalizedUploadSource = {
    size: number;
    readPart(start: number, end: number): Promise<BodyInit>;
};

export async function normalizeUploadSource({ path, data }: UploadSource): Promise<NormalizedUploadSource> {
    if (path !== undefined && data !== undefined) {
        throw new TypeError("Provide either path or data, not both.");
    }

    if (path !== undefined) {
        // Imported lazily so browser bundles do not pull in node:fs.
        const { open, stat } = await import("node:fs/promises");

        return {
            size: (await stat(path)).size,
            async readPart(start, end) {
                const handle = await open(path, "r");

                try {
                    const buffer = Buffer.alloc(end - start);
                    let length = 0;

                    // One read can return fewer bytes than asked for.
                    while (length < buffer.length) {
                        const { bytesRead } = await handle.read(buffer, length, buffer.length - length, start + length);

                        if (!bytesRead) {
                            throw new Error(`${path} changed while it was being uploaded.`);
                        }

                        length += bytesRead;
                    }

                    return buffer as unknown as BodyInit;
                }
                finally {
                    await handle.close();
                }
            }
        };
    }

    if (data === undefined) {
        throw new TypeError("Upload requires path or data.");
    }

    if (data instanceof Blob) {
        return { size: data.size, readPart: async (start, end) => data.slice(start, end) };
    }

    const bytes = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data as ArrayBuffer);

    return { size: bytes.byteLength, readPart: async (start, end) => bytes.subarray(start, end) as unknown as BodyInit };
}
