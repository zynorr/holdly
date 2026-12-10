import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { DemoActionButton } from '../components/holdly/DemoActionButton';
import { registerCreator } from '../lib/api';
import { safeNextPath } from '../lib/nextPath';

export function SignupPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNextPath(params.get('next'));

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [apiUnavailable, setApiUnavailable] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!email.trim()) {
      setError('Enter an email address.');
      return;
    }
    if (password.length < 8) {
      setError('Use a password of at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('The two passwords do not match.');
      return;
    }

    setError(null);
    setApiUnavailable(false);
    setIsSubmitting(true);
    try {
      await registerCreator({
        email: email.trim(),
        password,
        displayName: displayName.trim() || undefined,
      });
      navigate(next, { replace: true });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : '';
      if (!message || message.includes('Failed to fetch') || message.includes('NetworkError')) {
        setApiUnavailable(true);
        setError('The API is not reachable, so an account cannot be created right now.');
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
            Create an account
          </h1>
          <CardDescription>
            Accounts are stored in PostgreSQL. You are signed in automatically, and every deal you
            create is scoped to this account.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-6">
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="signup-name" className="block text-sm font-medium text-[#14100E]">
                Display name <span className="text-[#8A7F76] font-normal">(optional)</span>
              </label>
              <Input
                id="signup-name"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                autoComplete="name"
                maxLength={80}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="signup-email" className="block text-sm font-medium text-[#14100E]">
                Email
              </label>
              <Input
                id="signup-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="username"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="signup-password" className="block text-sm font-medium text-[#14100E]">
                Password
              </label>
              <Input
                id="signup-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
                minLength={8}
              />
              <p className="text-xs text-[#8A7F76]">At least 8 characters.</p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="signup-confirm" className="block text-sm font-medium text-[#14100E]">
                Confirm password
              </label>
              <Input
                id="signup-confirm"
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                autoComplete="new-password"
                minLength={8}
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
                disabled={isSubmitting || apiUnavailable}
                demoHint="Creates a real testnet creator account — no payment is created"
              >
                {isSubmitting ? 'Creating account…' : 'Create account'}
              </DemoActionButton>

              <Link
                to={`/login?next=${encodeURIComponent(next)}`}
                className="text-center text-xs font-mono-tabular text-[#574E47] hover:text-[#14100E] underline-offset-4 hover:underline"
              >
                Already have an account? Sign in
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
