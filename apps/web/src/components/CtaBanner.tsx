import Image from 'next/image';
import Link from 'next/link';
import { IconBrandFacebook, IconBrandInstagram, IconBrandLinkedin, IconBrandTiktok } from '@tabler/icons-react';
import { DEFAULT_SOCIAL_LINKS, safeSocialHref, type SocialLinks, type SocialPlatform } from '@/lib/settings';

const steps = [
  { n: 1, title: 'Get a quote', desc: 'Tell us about your vehicles and requirements.' },
  { n: 2, title: 'Professional installation', desc: 'Our team installs the device at your location.' },
  { n: 3, title: 'Start tracking', desc: 'Log in and see your vehicles live on the map.' },
  { n: 4, title: 'Ongoing support', desc: 'Our team is here to help whenever you need us.' },
];

const socialMeta: { id: SocialPlatform; label: string; color: string; Icon: typeof IconBrandLinkedin }[] = [
  { id: 'linkedin', label: 'LinkedIn', color: '#0a66c2', Icon: IconBrandLinkedin },
  { id: 'facebook', label: 'Facebook', color: '#1877f2', Icon: IconBrandFacebook },
  { id: 'instagram', label: 'Instagram', color: '#c13584', Icon: IconBrandInstagram },
  { id: 'tiktok', label: 'TikTok', color: '#111827', Icon: IconBrandTiktok },
];

export default function CtaBanner({ socials }: { socials?: SocialLinks }) {
  const socialLinks = socialMeta.flatMap(({ id, ...meta }) => {
    const setting = socials?.[id] ?? DEFAULT_SOCIAL_LINKS[id];
    if (setting?.enabled !== true) return [];
    return [{ ...meta, href: safeSocialHref(id, setting.url) }];
  });
  return (
    <div className="min-h-screen flex flex-col">

      {/* How it works */}
      <div id="how-it-works" className="flex-1 flex flex-col justify-center px-8 lg:px-16 py-10 bg-gray-50">
        <div className="mb-8">
          <span className="text-xs font-bold tracking-widest uppercase text-brand">How it works</span>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-gray-900 leading-tight mb-2">
            Up and running in no time.
          </h2>
          <p className="text-sm text-gray-500 max-w-md">From installation to insights, we make it simple.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {steps.map(s => (
            <div key={s.n} className="flex gap-3">
              <div className="w-8 h-8 rounded-full bg-brand text-white font-extrabold text-xs flex items-center justify-center shrink-0">{s.n}</div>
              <div>
                <h4 className="font-bold text-gray-900 mb-0.5 text-sm">{s.title}</h4>
                <p className="text-xs text-gray-500">{s.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Ready to track smarter — CTA */}
      <section className="bg-brand py-12 px-8 lg:px-16 text-center">
        <div className="w-full max-w-2xl mx-auto">
          <h2 className="text-3xl font-extrabold text-white tracking-tight mb-3">Ready to track smarter?</h2>
          <p className="text-white/80 text-base mb-7">Get in touch with our team and we&apos;ll have your vehicles online in no time.</p>
          <div className="flex flex-wrap gap-3 justify-center">
            <a href="#contact" className="bg-white text-brand font-bold px-7 py-3 rounded-lg text-sm hover:bg-gray-50 transition-colors">Get a quote</a>
            <a href="#packages" className="bg-white/15 text-white border border-white/40 font-semibold px-7 py-3 rounded-lg text-sm hover:bg-white/20 transition-colors">See packages</a>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-white px-8 lg:px-16 pt-8 pb-0">
        <div className="w-full">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
            <div>
              <Link href="#home">
                <Image src="/logo.webp" alt="TrackVee" width={140} height={40} className="h-8 w-auto mb-2.5 mix-blend-multiply" />
              </Link>
              <p className="text-xs text-gray-500 max-w-xs mb-3">Reliable GPS vehicle tracking for individuals and businesses across Pakistan.</p>
              <div className="mb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-gray-400">Follow us</div>
              <div className="flex flex-wrap gap-2">
                {socialLinks.map(s => (
                  s.href ? (
                    <a key={s.label} href={s.href} target="_blank" rel="noopener noreferrer" aria-label={`Follow TrackVee on ${s.label}`}
                      className="flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 bg-gray-50 text-gray-500 transition-all hover:-translate-y-0.5 hover:border-transparent hover:bg-red-50 hover:text-brand">
                      <s.Icon size={17} stroke={1.8} style={{ color: s.color }} />
                    </a>
                  ) : (
                    <span key={s.label} aria-label={`${s.label} profile link not configured`} title={`${s.label} profile link not configured`}
                      className="flex h-9 w-9 cursor-not-allowed items-center justify-center rounded-full border border-gray-200 bg-gray-50 opacity-50">
                      <s.Icon size={17} stroke={1.8} style={{ color: s.color }} />
                    </span>
                  )
                ))}
              </div>
            </div>
            <div>
              <h5 className="text-xs font-bold text-gray-900 mb-3 uppercase tracking-wide">Product</h5>
              <ul className="space-y-1.5">
                {['How it works', 'Solutions', 'Packages'].map(l => (
                  <li key={l}><a href={`#${l.toLowerCase().replace(/\s/g, '-')}`} className="text-xs text-gray-500 hover:text-gray-900 transition-colors">{l}</a></li>
                ))}
                <li><Link href="/blog" className="text-xs text-gray-500 hover:text-gray-900 transition-colors">Blog</Link></li>
              </ul>
            </div>
            <div>
              <h5 className="text-xs font-bold text-gray-900 mb-3 uppercase tracking-wide">Solutions</h5>
              <ul className="space-y-1.5">
                {['Individuals (B2C)', 'Businesses (B2B)', 'SaaS Platform'].map(l => (
                  <li key={l}><a href="#solutions" className="text-xs text-gray-500 hover:text-gray-900 transition-colors">{l}</a></li>
                ))}
              </ul>
            </div>
            <div>
              <h5 className="text-xs font-bold text-gray-900 mb-3 uppercase tracking-wide">Contact</h5>
              <ul className="space-y-1.5">
                <li><span className="text-xs text-gray-500 select-all">support@trackvee.com</span></li>
                <li><span className="text-xs text-gray-500 select-all">sales@trackvee.com</span></li>
                <li><span className="text-xs text-gray-500">Lahore, Pakistan</span></li>
              </ul>
            </div>
          </div>
          <div className="border-t border-gray-100 py-4 flex flex-wrap justify-between items-center gap-3">
            <p className="text-xs text-gray-400">&copy; {new Date().getFullYear()} TrackVee. All rights reserved.</p>
            <div className="flex flex-wrap gap-4">
              <Link href="/case-study" className="text-xs text-gray-400 hover:text-gray-700 transition-colors">Case Study</Link>
              <Link href="/contact" className="text-xs text-gray-400 hover:text-gray-700 transition-colors">Contact</Link>
              <Link href="/privacy" className="text-xs text-gray-400 hover:text-gray-700 transition-colors">Privacy Policy</Link>
              <Link href="/terms" className="text-xs text-gray-400 hover:text-gray-700 transition-colors">Terms of Service</Link>
            </div>
          </div>
        </div>
      </footer>

    </div>
  );
}
