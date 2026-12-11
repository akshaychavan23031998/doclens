-- EnableExtension
CREATE EXTENSION IF NOT EXISTS vector;

-- CreateEnum
CREATE TYPE "DocumentStatus" AS ENUM (
    'PENDING_UPLOAD',
    'UPLOADED',
    'PROCESSING',
    'READY',
    'FAILED',
    'DELETING',
    'DELETED'
);

-- CreateEnum
CREATE TYPE "DocumentVersionStatus" AS ENUM (
    'PENDING_UPLOAD',
    'UPLOADED',
    'PROCESSING',
    'READY',
    'FAILED',
    'SUPERSEDED',
    'DELETING',
    'DELETED'
);

-- CreateEnum
CREATE TYPE "MessageRole" AS ENUM (
    'USER',
    'ASSISTANT'
);

-- CreateTable
CREATE TABLE "user_profiles" (
    "id" UUID NOT NULL,
    "email" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "status" "DocumentStatus" NOT NULL DEFAULT 'PENDING_UPLOAD',
    "active_version_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_versions" (
    "id" UUID NOT NULL,
    "document_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL,
    "original_name" TEXT NOT NULL,
    "storage_key" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" BIGINT NOT NULL,
    "checksum_sha256" TEXT NOT NULL,
    "status" "DocumentVersionStatus" NOT NULL DEFAULT 'PENDING_UPLOAD',
    "page_count" INTEGER,
    "ingestion_cursor" INTEGER NOT NULL DEFAULT 0,
    "processing_token" TEXT,
    "processing_error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "activated_at" TIMESTAMP(3),
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "document_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_chunks" (
    "id" UUID NOT NULL,
    "version_id" UUID NOT NULL,
    "chunk_index" INTEGER NOT NULL,
    "page_number" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "token_count" INTEGER,
    "metadata" JSONB,
    "embedding" vector(768),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_chunks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversations" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "title" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "messages" (
    "id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "role" "MessageRole" NOT NULL,
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "citations" (
    "id" UUID NOT NULL,
    "message_id" UUID NOT NULL,
    "chunk_id" UUID NOT NULL,
    "quote" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "citations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "documents_active_version_id_key"
ON "documents"("active_version_id");

-- CreateIndex
CREATE INDEX "documents_owner_id_created_at_idx"
ON "documents"("owner_id", "created_at");

-- CreateIndex
CREATE INDEX "documents_owner_id_status_idx"
ON "documents"("owner_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "document_versions_storage_key_key"
ON "document_versions"("storage_key");

-- CreateIndex
CREATE INDEX "document_versions_document_id_status_idx"
ON "document_versions"("document_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "document_versions_document_id_version_number_key"
ON "document_versions"("document_id", "version_number");

-- CreateIndex
CREATE INDEX "document_chunks_version_id_page_number_idx"
ON "document_chunks"("version_id", "page_number");

-- CreateIndex
CREATE UNIQUE INDEX "document_chunks_version_id_chunk_index_key"
ON "document_chunks"("version_id", "chunk_index");

-- CreateIndex
CREATE INDEX "conversations_owner_id_updated_at_idx"
ON "conversations"("owner_id", "updated_at");

-- CreateIndex
CREATE INDEX "messages_conversation_id_created_at_idx"
ON "messages"("conversation_id", "created_at");

-- CreateIndex
CREATE INDEX "citations_chunk_id_idx"
ON "citations"("chunk_id");

-- CreateIndex
CREATE UNIQUE INDEX "citations_message_id_chunk_id_key"
ON "citations"("message_id", "chunk_id");

-- AddForeignKey
ALTER TABLE "documents"
ADD CONSTRAINT "documents_owner_id_fkey"
FOREIGN KEY ("owner_id")
REFERENCES "user_profiles"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents"
ADD CONSTRAINT "documents_active_version_id_fkey"
FOREIGN KEY ("active_version_id")
REFERENCES "document_versions"("id")
ON DELETE SET NULL
ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_versions"
ADD CONSTRAINT "document_versions_document_id_fkey"
FOREIGN KEY ("document_id")
REFERENCES "documents"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_chunks"
ADD CONSTRAINT "document_chunks_version_id_fkey"
FOREIGN KEY ("version_id")
REFERENCES "document_versions"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations"
ADD CONSTRAINT "conversations_owner_id_fkey"
FOREIGN KEY ("owner_id")
REFERENCES "user_profiles"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages"
ADD CONSTRAINT "messages_conversation_id_fkey"
FOREIGN KEY ("conversation_id")
REFERENCES "conversations"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "citations"
ADD CONSTRAINT "citations_message_id_fkey"
FOREIGN KEY ("message_id")
REFERENCES "messages"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "citations"
ADD CONSTRAINT "citations_chunk_id_fkey"
FOREIGN KEY ("chunk_id")
REFERENCES "document_chunks"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;