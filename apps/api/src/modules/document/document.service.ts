// ============================================
// Document Service — Medical Document Management
// Secure Uploads, OCR, AI Processing, Retrieval
// ============================================

import { Injectable, NotFoundException, Logger, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../common/database/database.module';
import { StorageService } from '../../common/storage/storage.service';
import { FileProcessingService } from '../../common/storage/file-processing.service';
import { DocumentType } from '@maate/database';
import { GetUploadUrlDto, ConfirmUploadDto } from './dto/document.dto';

@Injectable()
export class DocumentService {
  private readonly logger = new Logger(DocumentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly processing: FileProcessingService,
  ) {}

  // ─── Generate Signed Upload URL ────────────
  async getUploadUrl(userId: string, dto: GetUploadUrlDto) {
    return this.storage.createUploadUrl(
      userId,
      dto.fileName,
      dto.contentType,
      dto.fileSizeBytes,
    );
  }

  // ─── Confirm Upload & Trigger Pipeline ─────
  async confirmUpload(userId: string, dto: ConfirmUploadDto) {
    // 1. Only files this user uploaded, and only when they exist in storage
    if (!dto.fileKey.startsWith(`users/${userId}/`)) {
      throw new BadRequestException('File not found in storage. Please upload first.');
    }
    const metadata = await this.storage.getFileMetadata(dto.fileKey);
    if (!metadata) {
      throw new BadRequestException('File not found in storage. Please upload first.');
    }

    // 2. Create database records in a transaction
    const result = await this.prisma.$transaction(async (tx) => {
      // Create Document entry
      const doc = await tx.document.create({
        data: {
          userId,
          title: dto.title || metadata.key.split('/').pop()?.split('_').pop(),
          documentType: dto.documentType as DocumentType,
          fileUrl: metadata.key,
          fileType: metadata.contentType.split('/').pop(),
          fileSizeBytes: BigInt(metadata.size),
          checksum: metadata.checksum,
          encryptionKeyId: metadata.encryptionKeyId,
          providerName: dto.providerName,
          doctorName: dto.doctorName,
          ocrStatus: 'PENDING',
          aiSummaryStatus: 'PENDING',
        },
      });

      // Create FileUpload entry for audit/tracking
      await tx.fileUpload.create({
        data: {
          userId,
          originalName: metadata.key.split('/').pop()?.split('_').pop() || 'unknown',
          storedPath: metadata.key,
          mimeType: metadata.contentType,
          sizeBytes: BigInt(metadata.size),
          checksum: metadata.checksum,
          encryptionKeyId: metadata.encryptionKeyId,
          scanStatus: 'PENDING',
        },
      });

      // Create Timeline event
      await tx.timelineEvent.create({
        data: {
          userId,
          eventType: 'DOCUMENT_UPLOADED',
          title: `Uploaded ${dto.documentType.replace('_', ' ')}`,
          description: `New ${dto.documentType.toLowerCase().replace('_', ' ')} added to records.`,
          refResourceType: 'Document',
          refResourceId: doc.id,
          occurredAt: new Date(),
        },
      });

      return doc;
    });

    // 3. Enqueue for BullMQ async processing (Virus Scan -> OCR -> AI Summary)
    await this.processing.enqueue({
      documentId: result.id,
      userId,
      fileKey: metadata.key,
      contentType: metadata.contentType,
      fileName: result.title || 'unknown',
      documentType: dto.documentType,
      pipeline: ['virus_scan', 'ocr', 'ai_summary'],
    });

    this.logger.log(`Document upload confirmed: ${result.id} for user ${userId}`);

    return {
      message: 'Upload confirmed. Processing started.',
      documentId: result.id,
    };
  }

  // ─── Querying ──────────────────────────────
  async findByUser(userId: string, query: Record<string, any>) {
    const page = Number(query['page']) || 1;
    const limit = Math.min(Number(query['limit']) || 20, 50);
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.prisma.document.findMany({
        where: { userId, isArchived: false, deletedAt: null },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { ocrResult: true, aiSummary: true },
      }),
      this.prisma.document.count({
        where: { userId, isArchived: false, deletedAt: null },
      }),
    ]);

    return {
      data: items,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(userId: string, id: string) {
    const doc = await this.prisma.document.findFirst({
      where: { id, userId, deletedAt: null },
      include: { ocrResult: true, aiSummary: true },
    });
    if (!doc) throw new NotFoundException('Document not found');
    // fileUrl is a private storage key: hand out a short-lived link the browser can open
    const { downloadUrl } = await this.storage.createDownloadUrl(doc.fileUrl);
    return { data: { ...doc, fileUrl: downloadUrl } };
  }

  async getOcrResult(userId: string, documentId: string) {
    const doc = await this.prisma.document.findFirst({
      where: { id: documentId, userId, deletedAt: null },
      include: { ocrResult: true },
    });
    if (!doc) throw new NotFoundException('Document not found');
    if (!doc.ocrResult) {
      return {
        data: null,
        status: doc.ocrStatus,
        message: `OCR status is ${doc.ocrStatus}`,
      };
    }
    return { data: doc.ocrResult, status: doc.ocrStatus };
  }

  async getAiSummary(userId: string, documentId: string) {
    const doc = await this.prisma.document.findFirst({
      where: { id: documentId, userId, deletedAt: null },
      include: { aiSummary: true },
    });
    if (!doc) throw new NotFoundException('Document not found');
    if (!doc.aiSummary) {
      return {
        data: null,
        status: doc.aiSummaryStatus,
        message: `AI summary status is ${doc.aiSummaryStatus}`,
      };
    }
    return { data: doc.aiSummary, status: doc.aiSummaryStatus };
  }

  async reprocessWithheldDocuments(userId: string) {
    const withheldDocs = await this.prisma.document.findMany({
      where: {
        userId,
        aiSummaryStatus: 'WITHHELD',
        isArchived: false,
        deletedAt: null,
      },
    });

    for (const doc of withheldDocs) {
      await this.prisma.document.update({
        where: { id: doc.id },
        data: { aiSummaryStatus: 'PENDING' },
      });

      await this.processing.enqueue({
        documentId: doc.id,
        userId: doc.userId,
        fileKey: doc.fileUrl,
        contentType: doc.fileType === 'pdf' ? 'application/pdf' : 'image/png',
        fileName: doc.title || 'document',
        documentType: doc.documentType,
        pipeline: ['ai_summary'],
      });
    }

    return {
      message: `Enqueued ${withheldDocs.length} withheld document(s) for AI processing.`,
      count: withheldDocs.length,
      documentIds: withheldDocs.map((d) => d.id),
    };
  }

  /** Takes the paper away for good: the scan, the text, the summary and its line in the story. */
  async remove(userId: string, id: string) {
    const doc = await this.prisma.document.findFirst({ where: { id, userId, deletedAt: null } });
    if (!doc) throw new NotFoundException('Document not found');
    // The scan goes first. If storage is down, nothing is half gone and the person can try again.
    await this.storage.deleteFile(doc.fileUrl);
    await this.prisma.$transaction([
      this.prisma.timelineEvent.deleteMany({
        where: { userId, refResourceType: 'Document', refResourceId: id },
      }),
      this.prisma.fileUpload.deleteMany({ where: { userId, storedPath: doc.fileUrl } }),
      this.prisma.document.delete({ where: { id } }),
    ]);
    return { message: 'Paper removed' };
  }
}
