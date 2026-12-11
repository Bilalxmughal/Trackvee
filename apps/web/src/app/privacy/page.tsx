import type { Metadata } from 'next';
import Link from 'next/link';
import Navbar from '@/components/Navbar';

export const metadata: Metadata = {
  title: 'Privacy Policy | TrackVee',
  description: 'How TrackVee handles account, vehicle, crew scan, and website information.',
};

const sections = [
  {
    title: '1. Information We Handle',
    paragraphs: ['The information depends on which TrackVee service and features you use.'],
    bullets: [
      'Account and organization information: name, email address, sign-in credentials, role, organization, and contact details supplied by you or your organization administrator. Passwords are stored as protected hashes, not readable text.',
      'Vehicle and trip information: GPS coordinates, speed, route history, ignition events, vehicle details, and alerts sent by customer-installed tracking devices. Your organization controls which signed-in users can see its fleet information.',
      "Crew scan location: when you use Crew Scan, the mobile app may send your device's current foreground location, accuracy, and timestamp with a check-in or check-out. The app does not continuously collect your phone's location in the background.",
      'Push notification information: if notifications are enabled, we process a device push token, platform, notification preferences, and delivery, open, or read events so alerts can reach the right account.',
      'Mobile app usage analytics: when a client user signs in and uses Trackvee, we process a resettable app-install identifier, device manufacturer/model, operating-system and app versions, allowlisted app page names, and approximate foreground time on each page. This is associated with the signed-in user and organization for service analytics and support. We do not collect an IMEI, SIM phone number, phone location, screen contents, or keystrokes for this feature.',
      'Website and support information: the marketing website may process basic technical and usage data such as pages viewed, browser/device details, and IP address. We also receive information you choose to send through email, WhatsApp, or contact forms.',
    ],
  },
  {
    title: '2. How We Use Information',
    paragraphs: ['We use information to provide account access, fleet maps, trip history, crew check-in/out, alerts, reports, and support; route data to the correct organization and authorized users; deliver push notifications and scheduled reports you or your organization configure; protect and troubleshoot the service; and respond to questions or deletion requests. Optional marketing-site analytics run only if accepted in the website consent banner. Mobile app usage analytics are collected while a signed-in client user uses the app; they can be viewed by authorized Trackvee administrators for service analytics and support.'],
  },
  {
    title: '3. Cookies and Website Analytics',
    paragraphs: ['The marketing website stores your choice in local browser storage. If you accept optional analytics, the site loads Vercel Analytics and Speed Insights to measure aggregate visits and site performance. If you decline, those optional tools are not loaded. The mobile app does not include Google Analytics or advertising SDKs. Its own app page-time and device-version tracking runs while signed-in client users use Trackvee. It records allowlisted page categories and foreground time, not screen contents or keystrokes.'],
  },
  {
    title: '4. Who Can Receive Information',
    paragraphs: ['We do not sell personal or vehicle data. Information is shared only as needed to operate the service.'],
    bullets: [
      'Your organization: authorized administrators and users in your client organization can see the account, vehicle, trip, or crew information allowed by their role and vehicle permissions.',
      'Infrastructure and delivery providers: Hetzner hosts the TrackVee API and database; Vercel hosts the marketing website and optional website analytics; Google or Apple map services provide map functionality; Expo, Firebase Cloud Messaging, and Apple Push Notification service support mobile push delivery; Resend delivers scheduled report email. These providers process information to provide their service to us.',
      'Legal and safety requests: we may disclose information when required by law or to protect the rights and safety of users and the service.',
    ],
  },
  {
    title: '5. Data Retention and Deletion',
    paragraphs: ['We keep account information while it is needed to provide the service and meet applicable obligations. Vehicle and trip records are retained according to the customer agreement and service configuration; there is no single retention period that applies to every customer. Removing one user’s sign-in does not automatically delete vehicle or trip records owned by the organization. You can request deletion of your account and associated personal information at any time using the Account Deletion page. We verify requests and may retain information where a legal, security, or customer-contract obligation requires it; if so, we will explain the reason.'],
  },
  {
    title: '6. Your Choices and Requests',
    paragraphs: ['You can decline optional marketing-site analytics, change mobile notification preferences in the app, and ask us to access, correct, or delete your personal information. Organization-managed users may also contact their organization administrator about account access. Use the Account Deletion page to start a verified deletion request.'],
  },
  {
    title: '7. Security',
    paragraphs: ['We use reasonable technical and organizational measures to protect information, including encrypted connections (HTTPS), access controls, and security reviews. No internet service can guarantee absolute security.'],
  },
  {
    title: '8. Children',
    paragraphs: ['TrackVee is a fleet and vehicle management service and is not designed for children. Organization administrators are responsible for ensuring that vehicle tracking and crew information are collected and used lawfully and with appropriate notice.'],
  },
  {
    title: '9. Changes to This Policy',
    paragraphs: ['We may update this Privacy Policy from time to time. The date at the top of this page shows when it was last revised.'],
  },
  {
    title: '10. Contact Us',
    paragraphs: ['For privacy questions or requests, contact TrackVee at support@trackvee.com. TrackVee is based in Lahore, Pakistan.'],
  },
];

export default function PrivacyPage() {
  return (
    <>
      <Navbar />
      <main className="bg-white">
        <section className="px-8 lg:px-16 py-16 border-b border-gray-100">
          <p className="text-xs font-bold tracking-widest uppercase text-brand mb-3">Legal</p>
          <h1 className="text-4xl font-extrabold tracking-tight text-gray-900 mb-3">Privacy Policy</h1>
          <p className="text-sm text-gray-400">Last updated: December 2026</p>
        </section>

        <section className="px-8 lg:px-16 py-14 max-w-3xl">
          <p className="text-gray-600 text-sm leading-relaxed mb-10">
            TrackVee (&quot;we&quot;, &quot;us&quot;, &quot;our&quot;) provides GPS vehicle tracking and fleet management services. This policy covers the TrackVee marketing website, client portal, and mobile app. Vehicle tracker location is distinct from your phone location: the mobile app uses phone location only when a crew member uses Crew Scan for check-in or check-out.
          </p>

          <div className="mb-10 border-l-2 border-brand bg-red-50 px-5 py-4">
            <h2 className="text-sm font-bold text-gray-900 mb-1">Request account deletion</h2>
            <p className="text-sm text-gray-600 leading-relaxed">
              Use our <Link href="/account-deletion" className="font-semibold text-brand hover:underline">Account Deletion page</Link> to request deletion of your TrackVee account and associated personal information.
            </p>
          </div>

          <div className="space-y-10">
            {sections.map(section => (
              <section key={section.title}>
                <h2 className="text-base font-extrabold text-gray-900 mb-3">{section.title}</h2>
                {section.paragraphs.map((paragraph, index) => (
                  <p key={index} className="text-gray-600 text-sm leading-relaxed mb-3">{paragraph}</p>
                ))}
                {section.bullets && (
                  <ul className="space-y-2 ml-1">
                    {section.bullets.map(item => (
                      <li key={item} className="flex gap-2 text-gray-600 text-sm leading-relaxed">
                        <span className="text-brand shrink-0">—</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>

          <div className="mt-14 pt-8 border-t border-gray-100 flex flex-wrap gap-x-6 gap-y-3">
            <Link href="/terms" className="text-xs font-semibold text-brand hover:underline">Terms of Service</Link>
            <Link href="/account-deletion" className="text-xs font-semibold text-brand hover:underline">Account Deletion</Link>
            <Link href="/" className="text-xs font-semibold text-brand hover:underline">Back to TrackVee</Link>
          </div>
        </section>
      </main>
    </>
  );
}
