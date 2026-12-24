import { Brand } from '@/components/kitchen/kit';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

export default function NotFound() {
  return (
    <>
      <header className="top">
        <Brand href="/" />
      </header>
      <main className="page">
        <h1 className="title">This page is not on the table</h1>
        <p className="lede">The address may be old, or the page is not written yet.</p>
        <Button asChild className="mt-8">
          <Link href="/">Back to today</Link>
        </Button>
      </main>
    </>
  );
}
