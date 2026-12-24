// ============================================
// Maate Web — Add a paper
// Take a photo. It reads, you check.
// ============================================

'use client';

import { Page, Section } from '@/components/kitchen/kit';
import { ReportUploader } from '@/components/kitchen/report-uploader';

export default function ReportUploadPage() {
  return (
    <Page
      title="Put a paper on the table"
      lede="Upload and securely process your clinical reports. Maate reads them, and you check."
      back={{ href: '/records', label: 'Papers' }}
    >
      <div className="mt-10 grid gap-x-16 lg:grid-cols-[1.7fr_1fr]">
        <ReportUploader />
        <div>
          <Section title="Filing Tips" className="max-lg:mt-12 lg:!mt-0">
            <ul className="rows">
              <li className="py-4">Ensure all four corners of the report are visible in photos.</li>
              <li className="py-4">Avoid shadows and glares on glossy paper.</li>
              <li className="py-4">PDFs generate the most accurate AI insights.</li>
            </ul>
          </Section>
          <Section title="Clinical Privacy" className="!mt-10">
            <p className="border-t border-line pt-4">
              Your reports are encrypted end-to-end. We use HIPAA-compliant processing to extract
              medical data.
            </p>
          </Section>
        </div>
      </div>
    </Page>
  );
}
