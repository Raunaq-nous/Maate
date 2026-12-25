import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Privacy | Maate' };

const OTHERS: [string, string][] = [
  [
    'Google Cloud Vision',
    'If our own reader cannot read a page, such as a handwritten prescription, a picture of the whole page goes to Google to read. That includes any name on it. This happens only while Core Health Data Processing is on.',
  ],
  [
    'Groq',
    'Runs the AI that writes summaries and answers questions. It gets the text read from your papers, and for a question also your recent messages, readings and medicines. Summaries and questions each have their own switch, and both stay off until you turn them on.',
  ],
  [
    'Hosting',
    'The website runs on Vercel, which also counts page visits. The records and the scans are kept with the hosting companies we rent servers and storage from.',
  ],
  [
    'Your phone’s notification service',
    'If you turn reminders on, Google, Apple or Mozilla delivers them to your phone.',
  ],
  [
    'Pharmacies',
    'If you open a pharmacy from Maate, the link holds the name of the medicine. Nothing else about you is sent. You place the order there, under their rules.',
  ],
];

export default function PrivacyPage() {
  return (
    <>
      <h1 className="title">Privacy</h1>
      <p className="lede">What Maate keeps about you, who else sees it, and how to take it back.</p>

      <h2 className="h2">What is kept</h2>
      <p>
        Your name, email and the details in your profile. The papers you add and what is read from
        them. Medicines, reminders, food, water, sugar and other readings. What you write in Ask. If
        you record your voice, a numeric copy of how it sounds, locked with a key; the recording
        itself is not kept. We also log sign-ins and who opened your records.
      </p>

      <h2 className="h2">The camera</h2>
      <p>
        When you check a medicine, your phone reads the pack and watches for your hand by itself. No
        picture or video is saved or sent to us or anyone else. The camera starts when you tap the
        button and stops when you leave the page. If you then mark the dose, we keep a line that
        says the pack was checked, and when.
      </p>

      <h2 className="h2">Why</h2>
      <p>
        To show you your own records, remind you, and answer you. We do not sell your data or show
        ads.
      </p>

      <h2 className="h2">Who else gets some of it</h2>
      <ul className="rows">
        {OTHERS.map(([name, text]) => (
          <li key={name}>
            <h3 className="h3">{name}</h3>
            <p className="mt-1">{text}</p>
          </li>
        ))}
      </ul>
      <p>Some of these companies work outside India, so data can leave the country.</p>

      <h2 className="h2">People you let in</h2>
      <p>
        A doctor with a link you made sees your records until the link ends or you close it. A
        helper you add to a family profile sees that profile until you remove them.
      </p>

      <p className="mt-3">
        If you ask somebody to look out for your medicines and they say yes, they are told when a
        dose is not marked. They hear your name, how many and what time, not which medicine. Helpers
        of a family profile also hear which one. You can stop it under The week.
      </p>

      <h2 className="h2">Papers of someone else</h2>
      <p>Ask them before you add their papers. For a child, a parent or guardian has to agree.</p>

      <h2 className="h2">What you can do</h2>
      <ul className="rows">
        <li>
          Turn each permission on or off in{' '}
          <Link href="/profile#permissions" className="link">
            Yours
          </Link>
          . What was already sent to another company cannot be called back.
        </li>
        <li>Correct your details in Yours.</li>
        <li>Download everything with Export Vault in Papers.</li>
        <li>Remove a single paper from its own page.</li>
        <li>
          Delete your account in Yours. That removes your records and scans at once. A log line that
          the account was deleted stays, and backups made before that day keep an older copy for a
          while.
        </li>
      </ul>
    </>
  );
}
