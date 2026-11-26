import { useCallback, useEffect, useState } from 'react';
import { PublicPortal } from './components/PublicPortal.tsx';
import { SecretariatDashboard } from './components/SecretariatDashboard.tsx';
import { SecretariatLogin } from './components/SecretariatLogin.tsx';
import { adminApi } from './lib/api.ts';

function isSecretariatPath(): boolean {
  return window.location.pathname.startsWith('/secretariat');
}

export default function App() {
  const [route, setRoute] = useState<'public' | 'secretariat'>(() =>
    isSecretariatPath() ? 'secretariat' : 'public'
  );
  // Auth token stored strictly in React memory (never localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);

  useEffect(() => {
    const onPopState = () => {
      setRoute(isSecretariatPath() ? 'secretariat' : 'public');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateTo = useCallback((target: 'public' | 'secretariat') => {
    const nextPath = target === 'secretariat' ? '/secretariat' : '/';
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setRoute(target);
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
          onBackToSite={() => navigateTo('public')}
        />
      );
    }

    return (
      <SecretariatDashboard
        token={authToken}
        onTokenUpdate={(newToken) => setAuthToken(newToken)}
        onLogout={handleLogout}
        onViewPublicSite={() => navigateTo('public')}
      />
    );
  }

  return <PublicPortal onOpenSecretariat={() => navigateTo('secretariat')} />;
}
