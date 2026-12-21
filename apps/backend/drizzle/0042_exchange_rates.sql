CREATE TABLE "exchange_rates" (
	"source" text NOT NULL,
	"rate_date" date NOT NULL,
	"currency" text NOT NULL,
	"units_per_eur" numeric(20, 10) NOT NULL,
	CONSTRAINT "exchange_rates_source_rate_date_currency_pk" PRIMARY KEY("source","rate_date","currency"),
	CONSTRAINT "exchange_rates_positive_check" CHECK ("exchange_rates"."units_per_eur" > 0)
);
