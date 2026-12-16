-- Índice de las denuncias confirmadas contra una persona, para su reputación (ADR 058). Se deshace con DROP INDEX "reports_owner_actioned_idx".
CREATE INDEX "reports_owner_actioned_idx" ON "reports" USING btree ("owner_id") WHERE "reports"."status" = 'actioned';
