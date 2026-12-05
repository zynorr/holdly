import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DemoActionButton } from '../components/holdly/DemoActionButton';
import { Card, CardContent, CardDescription, CardHeader } from '../components/ui/card';
import { Input } from '../components/ui/input';

export function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('wanjiku@kamau.design');
  const [name, setName] = useState('Wanjiku Kamau');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!email.trim() || !name.trim()) {
      setError('Enter both creator name and email to open the preview workspace.');
      return;
    }
    setError(null);
    // TODO(integration): Replace static mock sign-in with Auth.js magic link / session after Gate 0.
    navigate('/dashboard', { state: { signedInCreator: name.trim(), signedInEmail: email.trim() } });
  };

  return (
    <div className="max-w-md mx-auto px-4 sm:px-6 py-12 md:py-16">
      <Card className="border-[#111111]">
        <CardHeader className="border-b border-[#DCDCD8]">
          <p className="text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#6D28D9]">
            [UI preview — static mock sign-in]
          </p>
          <h1 className="font-condensed uppercase text-4xl text-[#111111] mt-1">
            Demo creator sign-in
          </h1>
          <CardDescription>
            Preview the creator dashboard as a fictional Nairobi creator. No account or session is
            created.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-6">
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="login-name" className="block text-sm font-medium text-[#111111]">
                Creator name
              </label>
              <Input
                id="login-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="login-email" className="block text-sm font-medium text-[#111111]">
                Creator email
              </label>
              <Input
                id="login-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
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
                demoHint="UI preview — opens dashboard with local mock data"
              >
                Continue as Wanjiku Kamau (demo)
              </DemoActionButton>

              <Link
                to="/"
                className="text-center text-xs font-mono-tabular text-[#535353] hover:text-[#111111] underline-offset-4 hover:underline"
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
