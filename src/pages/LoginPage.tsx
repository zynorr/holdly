import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { DemoActionButton } from '../components/holdly/DemoActionButton';
import { loginCreator } from '../lib/api';
import { safeNextPath } from '../lib/nextPath';

export function LoginPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNextPath(params.get('next'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [apiUnavailable, setApiUnavailable] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!email.trim() || password.length < 8) {
      setError('Enter the creator email and a password of at least 8 characters.');
      return;
    }

    setError(null);
    setApiUnavailable(false);
    setIsSubmitting(true);
    try {
      await loginCreator(email.trim(), password);
      navigate(next, { replace: true });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : '';
      // A network-level failure means the preview has no API; every HTTP
      // response, including 401, keeps the user in the credential flow.
      if (!message || message.includes('Failed to fetch') || message.includes('NetworkError')) {
        setApiUnavailable(true);
        setError('The API is not reachable. Use the local preview workspace below.');
      } else {
        setError(message);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 sm:px-6 py-12 md:py-16">
      <Card>
        <CardHeader className="border-b border-[#DDD7CE]">
          <p className="text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#B33F16] font-semibold">
            Creator access
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#14100E] mt-1">
            Creator sign-in
          </h1>
          <CardDescription>
            Sign in with a creator account to create API deals and submit encrypted deliveries. Sessions
            are stored hashed in PostgreSQL and sent through an httpOnly cookie.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-6">
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="block text-sm font-medium text-[#14100E]">
                Creator email
              </label>
              <Input
                id="login-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="username"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="login-password" className="block text-sm font-medium text-[#14100E]">
                Password
              </label>
              <Input
                id="login-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
              />
            </div>

            {error ? (
              <p role="alert" className="text-xs text-[#DC2626]">
                {error}
              </p>
            ) : null}

            <div className="pt-2 flex flex-col gap-3">
              <DemoActionButton
                type="submit"
                variant="primary"
                size="lg"
                className="w-full"
                wrapperClassName="w-full items-stretch"
                disabled={isSubmitting}
                demoHint="Creates a real testnet creator session — no payment is created"
              >
                {isSubmitting ? 'Signing in…' : 'Sign in'}
              </DemoActionButton>

              {apiUnavailable ? (
                <Link
                  to="/dashboard"
                  className="text-center text-xs font-mono-tabular font-medium text-[#B33F16] hover:underline underline-offset-4"
                >
                  Open local preview workspace (fixtures only)
                </Link>
              ) : null}

              <Link
                to={`/signup?next=${encodeURIComponent(next)}`}
                className="text-center text-xs font-mono-tabular font-medium text-[#B33F16] hover:underline underline-offset-4"
              >
                New here? Create a creator account
              </Link>

              <Link
                to="/"
                className="text-center text-xs font-mono-tabular text-[#574E47] hover:text-[#14100E] underline-offset-4 hover:underline"
              >
                Back to overview
              </Link>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
