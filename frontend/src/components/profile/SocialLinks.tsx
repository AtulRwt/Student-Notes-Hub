import { FaGithub, FaLinkedin, FaTwitter } from 'react-icons/fa';
import { sanitizeHttpUrl } from '../../utils/urlValidation';

interface SocialLinksData {
  twitter?: string;
  linkedin?: string;
  github?: string;
  [key: string]: string | undefined;
}

interface SocialLinksProps {
  socialLinks?: SocialLinksData | null;
  className?: string;
}

const SOCIAL_PLATFORMS = [
  { key: 'github', label: 'GitHub', Icon: FaGithub },
  { key: 'linkedin', label: 'LinkedIn', Icon: FaLinkedin },
  { key: 'twitter', label: 'Twitter', Icon: FaTwitter },
] as const;

/**
 * Renders sanitized external social link icon buttons for a user profile.
 */
const SocialLinks = ({ socialLinks, className = '' }: SocialLinksProps) => {
  if (!socialLinks) return null;

  const validLinks = SOCIAL_PLATFORMS.map(({ key, label, Icon }) => {
    const href = sanitizeHttpUrl(socialLinks[key]);
    return href ? { key, label, Icon, href } : null;
  }).filter((item): item is NonNullable<typeof item> => item !== null);

  if (validLinks.length === 0) return null;

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`.trim()}>
      {validLinks.map(({ key, label, Icon, href }) => (
        <a
          key={key}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          title={label}
          aria-label={label}
          className="glass-light p-2 rounded-full text-blue-400 hover:bg-white/15 hover:text-blue-300 transition-colors"
        >
          <Icon className="w-4 h-4" />
        </a>
      ))}
    </div>
  );
};

export default SocialLinks;
