import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { getCreatorSession } from '../../lib/api';

type GuardState = 'checking' | 'authenticated' | 'anonymous' | 'unavailable';

/**
 * Client-side gate for creator workspace routes. The API enforces ownership on
 * every mutation, so this is navigation UX: an anonymous visitor is sent to
 * sign-in with a `next` destination instead of seeing an unusable page.
 *
 * When the API is not configured (fixture-only preview) the guard lets the page
 * render so reviewers can still explore the UI without a database.
 */
export function RequireCreatorSession({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [state, setState] = useState<GuardState>('checking');

  useEffect(() => {
    let active = true;
    getCreatorSession()
      .then((session) => {
        if (active) setState(session ? 'authenticated' : 'anonymous');
      })
      .catch(() => {
        if (active) setState('unavailable');
      });
    return () => {
      active = false;
    };
  }, []);

  if (state === 'checking') {
    return (
      <div className="max-w-md mx-auto px-4 sm:px-6 py-16 text-center">
        <p className="text-sm text-[#574E47]">Checking your creator session…</p>
      </div>
    );
  }

  if (state === 'anonymous') {
    const next = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />;
  }

  return (
    <>
      {state === 'unavailable' ? (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-4">
          <p className="rounded-xl border border-[#E7C98B] bg-[#FFF6E0] px-4 py-2 text-xs text-[#7A4A0B]">
            API unreachable — showing the local fixture workspace. Live deals require a signed-in
            creator.
          </p>
        </div>
      ) : null}
      {children}
    </>
  );
}
