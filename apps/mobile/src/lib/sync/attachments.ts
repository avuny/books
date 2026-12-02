/**
 * Attachment upload queue — re-exported from `@avuny/sync`. The
 * side-effect import wires the app into the package (see host.ts)
 * before any sync function runs.
 */
import './host';

export {
  confirmQueued,
  drainAttachmentQueue,
  listQueuedAttachments,
  retryAttachment,
  uploadAttachment,
  type AttachmentUploadStatus,
  type LoadAttachmentBytes,
  type QueuedAttachment,
  type UploadBytes,
} from '@avuny/sync';
