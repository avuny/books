export {
  attachmentRoutes,
  createAttachmentRoutes,
} from "./hono-routes/index.js"
export {
  ATTACHMENT_TARGETS,
  type AttachmentTarget,
} from "./attachment.targets.js"
export {
  buildArchivePart,
  getArchiveManifest,
  type ArchiveManifest,
} from "./attachment-archive.js"
  runAttachmentRetention,
  RETENTION_MAX_FILES_PER_RUN,
  type RetentionResult,
} from "./attachment-retention.js"
