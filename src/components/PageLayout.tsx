import { useEffect, useRef, type ReactNode } from 'react';

interface PageLayoutProps {
  header?: ReactNode;
  navigation?: ReactNode;
  footer?: ReactNode;
  focusKey?: string;
  children: ReactNode;
}

export function PageLayout({ header, navigation, footer, focusKey, children }: PageLayoutProps) {
  const mainRef = useRef<HTMLElement>(null);
  const previousFocusKey = useRef(focusKey);

  useEffect(() => {
    if (previousFocusKey.current === focusKey) return;

    previousFocusKey.current = focusKey;
    mainRef.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [focusKey]);

  return (
    <div className="page-layout">
      <a
        className="skip-link"
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          mainRef.current?.focus();
        }}
      >
        Zum Inhalt
      </a>
      {header}
      {navigation}
      <main className="page-main" id="main-content" ref={mainRef} tabIndex={-1}>
        {children}
      </main>
      {footer}
    </div>
  );
}

interface PageHeadingProps {
  title?: string;
  description?: string;
  variant?: 'overview';
  action?: ReactNode;
}

export function PageHeading({ title, description, variant, action }: PageHeadingProps) {
  if (!title && !description) return null;

  return (
    <header className={variant === 'overview' ? 'page-header is-overview' : 'page-header'}>
      {title && <h1 className="page-title">{title}</h1>}
      {description && <p className="page-description">{description}</p>}
      {action && <div className="page-heading-action">{action}</div>}
    </header>
  );
}
