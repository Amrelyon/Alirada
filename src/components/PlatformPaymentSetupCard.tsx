import React, { useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  CreditCard,
  Globe,
  Layers,
  Lock,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Zap,
} from 'lucide-react';

interface PlatformPaymentSetupCardProps {
  onOpenBuilder?: () => void;
  onTestPublic?: () => void;
}

const TRIGGER_LISTENER_SNIPPET = `<script>
window.addEventListener('message', function (event) {
  if (!event.data || event.data.type !== 'ALIRADA_WIDGET_TRIGGER') return;
  var p = event.data.payload;
  // p = { tx_id, service_type, client_uid, target_uid, points, trigger_mode, redirect_url, client_info }
  // 1) Record p.tx_id & p.client_uid -> p.target_uid in your platform backend
  // 2) Execute fulfillment using p.client_info (e.g. unlock access, create order, redirect)
  if (p.redirect_url) window.location.href = p.redirect_url;
});
</script>`;

export const PlatformPaymentSetupCard: React.FC<PlatformPaymentSetupCardProps> = ({
  onOpenBuilder,
  onTestPublic,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(TRIGGER_LISTENER_SNIPPET).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <section className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-6 text-xs">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#B88B1E] dark:text-[#D4AF37]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>External Website &amp; Merchant Integration Handbook</span>
          </div>
          <h2 className="font-cinzel text-lg sm:text-xl font-bold text-stone-900 dark:text-stone-100">
            Alirada Platform Payment Setup (Additional or Main Method)
          </h2>
          <p className="text-stone-500 dark:text-stone-400 max-w-3xl leading-relaxed">
            Clear step-by-step setup for platform owners, merchants (Target UIDs), and payers (Client UIDs) to integrate Alirada as either an <strong>Additional Payment Option</strong> alongside cards/cash or as your <strong>Main Payment Method</strong>—complete with General Widget Services, External Triggers, and full UID ledger accountability.
          </p>
        </div>

        {(onOpenBuilder || onTestPublic) && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onTestPublic && (
              <button
                type="button"
                onClick={onTestPublic}
                className="px-3.5 py-2 rounded-lg border border-[#B88B1E]/60 text-[#B88B1E] dark:text-[#D4AF37] font-semibold"
              >
                Test Public Widget
              </button>
            )}
            {onOpenBuilder && (
              <button
                type="button"
                onClick={onOpenBuilder}
                className="px-3.5 py-2 rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold"
              >
                Open Widget &amp; Business Setup
              </button>
            )}
          </div>
        )}
      </div>

      {/* Additional vs Main Payment Method */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-2.5">
          <p className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
            Option A: Add Alirada as an Additional Payment Method
          </p>
          <p className="text-[11px] text-stone-500 dark:text-stone-400">
            Keep Stripe, PayPal, local cards, or Cash-on-Delivery and offer &ldquo;Pay with Alirada&rdquo; beside them.
          </p>
          <ol className="space-y-1.5 text-[11px] text-stone-700 dark:text-stone-300 leading-relaxed list-decimal ps-4">
            <li>
              Add a <strong>&ldquo;Pay with Alirada Points&rdquo;</strong> option or tab in your external website&apos;s checkout selector.
            </li>
            <li>
              Render the Alirada Widget iframe (<code className="font-mono-tabular">?gpw=...&amp;embed=1</code>) inside that tab/modal—or issue a per-order C2P reference (<code className="font-mono-tabular">?pay_ref=C2P-...</code>) when the customer picks Alirada.
            </li>
            <li>
              In <strong>My Business Setup</strong> (Target UID) or C2P settings, attach an <strong>External Trigger</strong> (Redirect URL, Webhook/Notification, or Order Creation Sync) and mark any external Order ID / Username field as <strong>Mandatory for Client</strong>.
            </li>
            <li>
              When your page receives <code className="font-mono-tabular">ALIRADA_WIDGET_TRIGGER</code> (or <code className="font-mono-tabular">ALIRADA_C2P_SETTLED</code>), mark that external order paid while Alirada simultaneously records full UID receipts.
            </li>
          </ol>
        </div>

        <div className="p-4 rounded-xl bg-stone-50 dark:bg-[#0B0D10] border border-[#B88B1E]/40 dark:border-[#D4AF37]/40 space-y-2.5">
          <p className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            Option B: Make Alirada Your Main (Primary) Payment Method
          </p>
          <p className="text-[11px] text-stone-500 dark:text-stone-400">
            Run 100% of checkout, marketplace orders, service logs, or subscriptions through Alirada UID accounts.
          </p>
          <ol className="space-y-1.5 text-[11px] text-stone-700 dark:text-stone-300 leading-relaxed list-decimal ps-4">
            <li>
              Create a <strong>Platform Widget (<code className="font-mono-tabular">GPW-...</code>)</strong> in <strong>Payments &amp; Swap → Quick-Pay Widget</strong> and select all payment services your platform supports.
            </li>
            <li>
              Add your exact website checkout URL(s) to <strong>Used Platform Links</strong> (and optional per-service URL locks) so the widget only runs on your authorized pages.
            </li>
            <li>
              If you run a <strong>multi-seller platform</strong>, keep <em>Public Multi-Business</em> enabled so each seller configures their own <strong>Target UID Business Setup</strong> &amp; triggers; if <strong>single-owner</strong>, lock the widget to your own UID.
            </li>
            <li>
              Embed the widget directly on your main payment step. Customers log into Alirada, enter their <strong>Client UID</strong> + <strong>Target UID</strong>, fill required trigger info, and settle straight into Alirada&apos;s accountable ledger.
            </li>
          </ol>
        </div>
      </div>

      {/* All 4 Kinds of Setup Side-by-Side */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
          <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
            All 4 Alirada Setup Types (Choose the One That Matches Your Platform)
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-[#B88B1E] dark:text-[#D4AF37]" />
                1. Universal Public
              </span>
              <span className="font-mono-tabular text-[10px] px-1.5 py-0.5 rounded bg-stone-200 dark:bg-stone-800">
                ?gpw=PUBLIC
              </span>
            </div>
            <p className="text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed">
              <strong>Who configures:</strong> Nobody required. Any platform can embed it immediately.
            </p>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed">
              <strong>Client flow:</strong> Logs in → enters Client UID &amp; any Target UID → pays via any of Alirada&apos;s 8 services.
            </p>
          </div>

          <div className="p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-[#B88B1E] dark:text-[#D4AF37]" />
                2. Platform Multi-Business
              </span>
              <span className="font-mono-tabular text-[10px] px-1.5 py-0.5 rounded bg-stone-200 dark:bg-stone-800">
                GPW-... (Public)
              </span>
            </div>
            <p className="text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed">
              <strong>Who configures:</strong> Platform Owner embeds once &amp; locks URLs; <em>many sellers</em> configure their own Target UID in <strong>My Business Setup</strong>.
            </p>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed">
              <strong>Client flow:</strong> Enters Client UID + Seller Target UID → sees seller&apos;s locked services, triggers &amp; required fields.
            </p>
          </div>

          <div className="p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#B88B1E] dark:text-[#D4AF37]" />
                3. Single-Owner Locked
              </span>
              <span className="font-mono-tabular text-[10px] px-1.5 py-0.5 rounded bg-stone-200 dark:bg-stone-800">
                GPW-... (Locked)
              </span>
            </div>
            <p className="text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed">
              <strong>Who configures:</strong> One business/site locks the widget strictly to its own Target UID, platform URLs, services &amp; trigger.
            </p>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed">
              <strong>Client flow:</strong> Logs in → confirms Target UID (pre-locked) → enters Client UID &amp; required info → pays.
            </p>
          </div>

          <div className="p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-[#B88B1E] dark:text-[#D4AF37]" />
                4. Fixed Order C2P API
              </span>
              <span className="font-mono-tabular text-[10px] px-1.5 py-0.5 rounded bg-stone-200 dark:bg-stone-800">
                ?pay_ref=C2P-...
              </span>
            </div>
            <p className="text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed">
              <strong>Who configures:</strong> Store generates a single-order C2P invoice with fixed amount (<code className="font-mono-tabular">point_cost</code>) &amp; description.
            </p>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed">
              <strong>Client flow:</strong> Opens checkout link or <code className="font-mono-tabular">AliradaC2P</code> modal → verifies exact total → confirms.
            </p>
          </div>
        </div>
      </div>

      {/* External Trigger + Client Info + Alirada Account Accountability */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 p-4 rounded-xl bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-3">
          <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
            Step-by-Step Trigger Configuration &amp; Full UID Accountability
          </h3>
          <div className="space-y-2 text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed">
            <p>
              <strong>1. Configure General Widget Services:</strong> Select only the payment modes you want accepted (<em>Service Log</em>, <em>Requested Servant</em>, <em>Marketplace Order</em>, <em>Project Investment</em>, <em>P2P Transfer</em>, <em>C2P Checkout</em>, <em>Batch Payment</em>, <em>Point Exchange</em>).
            </p>
            <p>
              <strong>2. Configure Optional External Trigger (Target UID):</strong> Choose what happens immediately after payment clears—<em>Redirect URL</em>, <em>Webhook / Notification</em>, <em>Unlock Content / Access Grant</em>, <em>External Order Creation Sync</em>, or <em>Manual Verification</em>. Leave &ldquo;None&rdquo; if you only need Alirada ledger accounting.
            </p>
            <p>
              <strong>3. Set Optional vs. Mandatory Client Info Fields:</strong> If your external trigger needs data from the payer (e.g. <em>External Order #, Account Username, Delivery Email, Shipping Note</em>), add those fields in <strong>My Business Setup</strong>. Toggle <strong>Mandatory for Client</strong> when the trigger requires them—the widget blocks submission until the Client UID fills them.
            </p>
            <p>
              <strong>4. Automatic Accountability Under Both UIDs:</strong> Every completed widget payment posts atomically into both the <strong>Client UID</strong> and <strong>Target UID</strong> accounts in Alirada (including Service Logs, Marketplace Escrowed Orders + Delivery Confirmation, Project Equity, P2P Confirmation Codes, Point Exchange Escrow, Fee Pool accounting, and the unified UID Transaction Ledger).
            </p>
          </div>

          <div className="flex items-start gap-2 pt-1 text-[11px] text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Zero confusion for end users: Clients never guess which service or field a business expects—entering the Target UID automatically displays that business&apos;s exact accepted services and trigger inputs.
            </span>
          </div>
        </div>

        <div className="lg:col-span-5 p-4 rounded-xl bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
              <Code2 className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
              External Website Trigger Listener
            </p>
            <button
              type="button"
              onClick={handleCopy}
              className="px-2.5 py-1 rounded border border-stone-300 dark:border-stone-700 text-[11px] font-medium inline-flex items-center gap-1 hover:border-[#B88B1E] dark:hover:border-[#D4AF37]"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
              {copied ? 'Copied' : 'Copy Code'}
            </button>
          </div>
          <p className="text-[11px] text-stone-500 dark:text-stone-400">
            Paste this script on your external site checkout page to execute your fulfillment trigger automatically after Alirada payment confirmation:
          </p>
          <pre className="p-3 rounded-lg bg-stone-900 text-stone-100 text-[10px] font-mono-tabular overflow-x-auto leading-relaxed">
            {TRIGGER_LISTENER_SNIPPET}
          </pre>
        </div>
      </div>
    </section>
  );
};
