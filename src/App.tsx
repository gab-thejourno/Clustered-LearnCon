import { useCallback, useEffect, useState } from 'react';
import { PublicPortal } from './components/PublicPortal.tsx';
import { SecretariatDashboard } from './components/SecretariatDashboard.tsx';
import { SecretariatLogin } from './components/SecretariatLogin.tsx';
import { adminApi } from './lib/api.ts';
import type { PublicPage } from './types.ts';

function parseLocation(): { route: 'public' | 'secretariat'; page: PublicPage } {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path.startsWith('/secretariat')) {
    return { route: 'secretariat', page: 'home' };
  }
  if (path === '/featured-uploads' || path === '/gallery') {
    return { route: 'public', page: 'featured-uploads' };
  }
  if (path === '/highlights' || path === '/top-uploads') {
    return { route: 'public', page: 'highlights' };
  }
  if (path === '/adopted-resolutions') {
    return { route: 'public', page: 'adopted-resolutions' };
  }
  if (path === '/deliberation-resolutions') {
    return { route: 'public', page: 'deliberation-resolutions' };
  }
  if (
    path === '/program-kit' ||
    path === '/reminders' ||
    path === '/maps' ||
    path === '/rules'
  ) {
    return { route: 'public', page: 'program-kit' };
  }
  if (path === '/submit' || path === '/submit-photo') {
    return { route: 'public', page: 'submit' };
  }
  if (path === '/about') {
    return { route: 'public', page: 'about' };
  }
  return { route: 'public', page: 'home' };
}

function getPathForPublicPage(page: PublicPage): string {
  switch (page) {
    case 'home':
      return '/';
    case 'featured-uploads':
      return '/featured-uploads';
    case 'highlights':
      return '/highlights';
    case 'adopted-resolutions':
      return '/adopted-resolutions';
    case 'deliberation-resolutions':
      return '/deliberation-resolutions';
    case 'program-kit':
      return '/program-kit';
    case 'submit':
      return '/submit';
    case 'about':
      return '/about';
  }
}

export default function App() {
  const initial = parseLocation();
  const [route, setRoute] = useState<'public' | 'secretariat'>(initial.route);
  const [publicPage, setPublicPage] = useState<PublicPage>(initial.page);
  // Auth token stored strictly in React memory (never localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);

  useEffect(() => {
    const onPopState = () => {
      const next = parseLocation();
      setRoute(next.route);
      setPublicPage(next.page);
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateToSecretariat = useCallback(() => {
    if (window.location.pathname !== '/secretariat') {
      window.history.pushState({}, '', '/secretariat');
    }
    setRoute('secretariat');
    window.scrollTo({ top: 0 });
  }, []);

  const navigatePublicPage = useCallback((page: PublicPage) => {
    const nextPath = getPathForPublicPage(page);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setRoute('public');
    setPublicPage(page);
    window.scrollTo({ top: 0 });
  }, []);

  const handleLogout = useCallback(() => {
    const current = authToken;
    setAuthToken(null);
    if (current) {
      void adminApi.logout(current).catch(() => {});
    }
  }, [authToken]);

  if (route === 'secretariat') {
    if (!authToken) {
      return (
        <SecretariatLogin
          onSuccess={(token) => setAuthToken(token)}
          onBackToSite={() => navigatePublicPage('home')}
        />
      );
    }

    return (
      <SecretariatDashboard
        token={authToken}
        onTokenUpdate={(newToken) => setAuthToken(newToken)}
        onLogout={handleLogout}
        onViewPublicSite={() => navigatePublicPage('home')}
      />
    );
  }

  return (
    <PublicPortal
      activePage={publicPage}
      onNavigatePage={navigatePublicPage}
      onOpenSecretariat={navigateToSecretariat}
    />
  );
}
