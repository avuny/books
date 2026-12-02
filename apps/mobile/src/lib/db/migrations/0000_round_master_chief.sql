CREATE TABLE `attachment_uploads` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`local_uri` text NOT NULL,
	`file_name` text NOT NULL,
	`content_type` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`key` text DEFAULT '' NOT NULL,
	`attachment_id` text,
	`parent_entity` text,
	`parent_entity_id` text,
	`status` text DEFAULT 'queued' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`error` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `attachment_uploads_tenant_idx` ON `attachment_uploads` (`tenant_id`);--> statement-breakpoint
CREATE INDEX `attachment_uploads_status_idx` ON `attachment_uploads` (`status`);--> statement-breakpoint
CREATE TABLE `customer_payments` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`number` text,
	`party_id` text,
	`sales_invoice_id` text,
	`method` text,
	`amount_minor` text,
	`status` text DEFAULT 'PENDING' NOT NULL,
	`expires_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`sync_status` text DEFAULT 'pending' NOT NULL,
	`updated_at` text,
	`last_synced_at` text
);
--> statement-breakpoint
CREATE INDEX `customer_payments_tenant_idx` ON `customer_payments` (`tenant_id`);--> statement-breakpoint
CREATE TABLE `item_categories` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`name` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`sync_status` text DEFAULT 'pending' NOT NULL,
	`updated_at` text,
	`last_synced_at` text
);
--> statement-breakpoint
CREATE INDEX `item_categories_tenant_idx` ON `item_categories` (`tenant_id`);--> statement-breakpoint
CREATE TABLE `items` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`name` text NOT NULL,
	`sku` text,
	`is_active` integer DEFAULT 1 NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`sync_status` text DEFAULT 'pending' NOT NULL,
	`updated_at` text,
	`last_synced_at` text
);
--> statement-breakpoint
CREATE INDEX `items_tenant_idx` ON `items` (`tenant_id`);--> statement-breakpoint
CREATE TABLE `outbox` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`id` text NOT NULL,
	`entity` text NOT NULL,
	`entity_id` text NOT NULL,
	`op` text NOT NULL,
	`patch` text NOT NULL,
	`base_version` integer,
	`schema_version` integer NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`error` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `outbox_id_unique` ON `outbox` (`id`);--> statement-breakpoint
CREATE INDEX `outbox_status_idx` ON `outbox` (`status`);--> statement-breakpoint
CREATE INDEX `outbox_entity_idx` ON `outbox` (`entity`,`entity_id`);--> statement-breakpoint
CREATE TABLE `parties` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`name` text NOT NULL,
	`party_type` text,
	`version` integer DEFAULT 1 NOT NULL,
	`sync_status` text DEFAULT 'pending' NOT NULL,
	`updated_at` text,
	`last_synced_at` text
);
--> statement-breakpoint
CREATE INDEX `parties_tenant_idx` ON `parties` (`tenant_id`);--> statement-breakpoint
CREATE TABLE `sales_invoices` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`number` text,
	`party_id` text,
	`sales_order_id` text,
	`status` text DEFAULT 'DRAFT' NOT NULL,
	`total_amount` text,
	`version` integer DEFAULT 1 NOT NULL,
	`sync_status` text DEFAULT 'pending' NOT NULL,
	`updated_at` text,
	`last_synced_at` text
);
--> statement-breakpoint
CREATE INDEX `sales_invoices_tenant_idx` ON `sales_invoices` (`tenant_id`);--> statement-breakpoint
CREATE TABLE `sales_orders` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`number` text,
	`party_id` text,
	`status` text DEFAULT 'DRAFT' NOT NULL,
	`total_amount` text,
	`version` integer DEFAULT 1 NOT NULL,
	`sync_status` text DEFAULT 'pending' NOT NULL,
	`updated_at` text,
	`last_synced_at` text
);
--> statement-breakpoint
CREATE INDEX `sales_orders_tenant_idx` ON `sales_orders` (`tenant_id`);--> statement-breakpoint
CREATE TABLE `stock_movement_lines` (
	`id` text PRIMARY KEY NOT NULL,
	`movement_id` text NOT NULL,
	`line_no` integer NOT NULL,
	`item_id` text NOT NULL,
	`batch_id` text,
	`from_location_id` text,
	`to_location_id` text,
	`quantity` text NOT NULL,
	`tenant_id` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `stock_movement_lines_movement_idx` ON `stock_movement_lines` (`movement_id`);--> statement-breakpoint
CREATE TABLE `stock_movements` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`type` text NOT NULL,
	`source_type` text,
	`source_id` text,
	`status` text DEFAULT 'CAPTURED' NOT NULL,
	`posted_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`sync_status` text DEFAULT 'pending' NOT NULL,
	`updated_at` text,
	`last_synced_at` text
);
--> statement-breakpoint
CREATE INDEX `stock_movements_tenant_idx` ON `stock_movements` (`tenant_id`);--> statement-breakpoint
CREATE TABLE `sync_state` (
	`tenant_id` text NOT NULL,
	`user_id` text NOT NULL,
	`device_id` text NOT NULL,
	`last_checkpoint` text,
	`last_sync_at` text,
	`schema_version` integer DEFAULT 1 NOT NULL,
	`sync_engine` text,
	`sync_switching` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`tenant_id`, `user_id`, `device_id`)
);
--> statement-breakpoint
CREATE TABLE `unit_collections` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`name` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`sync_status` text DEFAULT 'pending' NOT NULL,
	`updated_at` text,
	`last_synced_at` text
);
--> statement-breakpoint
CREATE INDEX `unit_collections_tenant_idx` ON `unit_collections` (`tenant_id`);--> statement-breakpoint
CREATE TABLE `units` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`name` text NOT NULL,
	`symbol` text,
	`version` integer DEFAULT 1 NOT NULL,
	`sync_status` text DEFAULT 'pending' NOT NULL,
	`updated_at` text,
	`last_synced_at` text
);
--> statement-breakpoint
CREATE INDEX `units_tenant_idx` ON `units` (`tenant_id`);--> statement-breakpoint
CREATE TABLE `warehouse_locations` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`warehouse_id` text NOT NULL,
	`name` text NOT NULL,
	`code` text,
	`version` integer DEFAULT 1 NOT NULL,
	`sync_status` text DEFAULT 'pending' NOT NULL,
	`updated_at` text,
	`last_synced_at` text
);
--> statement-breakpoint
CREATE INDEX `warehouse_locations_tenant_idx` ON `warehouse_locations` (`tenant_id`);--> statement-breakpoint
CREATE TABLE `warehouses` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`name` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`sync_status` text DEFAULT 'pending' NOT NULL,
	`updated_at` text,
	`last_synced_at` text
);
--> statement-breakpoint
CREATE INDEX `warehouses_tenant_idx` ON `warehouses` (`tenant_id`);