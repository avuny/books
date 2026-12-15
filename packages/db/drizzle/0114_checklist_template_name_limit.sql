ALTER TABLE "hr_checklist_templates" DROP CONSTRAINT "ck_hr_checklist_template_name_en_len";--> statement-breakpoint
ALTER TABLE "hr_checklist_templates" DROP CONSTRAINT "ck_hr_checklist_template_name_ar_len";--> statement-breakpoint
ALTER TABLE "hr_checklist_templates" ADD CONSTRAINT "ck_hr_checklist_template_name_en_len" CHECK (char_length("hr_checklist_templates"."name_en") BETWEEN 1 AND 150);--> statement-breakpoint
ALTER TABLE "hr_checklist_templates" ADD CONSTRAINT "ck_hr_checklist_template_name_ar_len" CHECK (char_length("hr_checklist_templates"."name_ar") BETWEEN 1 AND 150);
