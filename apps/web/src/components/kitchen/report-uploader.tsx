// ============================================
// Maate Web — Report uploader
// Drop, browse, or take a photo
// ============================================

'use client';

import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { UploadFile, useUpload } from '@/hooks/use-upload';
import { cn } from '@/lib/utils';
import { Camera, FileText, RotateCcw, X } from 'lucide-react';
import Link from 'next/link';
import { useRef } from 'react';
import { useDropzone } from 'react-dropzone';

export function ReportUploader() {
  const { files, addFiles, retry, remove } = useUpload();
  const { toast } = useToast();
  const camera = useRef<HTMLInputElement>(null);

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    noClick: true,
    noKeyboard: true,
    onDropAccepted: addFiles,
    onDropRejected: (rejected) =>
      toast({
        title: `${rejected[0]?.file.name} was not added`,
        description:
          rejected[0]?.errors[0]?.code === 'file-too-large'
            ? 'It is larger than 10MB.'
            : 'Only PDF, JPG and PNG files work.',
        variant: 'destructive',
      }),
    accept: {
      'application/pdf': ['.pdf'],
      'image/jpeg': ['.jpg', '.jpeg'],
      'image/png': ['.png'],
    },
    maxSize: 10 * 1024 * 1024, // 10MB
  });

  return (
    <div>
      <div
        {...getRootProps()}
        className={cn(
          'relative overflow-hidden rounded-[28px] px-6 py-14 text-center transition-colors sm:px-14',
          isDragActive ? 'bg-note' : 'bg-chip',
        )}
      >
        <input {...getInputProps()} aria-label="Choose reports" />
        <div className="mx-auto mb-8 h-36 w-28 -rotate-6 bg-paper p-4 shadow-[0_18px_30px_var(--shade)]">
          {[80, 60, 72, 40, 66].map((w, i) => (
            <span
              key={i}
              className={cn('mb-3 block h-1.5 rounded-full', i === 2 ? 'bg-primary' : 'bg-off')}
              style={{ width: `${w}%` }}
            />
          ))}
        </div>
        <h2 className="h2">{isDragActive ? 'Drop reports here' : 'Upload Medical Reports'}</h2>
        <p className="mx-auto mt-2 max-w-[26em]">
          Drag & drop PDFs or lab images here. We’ll automatically extract the vitals.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Button onClick={open}>
            <FileText size={19} aria-hidden="true" />
            Browse Files
          </Button>
          <Button variant="ghost" className="lg:!hidden" onClick={() => camera.current?.click()}>
            <Camera size={19} aria-hidden="true" />
            Take Photo
          </Button>
          <input
            ref={camera}
            type="file"
            accept="image/jpeg,image/png"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              addFiles([...(e.target.files ?? [])]);
              e.target.value = '';
            }}
          />
        </div>
        <p className="small mt-6">Max size 10MB. Only you, and the people you choose, can open them.</p>
      </div>

      {files.length > 0 && (
        <section className="mt-10" aria-live="polite">
          <h2 className="h2 mb-4">Upload Queue</h2>
          <ul className="rows">
            {files.map((f) => (
              <UploadItem
                key={f.id}
                file={f}
                onRetry={() => retry(f.id)}
                onRemove={() => remove(f.id)}
              />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function UploadItem({
  file: f,
  onRetry,
  onRemove,
}: {
  file: UploadFile;
  onRetry: () => void;
  onRemove: () => void;
}) {
  const words = {
    idle: 'Waiting',
    uploading: `Uploading... ${f.progress}%`,
    processing: 'AI Extracting Data...',
    completed: f.found
      ? `Read. ${f.found} ${f.found === 1 ? 'line' : 'lines'} found, please check them`
      : 'Saved, but I could not pick out any values or medicines',
    error: f.error,
  }[f.status];
  const busy = f.status === 'uploading' || f.status === 'processing';
  return (
    <li className="row flex-wrap">
      <div className="min-w-0 flex-1 basis-56">
        <p className="h3 truncate">{f.file.name}</p>
        <p className={cn('small', f.status === 'error' && '!text-bad')}>
          {(f.file.size / 1024 / 1024).toFixed(2)} MB. {words}
        </p>
        {busy && (
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-chip" aria-hidden="true">
            <div
              className={cn(
                'h-full rounded-full bg-primary transition-all duration-500',
                f.status === 'processing' && 'animate-pulse',
              )}
              style={{ width: `${f.progress}%` }}
            />
          </div>
        )}
      </div>
      {f.status === 'completed' && f.reportId && (
        <Button asChild size="sm">
          <Link href={`/reports/${f.reportId}`}>See what it says</Link>
        </Button>
      )}
      {f.status === 'error' && (
        <Button size="sm" variant="outline" onClick={onRetry}>
          <RotateCcw size={17} aria-hidden="true" />
          Try again
        </Button>
      )}
      <button
        className="icon-btn text-soft"
        onClick={onRemove}
        aria-label={`Take ${f.file.name} off this list`}
      >
        <X size={19} />
      </button>
    </li>
  );
}
