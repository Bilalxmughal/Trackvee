import type { Metadata } from 'next';
import Link from 'next/link';
import Navbar from '@/components/Navbar';

export const metadata: Metadata = {
  title: 'Account Deletion | TrackVee',
  description: 'Request deletion of your TrackVee account and associated personal information.',
};

const subject = encodeURIComponent('TrackVee account deletion request');
const body = encodeURIComponent([
  'Please review my request to delete my TrackVee account and associated personal information.',
  '',
  'Sign-in email:',
  'Organization or client name:',
  'Request type (individual account or full organization):',
  '',
  'I understand TrackVee may contact me to verify this request. I have not included my password or one-time code.',
].join('\n'));

export default function AccountDeletionPage() {
  return (
    <>
      <Navbar />
      <main className="bg-white min-h-[70vh]">
        <section className="px-8 lg:px-16 py-16 border-b border-gray-100">
          <p className="text-xs font-bold tracking-widest uppercase text-brand mb-3">Privacy</p>
          <h1 className="text-4xl font-extrabold tracking-tight text-gray-900 mb-3">Request account deletion</h1>
          <p className="text-sm text-gray-500 max-w-2xl leading-relaxed">
            Use this page to ask TrackVee to delete your account and associated personal information.
          </p>
        </section>

        <section className="px-8 lg:px-16 py-12 max-w-3xl space-y-8">
          <div>
            <h2 className="text-base font-bold text-gray-900 mb-2">How to submit a request</h2>
            <p className="text-sm text-gray-600 leading-relaxed">
              Send the request from the email address used to sign in. Include the organization or client name and whether you are requesting deletion of one user account or the full organization account. Do not include your password, push token, or one-time security code.
            </p>
          </div>

          <a
            href={`mailto:support@trackvee.com?subject=${subject}&body=${body}`}
            className="inline-flex items-center justify-center bg-brand text-white font-semibold text-sm px-6 py-3 rounded-md hover:bg-brand-dark transition-colors"
          >
            Email an account deletion request
          </a>

          <p className="text-sm text-gray-600 leading-relaxed">
            If your device has no email app configured, send the same information to{' '}
            <a href="mailto:support@trackvee.com" className="font-semibold text-brand hover:underline">support@trackvee.com</a>.
          </p>

          <div className="border-l-2 border-gray-200 pl-4 space-y-2">
            <h2 className="text-sm font-bold text-gray-900">What happens next</h2>
            <p className="text-sm text-gray-600 leading-relaxed">
              We may contact you to verify that you own the account or are authorized to make the organization request. We will delete or anonymize personal account information that is no longer needed. We may retain information where a legal, security, or customer-contract obligation requires it and will explain the reason. For an individual user, deleting the sign-in does not automatically delete the organization&apos;s vehicle and trip records.
            </p>
          </div>

          <div className="pt-6 border-t border-gray-100 flex flex-wrap gap-x-6 gap-y-3">
            <Link href="/privacy" className="text-xs font-semibold text-brand hover:underline">Privacy Policy</Link>
            <Link href="/terms" className="text-xs font-semibold text-brand hover:underline">Terms of Service</Link>
            <Link href="/" className="text-xs font-semibold text-brand hover:underline">Back to TrackVee</Link>
          </div>
        </section>
      </main>
    </>
  );
}
