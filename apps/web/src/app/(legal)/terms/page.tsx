import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Terms | Maate' };

export default function TermsPage() {
  return (
    <>
      <h1 className="title">Terms</h1>
      <p className="lede">The rules for using Maate, in plain words.</p>

      <h2 className="h2">What Maate is</h2>
      <p>
        A place to keep medical papers, remember medicines, and write down food, water and readings.
        It is a new app that is still being tested.
      </p>

      <h2 className="h2">What it is not</h2>
      <p>
        It is not a doctor, and it does not diagnose or treat. In an emergency call 112. Do not
        start, stop or change a medicine because of something you read here. Ask your doctor.
      </p>

      <h2 className="h2">Check what it reads</h2>
      <p>
        A machine reads the papers, and it makes mistakes, above all with handwriting. Compare every
        medicine, dose and value with the paper before you rely on it. Calories are estimates.
        Reminders can come late or not at all if the phone is off or has no connection.
      </p>

      <h2 className="h2">Your part</h2>
      <p>
        Use your own email, keep your password to yourself, and add papers of other people only if
        they agree. Record only your own voice. You must be 18 or older to open an account.
      </p>

      <h2 className="h2">Orders</h2>
      <p>
        Maate only opens the website of a pharmacy. The order, the price and the delivery are
        between you and them.
      </p>

      <h2 className="h2">Leaving</h2>
      <p>
        You can delete your account at any time. How we handle your data is on the{' '}
        <Link href="/privacy" className="link">
          privacy page
        </Link>
        .
      </p>
    </>
  );
}
