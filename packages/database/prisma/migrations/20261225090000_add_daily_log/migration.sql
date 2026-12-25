-- AlterTable
ALTER TABLE "medicine_reminders" ADD COLUMN     "expires_on" DATE,
ADD COLUMN     "stock_counted_on" DATE,
ADD COLUMN     "stock_units" DOUBLE PRECISION,
ADD COLUMN     "units_per_dose" DOUBLE PRECISION NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "food_logs" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "unit" VARCHAR(30) NOT NULL DEFAULT 'serving',
    "kcal" INTEGER NOT NULL,
    "estimated" BOOLEAN NOT NULL DEFAULT true,
    "logged_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "food_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "water_logs" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "ml" INTEGER NOT NULL,
    "logged_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "water_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "care_plans" (
    "user_id" UUID NOT NULL,
    "tracks" TEXT[] DEFAULT ARRAY['food', 'water', 'sugar']::TEXT[],
    "activity" VARCHAR(20) NOT NULL DEFAULT 'SEDENTARY',
    "daily_kcal" INTEGER,
    "sugar_before_max" INTEGER,
    "sugar_after_max" INTEGER,
    "diet_notes" TEXT,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "care_plans_pkey" PRIMARY KEY ("user_id")
);

-- CreateIndex
CREATE INDEX "food_logs_user_id_logged_at_idx" ON "food_logs"("user_id", "logged_at" DESC);

-- CreateIndex
CREATE INDEX "water_logs_user_id_logged_at_idx" ON "water_logs"("user_id", "logged_at" DESC);

-- AddForeignKey
ALTER TABLE "food_logs" ADD CONSTRAINT "food_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "water_logs" ADD CONSTRAINT "water_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "care_plans" ADD CONSTRAINT "care_plans_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

