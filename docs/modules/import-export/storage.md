# Where export files are stored, and how to switch to S3

Status: built and unit-tested with a fake S3 (Bot-004, 2026-12-01). Not run against a real provider yet. The default is the database.

## 1. The two stores

| | Database (default) | S3-compatible |
| --- | --- | --- |
| Turned on by | nothing (no S3 settings) | all four settings in section 2 |
| Where chunks live | table `export_files` | objects `exports/<org id>/<job id>/<chunk no>` in your bucket |
| Chunk size | 250 KB | 250 KB (one object per chunk) |
| Largest export | 100,000 rows or 50 MB | the same two limits, and at most 40 chunks per file |
| SHA-256 of the file | stored | not stored (empty) |
| Kept for | 24 hours after the export is ready | the same, then the cleanup deletes the objects |

Only exports use the file store. Import files are parsed and staged as rows in the database in both modes.

## 2. Switching: settings only, no code change

Set these on the server (Workers: `wrangler secret put` for the two secrets, plain `vars` in `wrangler.jsonc` for the rest, or the dashboard):

| Setting | Required | Example | Notes |
| --- | --- | --- | --- |
| `S3_ENDPOINT` | yes | `https://s3.eu-west-1.amazonaws.com` | provider endpoint, https |
| `S3_BUCKET` | yes | `avuny-books-exports` | must exist, keep it private |
| `S3_ACCESS_KEY_ID` | yes | | secret |
| `S3_SECRET_ACCESS_KEY` | yes | | secret, never put it in git |
| `S3_REGION` | no | `eu-west-1` | default `auto` (right for R2, many others) |
| `S3_PATH_STYLE` | no | `true` | default true (`https://endpoint/bucket/key`). `false` gives `https://bucket.endpoint/key`, which AWS S3 needs on some regions |
| `S3_SIGN_PAYLOAD` | no | `true` | default false: chunks are sent as unsigned payload over https to save CPU. Turn on only if the provider refuses unsigned payloads |
| `S3_MAX_CHUNKS_PER_FILE` | no | `40` | see section 4 |

Rules:

- None of the four required settings set: files stay in the database.
- Some but not all set: the server logs `data-exchange.storage.s3-misconfigured` with what is missing and keeps using the database. Exports keep working, so check the log if you expected S3.
- The bucket needs permission for GET, PUT, DELETE and list on the `exports/` prefix. Nothing else is touched.
- Switch while no export is running. Exports made before the switch stay in the database until their 24 hours pass; the daily cleanup removes them from there. Downloads of an export read the store that is configured at that moment, so a download of an old export right after the switch finds no file. Create it again.

Providers that speak the S3 API should work (AWS S3, MinIO, Backblaze B2, Wasabi, DigitalOcean Spaces, Cloudflare R2's S3 endpoint). Only the signature and the four calls (put, get, delete, list) are used. None has been tried against a real provider yet, so run one export and one download on your provider first. Many providers ask for a card at signup. That is a provider rule, not something this code can change.

## 3. How it behaves on the Workers Free plan

- The client is about 150 lines on `fetch` and Web Crypto, no AWS SDK. One operation is one subrequest. The free plan allows 50 subrequests per invocation.
- One export step writes one to a few chunks (a few subrequests). Finishing does not read the chunks back: the size is summed while writing, which is why the file hash is empty in S3 mode.
- A download reads each chunk once, so it needs one subrequest per chunk.
- The daily cleanup deletes at most 35 chunks per run, from the last chunk down, and records what is left, so a long backlog is cleared over several days.

## 4. The 40 chunk limit

A download streams every chunk in one request, so a file may have at most 40 chunks (50 subrequests minus a margin for the database and auth). The export fails with "too large" above that, the same message as the row and size limits. A typical step makes one chunk of up to 250 KB, so 40 chunks is on the order of 10 MB or 80,000 rows. On a paid plan (1,000 subrequests) raise `S3_MAX_CHUNKS_PER_FILE`. The 100,000 row and 50 MB limits still apply.

## 5. What is not covered

- Not tested against a real S3 provider, only a fake. Retries on a network error are left to the queue and the page loop (one step is safe to repeat: it writes the same bytes to the same key).
- Import files in the object store, bigger chunks and multipart upload: not built.
- Cloudflare R2 through its own binding (not the S3 API) is not used. It needs a card, and the owner chose not to add one for now. `createR2FileStore` exists if that changes.
