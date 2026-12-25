-- CreateTable
CREATE TABLE "voice_prints" (
    "user_id" UUID NOT NULL,
    "engine" VARCHAR(20) NOT NULL,
    "sealed" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "voice_prints_pkey" PRIMARY KEY ("user_id")
);

-- AddForeignKey
ALTER TABLE "voice_prints" ADD CONSTRAINT "voice_prints_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
