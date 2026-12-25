-- CreateTable
CREATE TABLE "dose_watchers" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "watcher_id" UUID NOT NULL,
    "accepted_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dose_watchers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "dose_watchers_user_id_watcher_id_key" ON "dose_watchers"("user_id", "watcher_id");

-- CreateIndex
CREATE INDEX "dose_watchers_watcher_id_idx" ON "dose_watchers"("watcher_id");

-- AddForeignKey
ALTER TABLE "dose_watchers" ADD CONSTRAINT "dose_watchers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dose_watchers" ADD CONSTRAINT "dose_watchers_watcher_id_fkey" FOREIGN KEY ("watcher_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
