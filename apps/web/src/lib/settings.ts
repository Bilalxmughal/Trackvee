export interface PartnerItem {
  name: string;
  logoUrl: string;
  abbr: string;
  enabled: boolean;
}

export interface ReviewItem {
  name: string;
  initials: string;
  role: string;
  text: string;
  rating: number;
  enabled: boolean;
}

export interface SolutionCard {
  heading: string;
  subtitle: string;
  points: string[];
  learnMoreLabel: string;
  learnMoreUrl: string;
  openExternal: boolean;
}

export interface SolutionsSettings {
  heading: string;
  description: string;
  cards: SolutionCard[];
}

export interface MobileFeature {
  title: string;
  desc: string;
}

export interface MobileAppSettings {
  heading: string;
  description: string;
  points: MobileFeature[];
  playStoreUrl: string;
  appStoreUrl: string;
  imageUrl: string;
}

export interface PackageItem {
  name: string;
  desc: string;
  features: string[];
  featured: boolean;
  ctaLabel: string;
  ctaLink: string;
}

export interface ContactSettings {
  whatsapp: string;
  phone: string;
  emailSales: string;
  emailSupport: string;
  address: string;
  hours: string;
  hoursSub: string;
  socials?: SocialLinks;
}

export type SocialPlatform = 'linkedin' | 'facebook' | 'instagram' | 'tiktok';
export interface SocialLinkSetting { url: string; enabled: boolean; }
export type SocialLinks = Record<SocialPlatform, SocialLinkSetting>;

export const DEFAULT_SOCIAL_LINKS: SocialLinks = {
  linkedin: { url: 'https://www.linkedin.com/company/trackvee', enabled: true },
  facebook: { url: 'https://www.facebook.com/Trackvee', enabled: true },
  instagram: { url: 'https://www.instagram.com/Trackvee', enabled: true },
  tiktok: { url: '', enabled: true },
};

export function safeSocialHref(platform: SocialPlatform, rawUrl?: string): string | null {
  if (!rawUrl) return null;
  try {
    const url = new URL(rawUrl.trim());
    const domains: Record<SocialPlatform, string> = {
      linkedin: 'linkedin.com', facebook: 'facebook.com', instagram: 'instagram.com', tiktok: 'tiktok.com',
    };
    const domain = domains[platform];
    if (url.protocol !== 'https:' || url.username || url.password || ![domain, `www.${domain}`].includes(url.hostname)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export interface SiteSettings {
  hero: { imageUrl: string };
  partners: PartnerItem[];
  reviews: ReviewItem[];
  solutions: SolutionsSettings;
  mobileApp: MobileAppSettings;
  packages: PackageItem[];
  contact: ContactSettings;
}

const API = process.env.API_URL ?? 'https://api.trackvee.com/api/v1';

export async function fetchSiteSettings(): Promise<Partial<SiteSettings>> {
  try {
    const res = await fetch(`${API}/site-settings`, {
      next: { revalidate: 30 },
    });
    if (!res.ok) return {};
    return res.json() as Promise<Partial<SiteSettings>>;
  } catch {
    return {};
  }
}
