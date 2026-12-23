# YouViCo Web API SDK

JavaScript SDK for the public YouViCo Web API.

## Getting Started

### Install

```sh
pnpm add @youvico/api
```

```sh
npm install @youvico/api
```

### Configure

Set your API key in your server environment.

```sh
YOUVICO_API_KEY="your-api-key"
```

API keys are secret. Do not expose them in public client-side applications.

### Initialize

```ts
import { Client, credentials } from "@youvico/api";

const youvico = new Client({
    credentials: credentials.apiKey()
});
```

`credentials.apiKey()` reads `YOUVICO_API_KEY`. To pass the key explicitly, use `credentials.apiKey({ key: "..." })`.

### Basic Usage

```ts
const { data: projects } = await youvico.projects.list();

if (projects[0]) {
    const { data: files } = await youvico.files.list(projects[0].id);
}
```

### Search

`workspace.search` finds projects, files, comments or comment attachments, one `type` at a time.

```ts
const { data: files, page } = await youvico.workspace.search({ type: "FILE", keyword: "launch" });
```

### Upload Files

`files.upload` splits the file into parts, sends them, and completes the upload. Pass a `path` in Node.js, or the content as `data`.

```ts
const { id } = await youvico.files.upload("<project ID>", {
    name: "launch-cut.mp4",
    path: "./launch-cut.mp4",
    allowRestricted: false
});
```

### Edit Drafts

A draft is a video or image being edited, made of nodes. Reading drafts needs the `drafts:read` scope and changing them needs `drafts:write`.

```ts
const { data: draft } = await youvico.drafts.create("<project ID>", { name: "Teaser", type: "VIDEO" });

// The allowed parents and the JSON Schema of `data` for each type.
const { data: rules } = await youvico.drafts.listNodeRules(draft.id, { types: ["SEQUENCE", "TRACK"] });

const { data: nodes } = await youvico.drafts.listNodes(draft.id);
const { data: result } = await youvico.drafts.updateNodes(draft.id, {
    deleted: nodes.map(node => ({ id: node.id }))
});
```

`listNodes` returns 50 nodes per page, or up to 1,000 with `limit`. A page can hold fewer than `limit` when its nodes are large, so read on until `page.next` is `null`.

`updateNodes` skips a node it cannot place and returns it with `isApplied: false`; the other nodes are still applied. An edit cannot be undone, so call `drafts.duplicate` before a large one.

## Workload Identity Federation

Workloads running on GitHub Actions, GCP, Kubernetes, AWS and other platforms can authenticate without a stored API key. The SDK exchanges the OIDC JWT the platform issues for a short-lived YouViCo access token.

A workspace admin first registers the platform's issuer and a trust rule that maps matching JWTs to a service account. The SDK needs the trust rule ID and a way to get the platform's JWT.

```ts
import { Client, credentials } from "@youvico/api";

const youvico = new Client({
    credentials: credentials.workloadIdentity({ ruleId: "<rule UUID>" })
});
```

`credentials.workloadIdentity()` reads its defaults from environment variables:

| Variable | Used for |
| --- | --- |
| `YOUVICO_WIF_RULE_ID` | `ruleId` when not passed |
| `YOUVICO_IDENTITY_TOKEN_FILE` | Path to the platform JWT. The file is read on every exchange. |
| `YOUVICO_IDENTITY_TOKEN` | The platform JWT itself, used when no token file is set |

An `identityTokenProvider` option takes precedence over both token variables.

The JWT `aud` must match the trust rule's `audience`. A rule without one expects `https://api.youvico.com`.

The access token lasts 1 hour, but never past the JWT `exp`, so a short-lived JWT gives a short-lived token. The access token is cached. When less than 120 seconds remain, the next request starts a background refresh. When less than 30 seconds remain, the request waits for a new token. Concurrent requests share one exchange. If the API returns `401` for a cached token, the SDK drops it, exchanges once more and retries the request once.

With `jti` replay checks on (the default), each JWT can be exchanged only once, so `identityTokenProvider` must return a fresh JWT on every call. A static `YOUVICO_IDENTITY_TOKEN` therefore works for a single exchange only.

A failed exchange throws `YouvicoError` with the OAuth error in `code`:

- `invalid_grant` (`400`): the JWT was rejected. The reason is visible only to workspace admins. Do not retry with the same JWT.
- `invalid_request` (`400`): a parameter is invalid.
- `invalid_request` (`429`): an exchange quota was hit. The response has no `Retry-After`; back off before retrying.

### GitHub Actions

The job needs `permissions: id-token: write`.

```ts
const youvico = new Client({
    credentials: credentials.workloadIdentity({
        identityTokenProvider: async () => {
            const url = new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL!);
            url.searchParams.set("audience", "<audience in your trust rule>");

            const response = await fetch(url, {
                headers: { authorization: `Bearer ${process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}` }
            });

            if (!response.ok) {
                throw new Error(`GitHub OIDC token request failed: ${response.status}`);
            }

            return ((await response.json()) as { value: string }).value;
        }
    })
});
```

### GCP metadata server

```ts
const youvico = new Client({
    credentials: credentials.workloadIdentity({
        identityTokenProvider: async () => {
            const url = new URL("http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity");
            url.searchParams.set("audience", "<audience in your trust rule>");
            url.searchParams.set("format", "full");

            const response = await fetch(url, { headers: { "Metadata-Flavor": "Google" } });

            if (!response.ok) {
                throw new Error(`GCP identity token request failed: ${response.status}`);
            }

            return await response.text();
        }
    })
});
```

### Kubernetes projected token

Mount a projected service account token with the audience from your trust rule:

```yaml
spec:
  containers:
    - name: app
      env:
        - name: YOUVICO_WIF_RULE_ID
          value: "<rule UUID>"
        - name: YOUVICO_IDENTITY_TOKEN_FILE
          value: /var/run/secrets/youvico/token
      volumeMounts:
        - name: youvico-token
          mountPath: /var/run/secrets/youvico
          readOnly: true
  volumes:
    - name: youvico-token
      projected:
        sources:
          - serviceAccountToken:
              path: token
              audience: "<audience in your trust rule>"
              expirationSeconds: 3600
```

```ts
const youvico = new Client({ credentials: credentials.workloadIdentity() });
```

The kubelet rotates the file, and the SDK reads it on every exchange. To pass the path explicitly, use `credentials.identityTokenFromFile`:

```ts
import { Client, credentials } from "@youvico/api";

const youvico = new Client({
    credentials: credentials.workloadIdentity({
        ruleId: "<rule UUID>",
        identityTokenProvider: credentials.identityTokenFromFile("/var/run/secrets/youvico/token")
    })
});
```

### AWS

AWS does not write a JWT to a file or an environment variable, so supply your own callback. STS `GetWebIdentityToken` returns an AWS-signed JWT for the workload's IAM role on Lambda, EC2, ECS and EKS. It needs:

- **Outbound web identity federation** enabled for the AWS account (IAM > Account settings). Register the **Get Token Issuer URL** shown there (`https://<uuid>.tokens.sts.global.api.aws`) as the issuer in YouViCo.
- The `sts:GetWebIdentityToken` permission on the workload's IAM role.
- A regional STS endpoint. The operation is not available on the global endpoint, so set `region`.

The JWT's `sub` claim is the role ARN (`arn:aws:iam::<account>:role/<role-name>`), which the trust rule can match on.

```ts
import { GetWebIdentityTokenCommand, STSClient } from "@aws-sdk/client-sts";

const sts = new STSClient({ region: "us-east-1" });

const youvico = new Client({
    credentials: credentials.workloadIdentity({
        ruleId: "<rule UUID>",
        identityTokenProvider: async () => {
            const { WebIdentityToken } = await sts.send(new GetWebIdentityTokenCommand({
                Audience: ["<audience in your trust rule>"],
                SigningAlgorithm: "RS256",
                DurationSeconds: 900
            }));

            return WebIdentityToken!;
        }
    })
});
```

On EKS you can instead mount a projected service account token and follow the Kubernetes recipe.

### Custom credentials

`credentials` also accepts any async function, or an object with `getToken()`, that returns a bearer token for each request:

```ts
const youvico = new Client({
    credentials: async () => await getTokenFromMyVault()
});
```

## Error Handling

Unsuccessful API responses throw `YouvicoError`. Branch on `code`, which is the same in every language.

```ts
import { YouvicoError } from "@youvico/api";

try {
    await youvico.projects.get("project-id");
}
catch (error) {
    if (error instanceof YouvicoError) {
        console.error(error.status, error.code, error.message, error.requestId);
    }

    throw error;
}
```

## Upgrading from 4.x

- The `apiKey` client option is removed. Use `credentials: credentials.apiKey({ key })`.
- `projects.search` and the `SearchProjectsParams` type are removed. Use `workspace.search({ type: "PROJECT", keyword })`, or `projects.list` for the projects you joined.
- `files.getAiJob` and the `AiJob` type are removed. Read `generation` on the file from `files.get` or `files.list`: it has the job's `status` and `error`.

## Upgrading from 3.x

- Lists page with `next` and `prev`.
- `comments.listForFile` and `comments.listForProject` require `sort`.
- `files.upload`, `files.startMultipartUpload`, `files.uploadYoutube`, and `folders.create` require `allowRestricted`. `projects.create` requires `members`.
- `files.update` no longer moves a file to another folder.
- Reactions use emoji slugs: `reactions.create(id, { emoji: { slug: "thumbs_up" } })` and `reactions.delete(id, "thumbs_up")`.
- `skills.create` and `skills.publishVersion` upload a zip package, and `skillVersions.getDownloadUrl` replaces `skillVersions.get`.
- `YouvicoError` has `details` and `requestId`, and no longer has `authenticated`.
- Comment attachment uploads cancel themselves when a part fails, and a part that gets `403` or `404` is not sent again.
- Renamed types:

| 3.x | 4.0 |
| --- | --- |
| `File`, `FileDetails` | `ProjectFileSummary`, `ProjectFile` |
| `SkillDetail`, `SkillVersionSummary` | `Skill`, `Skill["versions"][number]` |
| `CursorPaginatedResponse`, `OffsetPaginatedResponse`, `CursorPage`, `OffsetPage` | `PaginatedResponse`, `PaginatedResponse["page"]` |
| `UploadData` | `UploadSource` |
| `UploadCommentAttachmentParams` | `UploadAttachmentParams` |
| `CreateSkillParams`, `PublishSkillVersionParams` | `UploadSkillParams` |
| `UploadFileResult`, `UploadCommentAttachmentResult`, `CommentAttachmentReference` | `Reference` |
| `CommentAuthor` | `PersonReference` |
| `CompleteUploadPart` | `CompleteUploadParams["parts"][number]` |
| `PingWorkspace` | `PingResult["workspace"]` |
| `UpdateSkillParams` | `{ default: Reference }` |

- `SkillVersionMarkdown` is removed with `skillVersions.get`.

## Docs

See the [YouViCo SDK guide](https://platform.youvico.com/docs/guides/sdk) for full usage documentation.

## License

MIT
