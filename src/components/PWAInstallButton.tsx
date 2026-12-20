import { useState } from 'react';
import { Check, Copy, Download, PlusSquare, Share, X } from 'lucide-react';
import type { InterfaceLanguage } from '../core/types';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  lang: InterfaceLanguage;
  variant?: 'compact' | 'sidebar';
}

export function PWAInstallButton({ lang, variant = 'compact' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isIOSSafari, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  if (isInstalled || (!isInstallable && !isIOS)) {
    return null;
  }

  const isFa = lang === 'fa';
  const label = isInstallable
    ? isFa
      ? 'نصب اپلیکیشن'
      : 'Install App'
    : isFa
    ? 'نصب روی آیفون'
    : 'Install on iOS';
  const shortLabel = isFa ? 'نصب' : 'Install';

  const buttonClass =
    variant === 'sidebar'
      ? 'w-full min-h-[42px] flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 hover:from-sky-400 hover:to-indigo-400 text-white text-xs font-semibold shadow-md shadow-sky-500/20 transition-all'
      : 'min-h-[40px] flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-700 dark:text-sky-200 text-xs font-semibold transition-colors whitespace-nowrap';

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const handleClick = () => {
    if (isInstallable) {
      void install();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      <button type="button" onClick={handleClick} aria-label={label} className={buttonClass}>
        <Download className="w-4 h-4 shrink-0" />
        {variant === 'compact' ? (
          <>
            <span className="sm:hidden">{shortLabel}</span>
            <span className="hidden sm:inline">{label}</span>
          </>
        ) : (
          <span>{label}</span>
        )}
      </button>

      {showIOSGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/70 backdrop-blur-sm app-safe-modal-pad"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-sm mt-auto sm:my-auto app-safe-modal-max-h rounded-3xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-white/10 p-6 shadow-2xl space-y-4 text-slate-900 dark:text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src={`${import.meta.env.BASE_URL}apple-touch-icon.png`}
                  alt="LuminaLex"
                  className="w-11 h-11 rounded-2xl shadow-md"
                />
                <div>
                  <h3 id="ios-install-title" className="font-display text-base font-bold">
                    {isFa ? 'نصب روی آیفون و آیپد' : 'Install on iPhone / iPad'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isFa ? 'بدون انقضا و قابل استفاده کاملاً آفلاین' : 'Offline-ready, no expiration'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label={isFa ? 'بستن' : 'Close'}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!isIOSSafari && (
              <div className="rounded-2xl bg-amber-500/12 border border-amber-500/30 p-3 text-xs text-amber-800 dark:text-amber-200 space-y-2">
                <p>
                  {isFa
                    ? 'برای نصب روی صفحه اصلی آیفون، این صفحه را باید در مرورگر Safari باز کنید.'
                    : 'To install on your Home Screen, open this page in Safari first.'}
                </p>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 font-semibold"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>
                    {copied
                      ? isFa
                        ? 'لینک کپی شد'
                        : 'Link copied'
                      : isFa
                      ? 'کپی لینک برای Safari'
                      : 'Copy link for Safari'}
                  </span>
                </button>
              </div>
            )}

            <ol className="space-y-3 text-sm text-slate-700 dark:text-slate-200">
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-300 flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                  1
                </span>
                <span className="leading-relaxed">
                  {isFa ? (
                    <>
                      در نوار پایین <strong>Safari</strong> روی دکمه{' '}
                      <Share className="inline w-4 h-4 text-sky-500 mx-0.5 -mt-0.5" />{' '}
                      <strong>Share</strong> بزنید.
                    </>
                  ) : (
                    <>
                      Tap the <Share className="inline w-4 h-4 text-sky-500 mx-0.5 -mt-0.5" />{' '}
                      <strong>Share</strong> button in the Safari toolbar.
                    </>
                  )}
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-300 flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                  2
                </span>
                <span className="leading-relaxed">
                  {isFa ? (
                    <>
                      به پایین اسکرول کنید و{' '}
                      <PlusSquare className="inline w-4 h-4 text-sky-500 mx-0.5 -mt-0.5" />{' '}
                      <strong className="whitespace-nowrap">
                        <bdi dir="ltr">Add to Home Screen</bdi>
                      </strong>{' '}
                      را انتخاب کنید.
                    </>
                  ) : (
                    <>
                      Scroll down and tap{' '}
                      <PlusSquare className="inline w-4 h-4 text-sky-500 mx-0.5 -mt-0.5" />{' '}
                      <strong>Add to Home Screen</strong>.
                    </>
                  )}
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-300 flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                  3
                </span>
                <span className="leading-relaxed">
                  {isFa ? (
                    <>
                      بالا سمت راست روی <strong>Add</strong> بزنید تا آیکون LuminaLex اضافه شود.
                    </>
                  ) : (
                    <>
                      Tap <strong>Add</strong> in the top-right corner to place LuminaLex on your Home Screen.
                    </>
                  )}
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-slate-100 dark:bg-white/[0.08] hover:bg-slate-200 dark:hover:bg-white/[0.14] text-sm font-semibold text-slate-800 dark:text-white transition-colors"
            >
              {isFa ? 'متوجه شدم' : 'Got it'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
