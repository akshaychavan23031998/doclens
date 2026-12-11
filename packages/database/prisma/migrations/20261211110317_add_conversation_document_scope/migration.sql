/*
  Warnings:

  - Added the required column `document_id` to the `conversations` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "conversations" ADD COLUMN     "document_id" UUID NOT NULL;

-- CreateIndex
CREATE INDEX "conversations_owner_id_document_id_updated_at_idx" ON "conversations"("owner_id", "document_id", "updated_at");

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;
