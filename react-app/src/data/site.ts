export const CONTACT = {
  phone: '+966540537677',
  phoneDisplay: '+966 54 053 7677',
  email: 'info@lightingdesign-ksa.com',
  whatsapp:
    'https://wa.me/966540537677?text=Hello%20Lighting%20Design%2C%20I%27d%20like%20to%20enquire%20about%20a%20piece.',
} as const;

/** WhatsApp chat that opens from every "Book a consultation" button. */
export const CONSULT_URL = `https://wa.me/966540537677?text=${encodeURIComponent(
  'Hello Lighting Design, I would like to book a consultation. I can send you a photo or a plan of the room.',
)}`;

/** Turn on once Tabby and Tamara are signed and connected: shows the "4 payments" line on product pages. */
export const BNPL_READY = false;

export const SOCIALS = {
  instagram: 'https://www.instagram.com/lighting_design',
  facebook: 'https://www.facebook.com/anasakellabomalik',
  tiktok: 'https://www.tiktok.com/@lighting.design0',
} as const;

export const CREDIT = {
  name: 'Mohamad Alamo',
  url: 'https://www.linkedin.com/in/mohamad-alamo/',
} as const;

/** The menu of the website and of the shop: the shop shows the same links, in the visitor's language (nav.<key>). */
export const NAV = [
  { key: 'collections', label: 'Collections', href: '#collections' },
  { key: 'projects', label: 'Projects', href: '#projects' },
  { key: 'gallery', label: 'Gallery', href: '/gallery' },
  { key: 'designs3d', label: '3D designs', href: '/3d' },
  { key: 'about', label: 'About', href: '#about' },
  { key: 'showrooms', label: 'Showrooms', href: '#visit' },
] as const;
