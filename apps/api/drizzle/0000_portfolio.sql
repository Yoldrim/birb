CREATE TYPE "public"."asset_class" AS ENUM('cash', 'loan', 'insurance', 'pension', 'bond', 'equity', 'fund', 'private_equity', 'pe_fund', 'private_asset');--> statement-breakpoint
CREATE TABLE "holdings" (
	"tenant_id" text NOT NULL,
	"id" text NOT NULL,
	"name" text NOT NULL,
	"institution" text,
	"asset_class" "asset_class" NOT NULL,
	"direction" text NOT NULL,
	"currency" text NOT NULL,
	"liquidity" text NOT NULL,
	"market_value" bigint NOT NULL,
	"market_value_sek" bigint NOT NULL,
	"previous_value_sek" bigint NOT NULL,
	"valuation_date" date NOT NULL,
	"valuation_source" text NOT NULL,
	"details" jsonb NOT NULL,
	CONSTRAINT "holdings_tenant_id_id_pk" PRIMARY KEY("tenant_id","id"),
	CONSTRAINT "unsigned_amounts" CHECK (least("holdings"."market_value", "holdings"."market_value_sek", "holdings"."previous_value_sek") >= 0),
	CONSTRAINT "loan_direction" CHECK ("holdings"."direction" = case when "holdings"."asset_class" = 'loan' then 'liability' else 'asset' end)
);
--> statement-breakpoint
ALTER TABLE "holdings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "tenants" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"goal_sek" bigint NOT NULL,
	"as_of_date" date NOT NULL,
	"previous_date" date NOT NULL,
	CONSTRAINT "valid_report" CHECK ("tenants"."goal_sek" > 0 and "tenants"."previous_date" < "tenants"."as_of_date")
);
--> statement-breakpoint
ALTER TABLE "tenants" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "holdings" ADD CONSTRAINT "holdings_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "own_holdings" ON "holdings" AS PERMISSIVE FOR SELECT TO public USING ("holdings"."tenant_id" = current_setting('app.tenant_id', true));--> statement-breakpoint
CREATE POLICY "own_tenant" ON "tenants" AS PERMISSIVE FOR SELECT TO public USING ("tenants"."id" = current_setting('app.tenant_id', true));