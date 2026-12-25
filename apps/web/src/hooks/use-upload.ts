// ============================================
// Logic for multi-file upload & OCR polling
// ============================================

"use client";

import { useEffect, useRef, useState } from "react";
import axios from "axios";
import apiClient from "@/lib/api";
import type { DocumentTypeEnum } from "@maate/shared-types";

export interface UploadFile {
  id: string;
  file: File;
  progress: number;
  status: "idle" | "uploading" | "processing" | "completed" | "error";
  error?: string;
  reportId?: string;
  /** What was found on the paper. Nothing found is not a success, and the person must know. */
  found?: number;
}

const AT_ONCE = 3;
const POLL_MS = 3000;

function getDocumentType(file: File): DocumentTypeEnum {
  const name = file.name.toLowerCase();
  if (name.includes("prescription") || name.includes("rx") || name.includes("medication")) {
    return "PRESCRIPTION";
  }
  if (name.includes("scan") || name.includes("mri") || name.includes("xray") || name.includes("x-ray") || name.includes("ultrasound") || name.includes("imaging")) {
    return "IMAGING";
  }
  if (name.includes("discharge") || name.includes("summary") || name.includes("hospital")) {
    return "DISCHARGE_SUMMARY";
  }
  if (name.includes("vaccin") || name.includes("immuniz")) {
    return "VACCINATION";
  }
  if (name.includes("insurance") || name.includes("claim") || name.includes("policy")) {
    return "INSURANCE";
  }
  if (name.includes("referral") || name.includes("letter")) {
    return "REFERRAL";
  }
  if (name.includes("consent")) {
    return "CONSENT_FORM";
  }
  if (name.includes("note") || name.includes("doctor")) {
    return "DOCTOR_NOTE";
  }
  if (name.includes("lab") || name.includes("blood") || name.includes("report") || name.includes("test") || name.includes("panel")) {
    return "LAB_REPORT";
  }
  return "OTHER";
}

export function useUpload() {
  const [files, setFiles] = useState<UploadFile[]>([]);

  const queue = useRef<UploadFile[]>([]);
  const running = useRef(0);

  // One request asks about every paper. One per paper runs into the rate limit after a few files.
  const waiting = files.some((f) => f.status === "processing" && f.reportId);
  const latest = useRef(files);
  latest.current = files;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(async () => {
      try {
        // Newest first, 50 at most in one answer
        const pages = Math.ceil(latest.current.filter((f) => f.reportId).length / 50);
        const answers = await Promise.all(
          Array.from({ length: pages }, (_, i) =>
            apiClient.get("/documents", { params: { limit: 50, page: i + 1 } }),
          ),
        );
        const docs = new Map<string, any>(
          answers.flatMap((a) => a.data.data).map((d: any) => [d.id, d]),
        );
        for (const f of latest.current) {
          const doc = f.status === "processing" && f.reportId ? docs.get(f.reportId) : null;
          if (doc?.ocrStatus === "COMPLETED") {
            const read = doc.ocrResult?.structuredData;
            const found = (read?.tests?.length ?? 0) + (read?.medications?.length ?? 0);
            updateFile(f.id, { status: "completed", found });
          } else if (doc?.ocrStatus === "FAILED") {
            updateFile(f.id, {
              status: "error",
              error: "Saved, but I could not read it. A flatter, brighter photo usually helps.",
            });
          }
        }
      } catch {
        // The next round asks again
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [waiting]);

  const next = () => {
    while (running.current < AT_ONCE && queue.current.length) {
      running.current++;
      uploadFile(queue.current.shift()!).finally(() => {
        running.current--;
        next();
      });
    }
  };

  const uploadFile = async (uploadFile: UploadFile) => {
    updateFile(uploadFile.id, { status: "uploading", progress: 0 });

    try {
      const documentType = getDocumentType(uploadFile.file);

      // 1. Get signed S3 URL from backend
      const urlResponse = await apiClient.post("/documents/upload-url", {
        fileName: uploadFile.file.name,
        contentType: uploadFile.file.type || "application/octet-stream",
        fileSizeBytes: uploadFile.file.size,
        documentType: documentType
      });

      const { uploadUrl, fileKey } = urlResponse.data;

      // 2. Put file binary directly to S3 via pure axios (bypassing authorization header)
      await axios.put(uploadUrl, uploadFile.file, {
        headers: { 
          "Content-Type": uploadFile.file.type || "application/octet-stream"
        },
        onUploadProgress: (progressEvent) => {
          const progress = Math.round((progressEvent.loaded * 100) / (progressEvent.total || 100));
          updateFile(uploadFile.id, { progress });
        },
      });

      updateFile(uploadFile.id, { status: "processing", progress: 100 });

      // 3. Confirm file upload and start processing pipeline
      const confirmResponse = await apiClient.post("/documents/confirm-upload", {
        fileKey,
        documentType,
        title: uploadFile.file.name.replace(/\.[^/.]+$/, "") // Strip extension for title
      });

      const documentId = confirmResponse.data.documentId;
      updateFile(uploadFile.id, { reportId: documentId });

    } catch (err: any) {
      updateFile(uploadFile.id, { 
        status: "error", 
        error: err.response?.data?.message || err.message || "Upload failed. Please retry." 
      });
    }
  };

  const addFiles = (newFiles: File[]) => {
    const uploadFiles: UploadFile[] = newFiles.map(file => ({
      id: Math.random().toString(36).substr(2, 9),
      file,
      progress: 0,
      status: "idle"
    }));

    setFiles(prev => [...prev, ...uploadFiles]);
    queue.current.push(...uploadFiles);
    next();
  };

  const updateFile = (id: string, updates: Partial<UploadFile>) => {
    setFiles(prev => prev.map(f => f.id === id ? { ...f, ...updates } : f));
  };

  const retry = (id: string) => {
    const fileToRetry = files.find(f => f.id === id);
    if (fileToRetry) {
      queue.current.push(fileToRetry);
      next();
    }
  };

  const remove = (id: string) => {
    queue.current = queue.current.filter((f) => f.id !== id);
    setFiles(prev => prev.filter(f => f.id !== id));
  };

  return {
    files,
    addFiles,
    retry,
    remove,
    isUploading: files.some(f => f.status === "uploading" || f.status === "processing")
  };
}

