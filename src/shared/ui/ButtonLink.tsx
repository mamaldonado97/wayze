import type { MouseEvent, ReactNode } from 'react';
import { Link } from 'react-router';
import { getButtonClassName, type ButtonLook } from './buttonClassName';
import { Icon, type IconName } from './Icon';

type LinkTarget =
  { readonly to: string; readonly href?: never } | { readonly href: string; readonly to?: never };

type ButtonLinkProps = ButtonLook &
  LinkTarget & {
    readonly iconName?: IconName | undefined;
    readonly children?: ReactNode;
    /** Handed to the screen of an app route. */
    readonly state?: unknown;
    readonly 'aria-label'?: string;
    /** Extra styling from the caller (e.g. the back button's colour). */
    readonly className?: string | undefined;
    /** Runs before an app route is followed, e.g. to tidy up the screen being left; preventing the default stays on it. */
    readonly onClick?: ((event: MouseEvent<HTMLAnchorElement>) => void) | undefined;
  };

/** A real `<a>` that looks like a button: `to` for app routes, `href` for external sites. */
export function ButtonLink({
  variant,
  isFullWidth,
  isIconOnly,
  iconName,
  children,
  to,
  href,
  state,
  'aria-label': ariaLabel,
  className: extraClassName,
  onClick,
}: ButtonLinkProps) {
  const className = `${getButtonClassName({ variant, isFullWidth, isIconOnly })} ${extraClassName ?? ''}`;
  const content = (
    <>
      {iconName !== undefined && <Icon name={iconName} />}
      {children}
    </>
  );
  if (to !== undefined) {
    return (
      <Link to={to} state={state} className={className} aria-label={ariaLabel} onClick={onClick}>
        {content}
      </Link>
    );
  }
  return (
    <a href={href} className={className} aria-label={ariaLabel} target="_blank" rel="noreferrer">
      {content}
    </a>
  );
}
