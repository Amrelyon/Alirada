import React from 'react';
import { Building2, Code2, Globe, ShieldCheck, UserCheck, Zap } from 'lucide-react';

interface WidgetGuideCardProps {
  onOpenBuilder?: () => void;
  onTestPublic?: () => void;
  compact?: boolean;
}

export const WidgetGuideCard: React.FC<WidgetGuideCardProps> = ({
  onOpenBuilder,
  onTestPublic,
  compact = false,
}) => {
  return (
    <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-4 text-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-200 dark:border-stone-800 pb-3">
        <div>
          <h3 className="text-sm sm:text-base font-semibold text-stone-900 dark:text-stone-100">
            Alirada General Quick-Pay Widget Guide
          </h3>
          <p className="text-[11px] text-stone-500 dark:text-stone-400">
            Two-tier public embed architecture: Platform Owners embed once, multiple Target UIDs configure their own services & optional triggers, and clients enter their UID + Target UID to pay.
          </p>
        </div>
        {(onOpenBuilder || onTestPublic) && (
          <div className="flex items-center gap-2 shrink-0">
            {onTestPublic && (
              <button
                type="button"
                onClick={onTestPublic}
                className="px-3 py-1.5 rounded-lg border border-[#B88B1E]/50 text-[#B88B1E] dark:text-[#D4AF37] font-semibold whitespace-nowrap"
              >
                Preview Public Widget
              </button>
            )}
            {onOpenBuilder && (
              <button
                type="button"
                onClick={onOpenBuilder}
                className="px-3 py-1.5 rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold whitespace-nowrap"
              >
                Open Widget Builder
              </button>
            )}
          </div>
        )}
      </div>

      {/* 3-Role Step-by-Step Flow */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-1.5">
          <p className="font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
            <Globe className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37] shrink-0" />
            1. Platform Owner (Embed & Lock)
          </p>
          <ul className="space-y-1 text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed">
            <li>· Open <strong>Payments &amp; Swap → Quick-Pay Widget → Platform Widget</strong>.</li>
            <li>· Keep <strong>Public General Widget (Multi-Business)</strong> active so any Target UID can use it, or lock it to your UID only.</li>
            <li>· Select allowed payment services and add every <strong>Used Platform Link</strong> (URL) where the widget is embedded (plus optional per-service URL locks).</li>
            <li>· Copy the <strong>HTML Iframe</strong>, <strong>JS SDK</strong>, or use the universal <code className="font-mono-tabular">?gpw=PUBLIC&amp;embed=1</code> link.</li>
          </ul>
        </div>

        <div className="p-3.5 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-1.5">
          <p className="font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
            <Building2 className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37] shrink-0" />
            2. Target UID Business Setup
          </p>
          <ul className="space-y-1 text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed">
            <li>· Any user opens <strong>My Business Setup</strong> and picks a public platform widget (or <code className="font-mono-tabular">*</code> for all public widgets) + optional platform link.</li>
            <li>· Select which of the 8 Alirada payment services their business accepts.</li>
            <li>· <strong>Optional External Trigger:</strong> Configure Redirect URL, Webhook/Notification, Access Grant, Order Creation Sync, or Manual Verification.</li>
            <li>· <strong>Optional Client Info Needed:</strong> Add fields needed to execute the trigger; fields marked <strong>Mandatory for Client</strong> become required for payers.</li>
          </ul>
        </div>

        <div className="p-3.5 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-1.5">
          <p className="font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
            <UserCheck className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37] shrink-0" />
            3. Client UID Login &amp; Quick Pay
          </p>
          <ul className="space-y-1 text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed">
            <li>· Client signs in with their verified Alirada account inside the widget.</li>
            <li>· Client enters <strong>Your UID</strong> and the <strong>Target UID</strong> (or clicks a configured business chip).</li>
            <li>· The widget loads that Target UID&apos;s accepted services, optional/mandatory trigger fields, and records every payment and confirmation straight into Alirada&apos;s main ledger.</li>
            <li>· On completion, any configured external trigger fires with the client&apos;s submitted info.</li>
          </ul>
        </div>
      </div>

      {!compact && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-1">
          <div className="p-3.5 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-1.5">
            <p className="font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-[#B88B1E] dark:text-[#D4AF37]" />
              Supported Payment Services &amp; Confirmations
            </p>
            <p className="text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed">
              Service Log · Requested Servant · Marketplace Order · Project Investment · P2P Transfer &amp; Code Confirm · C2P Checkout · Batch Payment (Fixed Pts or % + Saved Batches) · Point Exchange (Escrow Lock &amp; Cash Proof) · Order Delivery &amp; P2P Confirmations.
            </p>
          </div>

          <div className="p-3.5 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-1.5">
            <p className="font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
              <Code2 className="w-3.5 h-3.5 text-[#B88B1E] dark:text-[#D4AF37]" />
              External Platform Events &amp; Security Rules
            </p>
            <p className="text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed">
              Host pages receive <code className="font-mono-tabular">ALIRADA_WIDGET_READY</code>,{' '}
              <code className="font-mono-tabular">ALIRADA_WIDGET_TX_RECORDED</code>, and{' '}
              <code className="font-mono-tabular">ALIRADA_WIDGET_TRIGGER</code> (including{' '}
              <code className="font-mono-tabular">client_info</code> &amp; <code className="font-mono-tabular">redirect_url</code>). Execution on unlisted external URLs is automatically blocked when platform links are locked.
            </p>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 text-[11px] text-stone-500 dark:text-stone-400">
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
        <span>
          Zero duplicate records: every transaction, fee, escrow, and confirmation uses Alirada&apos;s unified UID ledger and live notifications.
        </span>
      </div>
    </div>
  );
};
