import type { ReactNode, SVGProps } from 'react';

export type IconName =
  | 'alert'
  | 'arrow-up-right'
  | 'calendar'
  | 'check'
  | 'chevron-right'
  | 'close'
  | 'dashboard'
  | 'lock'
  | 'plus'
  | 'profile'
  | 'search'
  | 'settings'
  | 'team'
  | 'workshop'
  | 'works'
  | 'bell'
  | 'clock';

export type IconProps = Omit<SVGProps<SVGSVGElement>, 'aria-label' | 'color' | 'title'> & {
  name: IconName;
  size?: number;
  title?: string;
};

const iconPaths: Record<IconName, ReactNode> = {
  alert: <path d="M12 3.5 21 19H3L12 3.5Z M12 9v4.5 M12 17h.01" />,
  'arrow-up-right': <path d="M7 17 17 7 M9 7h8v8" />,
  calendar: <path d="M5 4.5h14v15H5z M8 2.5v4 M16 2.5v4 M5 9h14" />,
  check: <path d="m5 12.5 4.2 4.2L19 7" />,
  'chevron-right': <path d="m9 5 7 7-7 7" />,
  close: <path d="m6 6 12 12 M18 6 6 18" />,
  dashboard: <path d="M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z" />,
  lock: <path d="M6 10h12v10H6z M8.5 10V7a3.5 3.5 0 0 1 7 0v3 M12 14v2" />,
  plus: <path d="M12 5v14 M5 12h14" />,
  profile: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z M4.5 20a7.5 7.5 0 0 1 15 0" />,
  search: <path d="m20 20-4.5-4.5 M10.8 17a6.2 6.2 0 1 0 0-12.4 6.2 6.2 0 0 0 0 12.4Z" />,
  settings: <path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z M19.2 13.5a7.7 7.7 0 0 0 0-3l2-1.5-2-3.4-2.3 1a8 8 0 0 0-2.6-1.5L14 2.5h-4l-.3 2.6a8 8 0 0 0-2.6 1.5l-2.3-1-2 3.4 2 1.5a7.7 7.7 0 0 0 0 3l-2 1.5 2 3.4 2.3-1a8 8 0 0 0 2.6 1.5l.3 2.6h4l.3-2.6a8 8 0 0 0 2.6-1.5l2.3 1 2-3.4-2-1.5Z" />,
  team: <path d="M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3.5 19a5.5 5.5 0 0 1 11 0 M16 10a2.5 2.5 0 1 0 0-5 M16 14a4.5 4.5 0 0 1 4.5 5" />,
  workshop: <path d="M12 3 14.2 9l5.8.2-4.6 3.7 1.5 5.6-4.9-3.1-4.9 3.1 1.5-5.6L4 9.2 9.8 9 12 3Z" />,
  works: <path d="M5 4h14v16H5z M8 8h8 M8 12h8 M8 16h5" />,
  bell: <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4" />,
  clock: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 7v5l3 2" />,
};

export function Icon({ name, size = 20, title, strokeWidth = 1.8, ...props }: IconProps) {
  const accessibility = title
    ? { role: 'img' as const, 'aria-label': title }
    : { 'aria-hidden': true as const };

  return (
    <svg
      {...props}
      {...accessibility}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      className={`icon icon-${name.replaceAll('_', '-')}${props.className ? ` ${props.className}` : ''}`}
    >
      {iconPaths[name]}
    </svg>
  );
}

export function LogoMark({ size = 36, title = 'Editör Bakış' }: { size?: number; title?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      role="img"
      aria-label={title}
      focusable="false"
      className="logo-mark"
    >
      <circle cx="24" cy="24" r="22" fill="var(--logo-plum, #653c60)" />
      <path d="M14 28.5c0-5.7 2.9-9.1 7.4-9.1 2.6 0 4.6 1 6.1 2.9V15h5v18h-4.7v-2.7c-1.6 2-3.8 3.1-6.5 3.1-4.4 0-7.3-1.9-7.3-4.9Zm5-.1c0 1.8 1.4 2.9 3.5 2.9 2.9 0 5-2 5-5s-2.1-5-5-5c-2.1 0-3.5 1.2-3.5 3v4.1Z" fill="var(--logo-yellow, #f2d35c)" />
    </svg>
  );
}

/** Tema zemininde duran logo: açık temada koyu yazılı, koyu temada açık yazılı sürüm görünür. */
export function SurfaceBrandLogo({ className = '' }: { className?: string }) {
  return <>
    <img className={`${className} logo-on-light`} src="/brand/editor-bakis-logo-acik-zemin.svg" alt="Editör Bakış" />
    <BrandLogo className={`${className} logo-on-dark`} />
  </>;
}

export function BrandLogo({ className }: { className?: string }) {
  return <img className={className} src="/brand/editor-bakis-logo.svg" alt="Editör Bakış" />;
}
