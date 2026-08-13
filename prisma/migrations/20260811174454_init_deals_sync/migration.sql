-- CreateTable
CREATE TABLE "organizations" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "b24_source_ids" TEXT[],
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dashboard_users" (
    "id" SERIAL NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "name" VARCHAR(255),
    "role" VARCHAR(20) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dashboard_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_organizations" (
    "user_id" INTEGER NOT NULL,
    "organization_id" INTEGER NOT NULL,

    CONSTRAINT "user_organizations_pkey" PRIMARY KEY ("user_id","organization_id")
);

-- CreateTable
CREATE TABLE "deals" (
    "id" SERIAL NOT NULL,
    "b24_id" INTEGER NOT NULL,
    "organization_id" INTEGER,
    "title" VARCHAR(500),
    "stage_id" VARCHAR(50),
    "category_id" INTEGER,
    "assigned_by_id" INTEGER,
    "contact_id" INTEGER,
    "company_id" INTEGER,
    "source_id" VARCHAR(50),
    "inn" VARCHAR(100),
    "new_inn" VARCHAR(100),
    "site_url" VARCHAR(500),
    "cms" VARCHAR(100),
    "cert_date" DATE,
    "test_date" DATE,
    "launch_date" DATE,
    "need_ok" BOOLEAN,
    "cloud" BOOLEAN,
    "cloud_test_date" DATE,
    "ssl_status" VARCHAR(50),
    "ok_type" VARCHAR(50),
    "next_contact_date" DATE,
    "comments" TEXT,
    "b24_date_create" TIMESTAMPTZ(3),
    "b24_date_modify" TIMESTAMPTZ(3),
    "raw_data" JSONB,
    "last_sync_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "deals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deal_history" (
    "id" SERIAL NOT NULL,
    "deal_id" INTEGER NOT NULL,
    "changed_at" TIMESTAMPTZ(3) NOT NULL,
    "changed_by" INTEGER,
    "field_name" VARCHAR(100) NOT NULL,
    "old_value" TEXT,
    "new_value" TEXT,
    "b24_event_type" VARCHAR(50),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deal_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sync_state" (
    "id" SERIAL NOT NULL,
    "entity_type" VARCHAR(50) NOT NULL,
    "last_sync_at" TIMESTAMPTZ(3) NOT NULL,
    "last_b24_id" INTEGER,
    "total_synced" INTEGER NOT NULL DEFAULT 0,
    "status" VARCHAR(20) NOT NULL,
    "error_message" TEXT,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sync_state_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "organizations_code_key" ON "organizations"("code");

-- CreateIndex
CREATE UNIQUE INDEX "dashboard_users_email_key" ON "dashboard_users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "deals_b24_id_key" ON "deals"("b24_id");

-- CreateIndex
CREATE INDEX "deals_organization_id_idx" ON "deals"("organization_id");

-- CreateIndex
CREATE INDEX "deals_stage_id_idx" ON "deals"("stage_id");

-- CreateIndex
CREATE INDEX "deals_b24_date_create_idx" ON "deals"("b24_date_create");

-- CreateIndex
CREATE INDEX "deals_b24_date_modify_idx" ON "deals"("b24_date_modify");

-- CreateIndex
CREATE INDEX "deals_source_id_idx" ON "deals"("source_id");

-- CreateIndex
CREATE INDEX "deals_assigned_by_id_idx" ON "deals"("assigned_by_id");

-- CreateIndex
CREATE INDEX "deals_inn_idx" ON "deals"("inn");

-- CreateIndex
CREATE INDEX "deals_deleted_organization_id_b24_date_create_idx" ON "deals"("deleted", "organization_id", "b24_date_create");

-- CreateIndex
CREATE INDEX "deal_history_deal_id_changed_at_idx" ON "deal_history"("deal_id", "changed_at");

-- CreateIndex
CREATE INDEX "deal_history_field_name_changed_at_idx" ON "deal_history"("field_name", "changed_at");

-- CreateIndex
CREATE INDEX "deal_history_changed_at_idx" ON "deal_history"("changed_at");

-- CreateIndex
CREATE UNIQUE INDEX "sync_state_entity_type_key" ON "sync_state"("entity_type");

-- AddForeignKey
ALTER TABLE "user_organizations" ADD CONSTRAINT "user_organizations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "dashboard_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_organizations" ADD CONSTRAINT "user_organizations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deal_history" ADD CONSTRAINT "deal_history_deal_id_fkey" FOREIGN KEY ("deal_id") REFERENCES "deals"("id") ON DELETE CASCADE ON UPDATE CASCADE;
