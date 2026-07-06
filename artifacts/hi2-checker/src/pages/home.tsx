import React, { useState, useRef } from 'react';
import ReCAPTCHA from 'react-google-recaptcha';
import { useCheckEmail, useGetDomains } from '@workspace/api-client-react';
import type { EmailCheckResultStatus } from '@workspace/api-client-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  AlertOctagon,
  Search,
  AtSign,
  History,
  ExternalLink,
} from 'lucide-react';
import { cn } from '@/lib/utils';

// hi2.in's own reCAPTCHA v2 site key
const HI2_RECAPTCHA_KEY = '6LfEUPkgAAAAAKTgbMoewQkWBEQhO2VPL4QviKct';

type HistoryItem = {
  id: string;
  prefix: string;
  domain: string | null;
  email: string | null;
  status: EmailCheckResultStatus;
  message: string | null;
  timestamp: number;
};

const StatusIcon = ({
  status,
  className,
}: {
  status: EmailCheckResultStatus;
  className?: string;
}) => {
  switch (status) {
    case 'available':  return <CheckCircle2 className={cn('text-emerald-500', className)} />;
    case 'taken':      return <XCircle      className={cn('text-rose-500',    className)} />;
    case 'unverifiable': return <AlertTriangle className={cn('text-amber-500', className)} />;
    case 'rate_limited': return <Clock        className={cn('text-blue-500',  className)} />;
    case 'error':      return <AlertOctagon  className={cn('text-red-500',    className)} />;
    default:           return null;
  }
};

const statusColor = (s: EmailCheckResultStatus) => {
  switch (s) {
    case 'available':   return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';
    case 'taken':       return 'bg-rose-500/10 text-rose-500 border-rose-500/20';
    case 'unverifiable':return 'bg-amber-500/10 text-amber-500 border-amber-500/20';
    case 'rate_limited':return 'bg-blue-500/10 text-blue-500 border-blue-500/20';
    case 'error':       return 'bg-red-500/10 text-red-500 border-red-500/20';
    default:            return 'bg-muted text-muted-foreground border-border';
  }
};

const statusLabel = (s: EmailCheckResultStatus) => s.replace('_', ' ');

export default function Home() {
  const [prefix, setPrefix]       = useState('');
  const [domain, setDomain]       = useState<string>('random');
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [history, setHistory]     = useState<HistoryItem[]>([]);
  const [currentResult, setCurrentResult] = useState<HistoryItem | null>(null);
  const captchaRef = useRef<ReCAPTCHA>(null);

  const { data: domainsData } = useGetDomains();
  const checkEmail = useCheckEmail();

  const handleCheck = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = prefix.trim();
    if (!trimmed || !captchaToken) return;

    const inputDomain = domain === 'random' ? undefined : domain;

    checkEmail.mutate(
      { data: { prefix: trimmed, domain: inputDomain, recaptchaToken: captchaToken } },
      {
        onSuccess: (result) => {
          const isDefinitive = result.status === 'available' || result.status === 'taken';
          const resolvedDomain =
            result.domain || (isDefinitive && domain !== 'random' ? domain : null);
          const resolvedEmail =
            result.email ||
            (isDefinitive && resolvedDomain ? `${result.prefix}@${resolvedDomain}` : null);

          const item: HistoryItem = {
            id: crypto.randomUUID(),
            prefix: result.prefix,
            domain: resolvedDomain,
            email: resolvedEmail,
            status: result.status,
            message: result.message || null,
            timestamp: Date.now(),
          };
          setCurrentResult(item);
          setHistory((prev) => [item, ...prev].slice(0, 20));
        },
        onError: (err) => {
          const item: HistoryItem = {
            id: crypto.randomUUID(),
            prefix: trimmed,
            domain: domain !== 'random' ? domain : null,
            email: null,
            status: 'error',
            message: err instanceof Error ? err.message : 'Network error — please try again.',
            timestamp: Date.now(),
          };
          setCurrentResult(item);
          setHistory((prev) => [item, ...prev].slice(0, 20));
        },
        onSettled: () => {
          // Always reset CAPTCHA after each check — tokens are single-use
          captchaRef.current?.reset();
          setCaptchaToken(null);
        },
      }
    );
  };

  const displayEmail = (item: HistoryItem) =>
    item.email || (item.domain ? `${item.prefix}@${item.domain}` : item.prefix);

  const canSubmit = !!prefix.trim() && !!captchaToken && !checkEmail.isPending;

  return (
    <div className="min-h-[100dvh] w-full flex flex-col items-center pt-16 px-4 sm:px-6 md:pt-24 pb-16 bg-background relative overflow-hidden">
      {/* Ambient glow */}
      <div className="absolute inset-0 pointer-events-none flex items-start justify-center overflow-hidden">
        <div className="w-[700px] h-[400px] bg-primary/5 rounded-full blur-3xl opacity-25 -top-32 relative" />
      </div>

      <div className="w-full max-w-xl z-10 space-y-5">
        {/* Header */}
        <div className="space-y-1 text-center">
          <div className="inline-flex items-center justify-center p-3 rounded-2xl bg-muted/50 border border-border/50 mb-2">
            <AtSign className="w-6 h-6 text-primary" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">hi2.in Checker</h1>
          <p className="text-sm text-muted-foreground">
            Check if an email address is available on hi2.in
          </p>
        </div>

        {/* Form card */}
        <div className="bg-card border border-border rounded-xl p-5 shadow-xl shadow-black/20 space-y-4">

          {/* Input row */}
          <form onSubmit={handleCheck} className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1 flex rounded-lg bg-input/40 border border-border focus-within:ring-1 focus-within:ring-ring focus-within:border-ring transition-all overflow-hidden">
              <Input
                value={prefix}
                onChange={(e) => setPrefix(e.target.value)}
                placeholder="username"
                className="border-0 bg-transparent shadow-none focus-visible:ring-0 font-mono h-11 px-3 placeholder:text-muted-foreground/40 flex-1 min-w-0"
                autoFocus
                autoComplete="off"
                spellCheck={false}
              />
              <div className="w-px bg-border/50 my-2" />
              <Select value={domain} onValueChange={setDomain}>
                <SelectTrigger className="border-0 bg-transparent shadow-none focus:ring-0 h-11 font-mono text-sm w-[140px] shrink-0 rounded-none">
                  <SelectValue placeholder="@domain" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="random">@random</SelectItem>
                  {domainsData?.domains?.map((d) => (
                    <SelectItem key={d} value={d}>@{d}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              type="submit"
              disabled={!canSubmit}
              className="h-11 sm:w-[110px] font-medium shrink-0"
            >
              {checkEmail.isPending ? (
                <div className="flex items-center gap-2">
                  <div className="w-3.5 h-3.5 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                  <span>Checking</span>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Search className="w-4 h-4" />
                  <span>Check</span>
                </div>
              )}
            </Button>
          </form>

          {/* reCAPTCHA — uses hi2.in's site key; token forwarded to their API */}
          <div className="flex flex-col items-center gap-1">
            <ReCAPTCHA
              ref={captchaRef}
              sitekey={HI2_RECAPTCHA_KEY}
              theme="dark"
              onChange={(token) => setCaptchaToken(token)}
              onExpired={() => setCaptchaToken(null)}
              onErrored={() => setCaptchaToken(null)}
            />
            {!captchaToken && (
              <p className="text-xs text-muted-foreground/60 mt-1">
                Complete the CAPTCHA above, then click Check
              </p>
            )}
          </div>

          {/* Result */}
          {currentResult && (
            <div className="animate-in fade-in slide-in-from-bottom-2 duration-300 space-y-2">
              <div className={cn('rounded-lg p-4 border space-y-1', statusColor(currentResult.status))}>
                <div className="flex items-start gap-3">
                  <StatusIcon status={currentResult.status} className="w-5 h-5 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-medium text-foreground break-all">
                        {displayEmail(currentResult)}
                      </span>
                      <Badge
                        variant="outline"
                        className={cn('uppercase text-[10px] font-bold tracking-wider shrink-0', statusColor(currentResult.status))}
                      >
                        {statusLabel(currentResult.status)}
                      </Badge>
                    </div>
                    <p className="text-sm opacity-80">{currentResult.message}</p>
                  </div>
                </div>
              </div>

              {currentResult.status === 'unverifiable' && (
                <a
                  href="https://hi2.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 w-full rounded-lg border border-border bg-muted/30 hover:bg-muted/60 transition-colors py-2.5 px-4 text-sm font-medium text-foreground"
                >
                  <ExternalLink className="w-4 h-4" />
                  Open hi2.in to verify
                </a>
              )}
            </div>
          )}
        </div>

        {/* Session history */}
        {history.length > 0 && (
          <div className="space-y-2 animate-in fade-in duration-500">
            <div className="flex items-center gap-2 text-sm text-muted-foreground px-1">
              <History className="w-3.5 h-3.5" />
              <span className="font-medium">Session history</span>
              <span className="text-xs">({history.length})</span>
            </div>
            <div className="bg-card border border-border rounded-xl overflow-hidden">
              <div className="divide-y divide-border/50">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between px-4 py-3 hover:bg-muted/30 transition-colors gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <StatusIcon status={item.status} className="w-3.5 h-3.5 shrink-0" />
                      <span className="font-mono text-sm break-all text-foreground/85">
                        {displayEmail(item)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge
                        variant="outline"
                        className={cn('text-[9px] uppercase font-bold tracking-wider hidden sm:flex', statusColor(item.status))}
                      >
                        {statusLabel(item.status)}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {new Date(item.timestamp).toLocaleTimeString([], {
                          hour: '2-digit', minute: '2-digit', second: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
