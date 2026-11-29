import React, { useState } from 'react';
import {
  Building2,
  Check,
  Code2,
  Copy,
  ExternalLink,
  Globe,
  Lock,
  PauseCircle,
  Play,
  Plus,
  Save,
  Trash2,
  Unlock,
} from 'lucide-react';
import { useAlirada } from '../context/AliradaContext';
import { encodeGeneralWidgetPreview, normalizePlatformUrlInput } from '../lib/widgetPreview';
import {
  PaymentWidgetConfig,
  PaymentWidgetServiceType,
  TriggerType,
  WidgetRequiredField,
  WidgetTargetBusinessConfig,
} from '../types/alirada';

const CLIENT_INFO_PRESETS: WidgetRequiredField[] = [
  {
    key: 'account_email',
    label: 'Account Email',
    placeholder: 'email@example.com',
    field_type: 'email',
    required: true,
  },
  {
    key: 'platform_username',
    label: 'Platform Username',
    placeholder: '@username on target site',
    field_type: 'text',
    required: true,
  },
  {
    key: 'external_order_id',
    label: 'External Order / Invoice ID',
    placeholder: 'ORD-12345',
    field_type: 'text',
    required: true,
  },
  {
    key: 'phone_contact',
    label: 'Phone / WhatsApp',
    placeholder: '+1234567890',
    field_type: 'text',
    required: false,
  },
  {
    key: 'account_url',
    label: 'Account / Wallet URL',
    placeholder: 'https://...',
    field_type: 'url',
    required: false,
  },
];

const ALL_SERVICE_OPTIONS: { id: PaymentWidgetServiceType; label: string; hint: string }[] = [
  { id: 'service_log', label: 'Service Log', hint: 'Log hours × hardship service for Target UID' },
  { id: 'requested_servant', label: 'Requested Servant', hint: 'Record requested servant score deduction' },
  { id: 'marketplace_order', label: 'Marketplace Order', hint: 'Order Target UID products/services & confirm delivery' },
  { id: 'project_investment', label: 'Project Investment', hint: 'Invest points into Target UID open projects' },
  { id: 'p2p_transfer', label: 'P2P Transfer', hint: 'Send P2P points or confirm incoming P2P code' },
  { id: 'c2p_payment', label: 'C2P Checkout', hint: 'Pay open C2P checkout links issued by Target UID' },
  { id: 'batch_payment', label: 'Batch Payment', hint: 'Send or save multi-UID batch by fixed pts or %' },
  { id: 'point_exchange', label: 'Point Exchange', hint: 'Escrowed cash-for-points swap & proof release' },
];

export const GeneralWidgetBuilder: React.FC = () => {
  const {
    currentProfile,
    isAdmin,
    paymentWidgets,
    widgetTargetConfigs,
    savePaymentWidget,
    deactivatePaymentWidget,
    deletePaymentWidget,
    saveWidgetTargetConfig,
    deactivateWidgetTargetConfig,
    deleteWidgetTargetConfig,
    setActiveGeneralWidgetCode,
    pushToast,
  } = useAlirada();

  // Sub-mode: Platform Owner (add public widget to a site) vs Target UID Business (configure your business for a platform)
  const [builderMode, setBuilderMode] = useState<'platform' | 'business'>('platform');

  // --- Mode 1: Platform Owner Widget State ---
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [title, setTitle] = useState('Public Alirada Quick-Pay Widget');
  const [description, setDescription] = useState(
    'Public platform widget: sign in with Alirada, enter your UID and the Target UID you are paying, and complete any enabled service.'
  );
  const [enabledServices, setEnabledServices] = useState<PaymentWidgetServiceType[]>(
    ALL_SERVICE_OPTIONS.map((s) => s.id)
  );
  const [platformInput, setPlatformInput] = useState('https://');
  const [allowedPlatforms, setAllowedPlatforms] = useState<string[]>([
    'https://partner-platform.com',
  ]);
  const [perServiceMap, setPerServiceMap] = useState<
    Partial<Record<PaymentWidgetServiceType, string[]>>
  >({});
  const [showPerServiceLocks, setShowPerServiceLocks] = useState(false);
  const [targetLockMode, setTargetLockMode] = useState<'flexible' | 'locked_to_owner'>('flexible');
  const [triggerType, setTriggerType] = useState<TriggerType>('None');
  const [triggerPayload, setTriggerPayload] = useState('');
  const [requiredClientFields, setRequiredClientFields] = useState<WidgetRequiredField[]>([]);
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<'text' | 'email' | 'url' | 'number'>('text');
  const [newFieldPlaceholder, setNewFieldPlaceholder] = useState('');
  const [newFieldRequired, setNewFieldRequired] = useState(true);

  const [selectedWidgetId, setSelectedWidgetId] = useState<string | null>(null);
  const [embedTab, setEmbedTab] = useState<'iframe' | 'sdk' | 'url'>('iframe');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // --- Mode 2: Target UID Business Setup State ---
  const [editingBizId, setEditingBizId] = useState<string | undefined>(undefined);
  const [bizWidgetCode, setBizWidgetCode] = useState<string>('*');
  const [bizPlatformUrl, setBizPlatformUrl] = useState('');
  const [bizTitle, setBizTitle] = useState('');
  const [bizDescription, setBizDescription] = useState('');
  const [bizEnabledServices, setBizEnabledServices] = useState<PaymentWidgetServiceType[]>([
    'marketplace_order',
    'p2p_transfer',
    'c2p_payment',
    'service_log',
  ]);
  const [bizTriggerType, setBizTriggerType] = useState<TriggerType>('None');
  const [bizTriggerPayload, setBizTriggerPayload] = useState('');
  const [bizClientFields, setBizClientFields] = useState<WidgetRequiredField[]>([]);
  const [bizNewLabel, setBizNewLabel] = useState('');
  const [bizNewType, setBizNewType] = useState<'text' | 'email' | 'url' | 'number'>('text');
  const [bizNewPlaceholder, setBizNewPlaceholder] = useState('');
  const [bizNewRequired, setBizNewRequired] = useState(true);

  const visibleWidgets = paymentWidgets.filter(
    (w) => isAdmin || w.owner_uid === currentProfile.universal_id
  );
  const publicPlatformWidgets = paymentWidgets.filter(
    (w) => w.status === 'Active' && w.target_lock_mode !== 'locked_to_owner'
  );
  const visibleBizConfigs = widgetTargetConfigs.filter(
    (c) => isAdmin || c.target_uid === currentProfile.universal_id
  );

  const toggleService = (svc: PaymentWidgetServiceType) => {
    setEnabledServices((prev) =>
      prev.includes(svc) ? prev.filter((item) => item !== svc) : [...prev, svc]
    );
  };

  const toggleBizService = (svc: PaymentWidgetServiceType) => {
    setBizEnabledServices((prev) =>
      prev.includes(svc) ? prev.filter((item) => item !== svc) : [...prev, svc]
    );
  };

  const addPlatformUrl = () => {
    const norm = normalizePlatformUrlInput(platformInput);
    if (!norm) {
      pushToast('warning', 'Enter a valid http:// or https:// platform link.');
      return;
    }
    setAllowedPlatforms((prev) => (prev.includes(norm) ? prev : [...prev, norm]));
    setPlatformInput('https://');
  };

  const removePlatformUrl = (url: string) => {
    setAllowedPlatforms((prev) => prev.filter((u) => u !== url));
    setPerServiceMap((prev) => {
      const next: Partial<Record<PaymentWidgetServiceType, string[]>> = {};
      (Object.keys(prev) as PaymentWidgetServiceType[]).forEach((k) => {
        const filtered = (prev[k] || []).filter((u) => u !== url);
        if (filtered.length > 0) next[k] = filtered;
      });
      return next;
    });
  };

  const toggleServicePlatformRestriction = (svc: PaymentWidgetServiceType, url: string) => {
    setPerServiceMap((prev) => {
      const current = prev[svc] || [];
      const nextList = current.includes(url)
        ? current.filter((u) => u !== url)
        : [...current, url];
      return { ...prev, [svc]: nextList };
    });
  };

  const appendFieldToList = (
    list: WidgetRequiredField[],
    setList: React.Dispatch<React.SetStateAction<WidgetRequiredField[]>>,
    field: WidgetRequiredField
  ): boolean => {
    const cleanLabel = field.label.trim();
    if (!cleanLabel) {
      pushToast('warning', 'Enter a label for the needed client information.');
      return false;
    }
    if (list.length >= 15) {
      pushToast('warning', 'Maximum 15 client trigger fields allowed.');
      return false;
    }
    const baseKey =
      (field.key || cleanLabel)
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 40) || `field_${list.length + 1}`;
    if (
      list.some(
        (f) => f.key === baseKey || f.label.toLowerCase() === cleanLabel.toLowerCase()
      )
    ) {
      pushToast('warning', `"${cleanLabel}" is already added.`);
      return false;
    }
    setList((prev) => [
      ...prev,
      {
        key: baseKey,
        label: cleanLabel.slice(0, 80),
        placeholder: (field.placeholder || '').trim().slice(0, 120),
        field_type: field.field_type || 'text',
        required: field.required !== false,
      },
    ]);
    return true;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const saved = await savePaymentWidget({
      id: editingId,
      title,
      description,
      enabled_services: enabledServices,
      allowed_platform_urls: allowedPlatforms,
      service_platform_map: showPerServiceLocks ? perServiceMap : undefined,
      target_lock_mode: targetLockMode,
      trigger_type: triggerType,
      trigger_payload: triggerPayload,
      required_client_fields: requiredClientFields,
    });
    if (saved) {
      setEditingId(undefined);
      setSelectedWidgetId(saved.id);
    }
  };

  const handleSaveBusinessConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const saved = await saveWidgetTargetConfig({
      id: editingBizId,
      widget_code: bizWidgetCode,
      platform_url: bizPlatformUrl,
      business_title: bizTitle,
      description: bizDescription,
      enabled_services: bizEnabledServices,
      trigger_type: bizTriggerType,
      trigger_payload: bizTriggerPayload,
      required_client_fields: bizClientFields,
    });
    if (saved) {
      setEditingBizId(undefined);
    }
  };

  const loadWidgetIntoForm = (w: PaymentWidgetConfig) => {
    setBuilderMode('platform');
    setEditingId(w.id);
    setTitle(w.title);
    setDescription(w.description || '');
    setEnabledServices(w.enabled_services);
    setAllowedPlatforms(w.allowed_platform_urls);
    setPerServiceMap(w.service_platform_map || {});
    setShowPerServiceLocks(
      Boolean(w.service_platform_map && Object.keys(w.service_platform_map).length > 0)
    );
    setTargetLockMode(w.target_lock_mode);
    setTriggerType(w.trigger_type || 'None');
    setTriggerPayload(w.trigger_payload || '');
    setRequiredClientFields(w.required_client_fields || []);
  };

  const loadBizIntoForm = (c: WidgetTargetBusinessConfig) => {
    setBuilderMode('business');
    setEditingBizId(c.id);
    setBizWidgetCode(c.widget_code || '*');
    setBizPlatformUrl(c.platform_url || '');
    setBizTitle(c.business_title || '');
    setBizDescription(c.description || '');
    setBizEnabledServices(c.enabled_services);
    setBizTriggerType(c.trigger_type || 'None');
    setBizTriggerPayload(c.trigger_payload || '');
    setBizClientFields(c.required_client_fields || []);
  };

  const copyText = async (key: string, val: string) => {
    await navigator.clipboard.writeText(val);
    setCopiedKey(key);
    pushToast('success', 'Copied embed code to clipboard.');
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const buildWidgetEmbed = (w: PaymentWidgetConfig) => {
    const gwp = encodeGeneralWidgetPreview({
      widget_code: w.widget_code,
      owner_uid: w.owner_uid,
      title: w.title,
      description: w.description,
      enabled_services: w.enabled_services,
      allowed_platform_urls: w.allowed_platform_urls,
      service_platform_map: w.service_platform_map as Record<string, string[]> | undefined,
      target_lock_mode: w.target_lock_mode,
      trigger_type: w.trigger_type,
      trigger_payload: w.trigger_payload,
      required_client_fields: w.required_client_fields,
    });
    const gwpSuffix = gwp ? `&gwp=${encodeURIComponent(gwp)}` : '';
    const embedSrc = `https://alirada.com/?gpw=${encodeURIComponent(w.widget_code)}&embed=1${gwpSuffix}`;
    const localPreviewUrl = `${window.location.origin}/?gpw=${encodeURIComponent(w.widget_code)}&embed=1${gwpSuffix}`;
    const directUrl = `https://alirada.com/?gpw=${encodeURIComponent(w.widget_code)}`;
    const iframeId = `alirada-gpw-${w.widget_code.toLowerCase().replace(/[^a-z0-9-]/g, '')}`;

    const iframeSnippet = `<iframe\n  id="${iframeId}"\n  src="${embedSrc}"\n  title="${w.title.replace(/"/g, '&quot;')}"\n  width="100%"\n  height="540"\n  style="border:0;max-width:448px;border-radius:12px;overflow:hidden"\n  allow="clipboard-write"\n></iframe>\n<script>\nwindow.addEventListener('message', function (e) {\n  if (!e.data || e.data.widget_code !== '${w.widget_code}') return;\n  if (e.data.type === 'ALIRADA_WIDGET_READY') {\n    var frame = document.getElementById('${iframeId}');\n    if (frame && frame.contentWindow) {\n      frame.contentWindow.postMessage({ type: 'ALIRADA_WIDGET_HOST_INIT', widget_code: '${w.widget_code}' }, 'https://alirada.com');\n    }\n  }\n  if (e.data.type === 'ALIRADA_WIDGET_HEIGHT' && e.data.height) {\n    var el = document.getElementById('${iframeId}');\n    if (el) el.style.height = e.data.height + 'px';\n  }\n  if (e.data.type === 'ALIRADA_WIDGET_TX_RECORDED' || e.data.type === 'ALIRADA_WIDGET_TRIGGER') {\n    console.log('Alirada Payment / Trigger Executed:', e.data);\n  }\n});\n</script>`;

    const sdkSnippet = `<script src="https://alirada.com/c2p-sdk.js"></script>\n<button\n  type="button"\n  data-alirada-widget="${w.widget_code}"\n  data-gwp="${gwp}"\n>Quick Pay with Alirada</button>\n<script>\n// Or open programmatically with post-payment trigger callback:\n// window.AliradaPayWidget.open({ widgetCode: '${w.widget_code}', previewToken: '${gwp}', autoRedirect: true, onSuccess: (tx) => console.log(tx), onTrigger: (trg) => console.log(trg) });\n</script>`;

    return { embedSrc, localPreviewUrl, directUrl, iframeSnippet, sdkSnippet };
  };

  return (
    <div className="space-y-4">
      {/* Top Role Switcher: Platform Owner vs Business Target UID */}
      <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs space-y-0.5">
          <p className="font-semibold text-stone-900 dark:text-stone-100">
            Two-Tier Public Quick-Pay Architecture
          </p>
          <p className="text-[11px] text-stone-500 dark:text-stone-400">
            Any platform owner embeds a public widget on their site; any Target UID user configures their own business payment setup for that platform, and clients simply enter their UID + Target UID.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-stone-100 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 shrink-0">
          <button
            type="button"
            onClick={() => setBuilderMode('platform')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
              builderMode === 'platform'
                ? 'bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950'
                : 'text-stone-600 dark:text-stone-300'
            }`}
          >
            <Globe className="w-3.5 h-3.5" /> Platform Widget ({visibleWidgets.length})
          </button>
          <button
            type="button"
            onClick={() => setBuilderMode('business')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
              builderMode === 'business'
                ? 'bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950'
                : 'text-stone-600 dark:text-stone-300'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" /> My Business Setup ({visibleBizConfigs.length})
          </button>
        </div>
      </div>

      {builderMode === 'platform' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Platform Owner Public Widget Builder */}
          <form
            onSubmit={handleSave}
            className="lg:col-span-6 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4 text-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                  {editingId
                    ? 'Edit Platform Quick-Pay Widget'
                    : 'Create Embeddable Public Platform Widget'}
                </h2>
                <p className="text-stone-500 dark:text-stone-400">
                  Embed this widget on your platform. Clients sign into Alirada, enter their UID + any Target UID, and the widget loads that Target UID&apos;s business payment rules.
                </p>
              </div>
              {editingId && (
                <button
                  type="button"
                  onClick={() => setEditingId(undefined)}
                  className="text-xs text-stone-500 hover:underline shrink-0"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div>
              <label className="block font-medium mb-1">Platform Widget Title</label>
              <input
                type="text"
                required
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Partner Marketplace Alirada Pay"
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
            </div>

            <div>
              <label className="block font-medium mb-1">Widget Visibility Mode</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTargetLockMode('flexible')}
                  className={`p-2.5 rounded-lg border text-start transition-colors ${
                    targetLockMode === 'flexible'
                      ? 'border-[#B88B1E] dark:border-[#D4AF37] bg-[#B88B1E]/10 dark:bg-[#D4AF37]/10'
                      : 'border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10]'
                  }`}
                >
                  <span className="font-semibold block flex items-center gap-1.5">
                    <Unlock className="w-3.5 h-3.5 text-[#B88B1E] dark:text-[#D4AF37]" />
                    Public General Widget (Multi-Business)
                  </span>
                  <span className="text-[11px] text-stone-500 dark:text-stone-400">
                    Many Target UIDs can configure their business for this platform; clients enter UID + Target UID.
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setTargetLockMode('locked_to_owner')}
                  className={`p-2.5 rounded-lg border text-start transition-colors ${
                    targetLockMode === 'locked_to_owner'
                      ? 'border-[#B88B1E] dark:border-[#D4AF37] bg-[#B88B1E]/10 dark:bg-[#D4AF37]/10'
                      : 'border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10]'
                  }`}
                >
                  <span className="font-semibold block flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-[#B88B1E] dark:text-[#D4AF37]" />
                    Single Owner ({currentProfile.universal_id} Only)
                  </span>
                  <span className="text-[11px] text-stone-500 dark:text-stone-400">
                    Private widget locked so all payments go strictly to {currentProfile.universal_id}.
                  </span>
                </button>
              </div>
            </div>

            {/* Platform-Permitted Services */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-medium">
                  Allowed Services on Platform ({enabledServices.length} selected)
                </label>
                <button
                  type="button"
                  onClick={() => setEnabledServices(ALL_SERVICE_OPTIONS.map((s) => s.id))}
                  className="text-[11px] text-[#B88B1E] dark:text-[#D4AF37] hover:underline"
                >
                  Select All 8
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ALL_SERVICE_OPTIONS.map((svc) => {
                  const checked = enabledServices.includes(svc.id);
                  return (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => toggleService(svc.id)}
                      className={`p-2.5 rounded-lg border text-start transition-colors ${
                        checked
                          ? 'border-[#B88B1E] dark:border-[#D4AF37] bg-[#B88B1E]/10 dark:bg-[#D4AF37]/10'
                          : 'border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10] opacity-75'
                      }`}
                    >
                      <span className="font-semibold block text-stone-900 dark:text-stone-100">
                        {checked ? '✓ ' : ''}
                        {svc.label}
                      </span>
                      <span className="text-[11px] text-stone-500 dark:text-stone-400 block">
                        {svc.hint}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Authorized Platform Links */}
            <div className="space-y-2">
              <label className="block font-medium">
                Authorized Used Platform Links ({allowedPlatforms.length})
              </label>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                Specify every website URL where your public widget is embedded. Embedded execution is blocked on unlisted hosts.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={platformInput}
                  onChange={(e) => setPlatformInput(e.target.value)}
                  placeholder="https://your-platform.com"
                  className="flex-1 px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
                <button
                  type="button"
                  onClick={addPlatformUrl}
                  className="px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 font-medium inline-flex items-center gap-1 whitespace-nowrap hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Link
                </button>
              </div>
              <div className="space-y-1.5">
                {allowedPlatforms.map((u) => (
                  <div
                    key={u}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800"
                  >
                    <span className="font-mono-tabular truncate inline-flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-[#B88B1E] dark:text-[#D4AF37] shrink-0" />
                      {u}
                    </span>
                    <button
                      type="button"
                      onClick={() => removePlatformUrl(u)}
                      className="p-1 text-stone-400 hover:text-rose-600 shrink-0"
                      aria-label={`Remove ${u}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {allowedPlatforms.length > 1 && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowPerServiceLocks((v) => !v)}
                    className="text-[11px] font-medium text-[#B88B1E] dark:text-[#D4AF37] hover:underline"
                  >
                    {showPerServiceLocks
                      ? 'Hide Per-Service Platform Mapping'
                      : '+ Optional: Lock Specific Services to Specific Platform Links'}
                  </button>
                  {showPerServiceLocks && (
                    <div className="mt-2 p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-2">
                      <p className="text-[11px] text-stone-500">
                        Leave unchecked to allow a service on all authorized platform links above.
                      </p>
                      {enabledServices.map((svc) => (
                        <div key={svc} className="space-y-1">
                          <span className="font-medium block">
                            {ALL_SERVICE_OPTIONS.find((s) => s.id === svc)?.label}
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {allowedPlatforms.map((url) => {
                              const selected = (perServiceMap[svc] || []).includes(url);
                              return (
                                <button
                                  key={url}
                                  type="button"
                                  onClick={() => toggleServicePlatformRestriction(svc, url)}
                                  className={`px-2 py-1 rounded border font-mono-tabular text-[11px] ${
                                    selected
                                      ? 'bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 border-transparent'
                                      : 'bg-white dark:bg-[#12151B] border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                                  }`}
                                >
                                  {selected ? '✓ ' : ''}
                                  {url.replace(/^https?:\/\//, '')}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Optional Platform-Default Trigger & Client Info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-stone-200 dark:border-stone-800">
              <div>
                <label className="block font-medium mb-1">
                  Default Post-Payment Trigger (Optional)
                </label>
                <select
                  value={triggerType}
                  onChange={(e) => setTriggerType(e.target.value as TriggerType)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                >
                  <option value="None">None (Target UIDs configure their own)</option>
                  <option value="Redirect URL">Redirect URL (after payment)</option>
                  <option value="Webhook/Notification">Webhook / Callback URL</option>
                  <option value="Access Grant">Access Grant / Unlock Token</option>
                  <option value="Order Creation">Order Creation Sync</option>
                  <option value="Manual Verification Request">Manual Verification Request</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Default Trigger Target / Payload (Optional)</label>
                <input
                  type="text"
                  maxLength={512}
                  value={triggerPayload}
                  onChange={(e) => setTriggerPayload(e.target.value)}
                  disabled={triggerType === 'None'}
                  placeholder={
                    triggerType === 'Redirect URL'
                      ? 'https://your-platform.com/success'
                      : triggerType === 'Webhook/Notification'
                        ? 'https://your-platform.com/api/alirada-webhook'
                        : 'Optional default payload...'
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] disabled:opacity-50"
                />
              </div>
            </div>

            {/* Optional Default Client Info Fields */}
            <div className="space-y-2 p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800">
              <label className="font-medium block text-stone-900 dark:text-stone-100">
                Default Client Info Needed (Optional Fallback — {requiredClientFields.length}/15)
              </label>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                Used only if a Target UID has not configured their own business setup yet. Marked Required fields are mandatory for Client UIDs.
              </p>

              <div className="flex flex-wrap gap-1.5">
                {CLIENT_INFO_PRESETS.map((preset) => {
                  const alreadyAdded = requiredClientFields.some((f) => f.key === preset.key);
                  return (
                    <button
                      key={preset.key}
                      type="button"
                      disabled={alreadyAdded}
                      onClick={() =>
                        appendFieldToList(requiredClientFields, setRequiredClientFields, preset)
                      }
                      className="px-2 py-1 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B] text-[11px] font-medium hover:border-[#B88B1E] disabled:opacity-45"
                    >
                      {alreadyAdded ? '✓ ' : '+ '}
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
                <input
                  type="text"
                  maxLength={80}
                  value={newFieldLabel}
                  onChange={(e) => setNewFieldLabel(e.target.value)}
                  placeholder="Custom field label"
                  className="sm:col-span-5 px-2.5 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
                />
                <select
                  value={newFieldType}
                  onChange={(e) =>
                    setNewFieldType(e.target.value as 'text' | 'email' | 'url' | 'number')
                  }
                  className="sm:col-span-3 px-2 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
                >
                  <option value="text">Text</option>
                  <option value="email">Email</option>
                  <option value="url">URL</option>
                  <option value="number">Number</option>
                </select>
                <input
                  type="text"
                  maxLength={120}
                  value={newFieldPlaceholder}
                  onChange={(e) => setNewFieldPlaceholder(e.target.value)}
                  placeholder="Placeholder"
                  className="sm:col-span-4 px-2.5 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 text-[11px] text-stone-600 dark:text-stone-300">
                  <input
                    type="checkbox"
                    checked={newFieldRequired}
                    onChange={(e) => setNewFieldRequired(e.target.checked)}
                    className="accent-[#B88B1E]"
                  />
                  Mandatory for Client UID
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const ok = appendFieldToList(requiredClientFields, setRequiredClientFields, {
                      key: '',
                      label: newFieldLabel,
                      placeholder: newFieldPlaceholder,
                      field_type: newFieldType,
                      required: newFieldRequired,
                    });
                    if (ok) {
                      setNewFieldLabel('');
                      setNewFieldPlaceholder('');
                    }
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B] text-[11px] font-medium inline-flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> Add Field
                </button>
              </div>

              {requiredClientFields.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {requiredClientFields.map((f) => {
                    const isMandatory = f.required !== false;
                    return (
                      <div
                        key={f.key}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-stone-900 dark:text-stone-100">
                            {f.label}
                          </span>{' '}
                          <span className="text-[11px] font-mono-tabular text-stone-500">
                            ({f.field_type || 'text'})
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setRequiredClientFields((prev) =>
                                prev.map((item) =>
                                  item.key === f.key ? { ...item, required: !isMandatory } : item
                                )
                              )
                            }
                            className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${
                              isMandatory
                                ? 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                                : 'border-stone-300 dark:border-stone-700 text-stone-500'
                            }`}
                          >
                            {isMandatory ? 'Mandatory for Client' : 'Optional for Client'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setRequiredClientFields((prev) =>
                                prev.filter((item) => item.key !== f.key)
                              )
                            }
                            className="p-1 text-stone-400 hover:text-rose-600 shrink-0"
                            aria-label={`Remove ${f.label}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <input
              type="text"
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short guidance shown inside your platform widget..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
            />

            <button
              type="submit"
              className="w-full py-2.5 text-sm font-semibold rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 inline-flex items-center justify-center gap-2"
            >
              <Save className="w-4 h-4" />
              {editingId ? 'Update Platform Widget' : 'Create & Publish Platform Widget'}
            </button>
          </form>

          {/* Right: Published Platform Widgets & Embed Code */}
          <div className="lg:col-span-6 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                  Platform Quick-Pay Widgets ({visibleWidgets.length})
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Embed on your platform. Target UIDs can configure their business setup for any Active public widget.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveGeneralWidgetCode('PUBLIC')}
                className="px-2.5 py-1.5 rounded-lg border border-[#B88B1E]/50 text-[#B88B1E] dark:text-[#D4AF37] text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
              >
                <Play className="w-3 h-3" /> Open Universal Public
              </button>
            </div>

            {visibleWidgets.length === 0 ? (
              <div className="py-10 text-center text-xs text-stone-500 border border-dashed border-stone-200 dark:border-stone-800 rounded-xl space-y-2">
                <p>
                  No platform widgets created by {currentProfile.universal_id} yet.
                </p>
                <p className="text-[11px]">
                  If you are a business receiving payments on someone else&apos;s platform, switch to{' '}
                  <button
                    type="button"
                    onClick={() => setBuilderMode('business')}
                    className="text-[#B88B1E] dark:text-[#D4AF37] font-semibold underline"
                  >
                    My Business Setup
                  </button>{' '}
                  above.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-stone-100 dark:divide-stone-800/70">
                {visibleWidgets.map((w) => {
                  const snippetOpen = selectedWidgetId === w.id;
                  const snippets = snippetOpen ? buildWidgetEmbed(w) : null;
                  const deactivated = w.status === 'Deactivated';
                  const boundBizCount = widgetTargetConfigs.filter(
                    (c) =>
                      c.status === 'Active' &&
                      (c.widget_code === w.widget_code || c.widget_code === '*')
                  ).length;
                  return (
                    <div key={w.id} className="py-3.5 space-y-2.5 text-xs">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <p className="font-semibold text-sm text-stone-900 dark:text-stone-100 truncate">
                            {w.title}{' '}
                            <span className="font-mono-tabular text-xs font-normal text-[#B88B1E] dark:text-[#D4AF37]">
                              ({w.widget_code})
                            </span>
                          </p>
                          <p className="text-[11px] text-stone-500 dark:text-stone-400">
                            Platform Owner: {w.owner_uid} · {w.enabled_services.length} services ·{' '}
                            {w.allowed_platform_urls.length} platform(s) ·{' '}
                            {w.target_lock_mode === 'locked_to_owner'
                              ? `Locked to ${w.owner_uid}`
                              : `Public Multi-Business (${boundBizCount} Target config)`}{' '}
                            · Used {w.usage_count}× · {w.status}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                          <button
                            type="button"
                            onClick={() => setActiveGeneralWidgetCode(w.widget_code)}
                            className="px-2.5 py-1.5 rounded-md bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold inline-flex items-center gap-1"
                          >
                            <Play className="w-3 h-3" /> Test Widget
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedWidgetId(snippetOpen ? null : w.id)}
                            className="px-2.5 py-1.5 rounded-md border border-stone-300 dark:border-stone-700 font-medium inline-flex items-center gap-1"
                          >
                            <Code2 className="w-3 h-3" /> Embed Code
                          </button>
                          <button
                            type="button"
                            onClick={() => loadWidgetIntoForm(w)}
                            className="px-2 py-1.5 rounded-md border border-stone-300 dark:border-stone-700 font-medium"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => deactivatePaymentWidget(w.id, !deactivated)}
                            className="px-2 py-1.5 rounded-md border border-amber-400/50 text-amber-700 dark:text-amber-400 inline-flex items-center gap-1"
                          >
                            <PauseCircle className="w-3 h-3" />
                            {deactivated ? 'Activate' : 'Pause'}
                          </button>
                          <button
                            type="button"
                            onClick={() => deletePaymentWidget(w.id)}
                            className="p-1.5 text-stone-400 hover:text-rose-600"
                            aria-label="Delete widget"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <p className="text-[11px] font-mono-tabular text-stone-500 truncate">
                        Platforms: {w.allowed_platform_urls.join(' · ')}
                      </p>

                      {snippetOpen && snippets && (
                        <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-2">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <div className="flex items-center gap-1 p-0.5 rounded bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800">
                              {(
                                [
                                  ['iframe', 'HTML Iframe Embed'],
                                  ['sdk', 'JS SDK Button'],
                                  ['url', 'Direct Link'],
                                ] as const
                              ).map(([k, lbl]) => (
                                <button
                                  key={k}
                                  type="button"
                                  onClick={() => setEmbedTab(k)}
                                  className={`px-2 py-1 text-[11px] font-medium rounded ${
                                    embedTab === k
                                      ? 'bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950'
                                      : 'text-stone-500'
                                  }`}
                                >
                                  {lbl}
                                </button>
                              ))}
                            </div>
                            <div className="flex items-center gap-3">
                              <a
                                href={snippets.localPreviewUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[11px] text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                              >
                                <ExternalLink className="w-3 h-3" /> Open Embed View
                              </a>
                              <button
                                type="button"
                                onClick={() =>
                                  copyText(
                                    w.id,
                                    embedTab === 'iframe'
                                      ? snippets.iframeSnippet
                                      : embedTab === 'sdk'
                                        ? snippets.sdkSnippet
                                        : snippets.directUrl
                                  )
                                }
                                className="text-[11px] font-medium text-[#B88B1E] dark:text-[#D4AF37] hover:underline inline-flex items-center gap-1"
                              >
                                {copiedKey === w.id ? (
                                  <Check className="w-3 h-3" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                Copy Code
                              </button>
                            </div>
                          </div>

                          <pre className="text-[11px] font-mono-tabular p-2.5 rounded bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 overflow-x-auto max-h-52">
                            {embedTab === 'iframe'
                              ? snippets.iframeSnippet
                              : embedTab === 'sdk'
                                ? snippets.sdkSnippet
                                : snippets.directUrl}
                          </pre>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Target UID Business Setup Form */}
          <form
            onSubmit={handleSaveBusinessConfig}
            className="lg:col-span-6 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4 text-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                  {editingBizId
                    ? `Edit Business Setup (${currentProfile.universal_id})`
                    : `Configure Your Business Payment (${currentProfile.universal_id})`}
                </h2>
                <p className="text-stone-500 dark:text-stone-400">
                  Choose any public platform widget (or all public widgets) and lock which services, optional trigger, and client fields appear whenever clients enter your Target UID ({currentProfile.universal_id}).
                </p>
              </div>
              {editingBizId && (
                <button
                  type="button"
                  onClick={() => setEditingBizId(undefined)}
                  className="text-xs text-stone-500 hover:underline shrink-0"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">
                  Target Platform Widget
                </label>
                <select
                  value={bizWidgetCode}
                  onChange={(e) => setBizWidgetCode(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                >
                  <option value="*">All Public General Widgets (*)</option>
                  <option value="PUBLIC">Universal Public Widget (PUBLIC)</option>
                  {publicPlatformWidgets.map((pw) => (
                    <option key={pw.id} value={pw.widget_code}>
                      {pw.title} ({pw.widget_code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">
                  Specific Platform Link (Optional)
                </label>
                <input
                  type="text"
                  value={bizPlatformUrl}
                  onChange={(e) => setBizPlatformUrl(e.target.value)}
                  placeholder="https://partner-platform.com (optional)"
                  className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">Business Name / Label (Optional)</label>
                <input
                  type="text"
                  maxLength={140}
                  value={bizTitle}
                  onChange={(e) => setBizTitle(e.target.value)}
                  placeholder={`${currentProfile.full_name} Payments`}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Client Guidance (Optional)</label>
                <input
                  type="text"
                  maxLength={500}
                  value={bizDescription}
                  onChange={(e) => setBizDescription(e.target.value)}
                  placeholder="Short instructions shown to clients..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
            </div>

            {/* Services Enabled by This Business */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-medium">
                  Payment Services You Accept ({bizEnabledServices.length} selected)
                </label>
                <button
                  type="button"
                  onClick={() => setBizEnabledServices(ALL_SERVICE_OPTIONS.map((s) => s.id))}
                  className="text-[11px] text-[#B88B1E] dark:text-[#D4AF37] hover:underline"
                >
                  Select All 8
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ALL_SERVICE_OPTIONS.map((svc) => {
                  const checked = bizEnabledServices.includes(svc.id);
                  return (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => toggleBizService(svc.id)}
                      className={`p-2.5 rounded-lg border text-start transition-colors ${
                        checked
                          ? 'border-[#B88B1E] dark:border-[#D4AF37] bg-[#B88B1E]/10 dark:bg-[#D4AF37]/10'
                          : 'border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10] opacity-75'
                      }`}
                    >
                      <span className="font-semibold block text-stone-900 dark:text-stone-100">
                        {checked ? '✓ ' : ''}
                        {svc.label}
                      </span>
                      <span className="text-[11px] text-stone-500 dark:text-stone-400 block">
                        {svc.hint}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional External Post-Payment Trigger for Target UID */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-stone-200 dark:border-stone-800">
              <div>
                <label className="block font-medium mb-1">
                  External Post-Payment Trigger (Optional for Target UID)
                </label>
                <select
                  value={bizTriggerType}
                  onChange={(e) => setBizTriggerType(e.target.value as TriggerType)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                >
                  <option value="None">None (Optional — Receipt + Notification only)</option>
                  <option value="Redirect URL">Redirect URL (after payment)</option>
                  <option value="Webhook/Notification">Webhook / Callback URL</option>
                  <option value="Access Grant">Access Grant / Unlock Token</option>
                  <option value="Order Creation">Order Creation Sync</option>
                  <option value="Manual Verification Request">Manual Verification Request</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Trigger Target / Payload (Optional)</label>
                <input
                  type="text"
                  maxLength={512}
                  value={bizTriggerPayload}
                  onChange={(e) => setBizTriggerPayload(e.target.value)}
                  disabled={bizTriggerType === 'None'}
                  placeholder={
                    bizTriggerType === 'Redirect URL'
                      ? 'https://your-business.com/success'
                      : bizTriggerType === 'Webhook/Notification'
                        ? 'https://your-business.com/api/alirada-webhook'
                        : 'Optional payload...'
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] disabled:opacity-50"
                />
              </div>
            </div>

            {/* Optional Client Info Fields Needed by This Target UID */}
            <div className="space-y-2 p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800">
              <label className="font-medium block text-stone-900 dark:text-stone-100">
                Client Info Needed for Your Trigger — Optional ({bizClientFields.length}/15)
              </label>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                Optional for you to configure. Any field marked Mandatory becomes required for clients paying {currentProfile.universal_id} on this platform.
              </p>

              <div className="flex flex-wrap gap-1.5">
                {CLIENT_INFO_PRESETS.map((preset) => {
                  const alreadyAdded = bizClientFields.some((f) => f.key === preset.key);
                  return (
                    <button
                      key={preset.key}
                      type="button"
                      disabled={alreadyAdded}
                      onClick={() =>
                        appendFieldToList(bizClientFields, setBizClientFields, preset)
                      }
                      className="px-2 py-1 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B] text-[11px] font-medium hover:border-[#B88B1E] disabled:opacity-45"
                    >
                      {alreadyAdded ? '✓ ' : '+ '}
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
                <input
                  type="text"
                  maxLength={80}
                  value={bizNewLabel}
                  onChange={(e) => setBizNewLabel(e.target.value)}
                  placeholder="Custom field label"
                  className="sm:col-span-5 px-2.5 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
                />
                <select
                  value={bizNewType}
                  onChange={(e) =>
                    setBizNewType(e.target.value as 'text' | 'email' | 'url' | 'number')
                  }
                  className="sm:col-span-3 px-2 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
                >
                  <option value="text">Text</option>
                  <option value="email">Email</option>
                  <option value="url">URL</option>
                  <option value="number">Number</option>
                </select>
                <input
                  type="text"
                  maxLength={120}
                  value={bizNewPlaceholder}
                  onChange={(e) => setBizNewPlaceholder(e.target.value)}
                  placeholder="Placeholder"
                  className="sm:col-span-4 px-2.5 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 text-[11px] text-stone-600 dark:text-stone-300">
                  <input
                    type="checkbox"
                    checked={bizNewRequired}
                    onChange={(e) => setBizNewRequired(e.target.checked)}
                    className="accent-[#B88B1E]"
                  />
                  Mandatory for Client UID
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const ok = appendFieldToList(bizClientFields, setBizClientFields, {
                      key: '',
                      label: bizNewLabel,
                      placeholder: bizNewPlaceholder,
                      field_type: bizNewType,
                      required: bizNewRequired,
                    });
                    if (ok) {
                      setBizNewLabel('');
                      setBizNewPlaceholder('');
                    }
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B] text-[11px] font-medium inline-flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> Add Field
                </button>
              </div>

              {bizClientFields.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {bizClientFields.map((f) => {
                    const isMandatory = f.required !== false;
                    return (
                      <div
                        key={f.key}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-stone-900 dark:text-stone-100">
                            {f.label}
                          </span>{' '}
                          <span className="text-[11px] font-mono-tabular text-stone-500">
                            ({f.field_type || 'text'})
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setBizClientFields((prev) =>
                                prev.map((item) =>
                                  item.key === f.key ? { ...item, required: !isMandatory } : item
                                )
                              )
                            }
                            className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${
                              isMandatory
                                ? 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                                : 'border-stone-300 dark:border-stone-700 text-stone-500'
                            }`}
                          >
                            {isMandatory ? 'Mandatory for Client' : 'Optional for Client'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setBizClientFields((prev) =>
                                prev.filter((item) => item.key !== f.key)
                              )
                            }
                            className="p-1 text-stone-400 hover:text-rose-600 shrink-0"
                            aria-label={`Remove ${f.label}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="submit"
              className="w-full py-2.5 text-sm font-semibold rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 inline-flex items-center justify-center gap-2"
            >
              <Save className="w-4 h-4" />
              {editingBizId ? 'Update My Business Setup' : 'Save Business Payment Setup'}
            </button>
          </form>

          {/* Right: Saved Target UID Business Setups */}
          <div className="lg:col-span-6 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                My Configured Business Setups ({visibleBizConfigs.length})
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Whenever any client enters Target UID {currentProfile.universal_id} inside the linked platform&apos;s public widget, these payment services & trigger rules load automatically.
              </p>
            </div>

            {visibleBizConfigs.length === 0 ? (
              <div className="py-10 text-center text-xs text-stone-500 border border-dashed border-stone-200 dark:border-stone-800 rounded-xl">
                No business payment setup saved yet. Pick a public platform widget on the left and save the services & trigger rules for your Target UID.
              </div>
            ) : (
              <div className="divide-y divide-stone-100 dark:divide-stone-800/70">
                {visibleBizConfigs.map((c) => {
                  const deactivated = c.status === 'Deactivated';
                  const previewWidgetCode =
                    c.widget_code === '*'
                      ? publicPlatformWidgets[0]?.widget_code || 'PUBLIC'
                      : c.widget_code;
                  return (
                    <div key={c.id} className="py-3.5 space-y-2 text-xs">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <p className="font-semibold text-sm text-stone-900 dark:text-stone-100 truncate">
                            {c.business_title || `Business Setup (${c.target_uid})`}{' '}
                            <span className="font-mono-tabular text-xs font-normal text-[#B88B1E] dark:text-[#D4AF37]">
                              ({c.config_code})
                            </span>
                          </p>
                          <p className="text-[11px] text-stone-500 dark:text-stone-400">
                            Target UID: {c.target_uid} · Widget:{' '}
                            {c.widget_code === '*' ? 'All Public Widgets (*)' : c.widget_code} ·{' '}
                            {c.enabled_services.length} service(s) · Trigger: {c.trigger_type || 'None'} ·{' '}
                            {c.required_client_fields?.length || 0} client field(s) · {c.status}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                          <button
                            type="button"
                            onClick={() => setActiveGeneralWidgetCode(previewWidgetCode)}
                            className="px-2.5 py-1.5 rounded-md bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold inline-flex items-center gap-1"
                          >
                            <Play className="w-3 h-3" /> Preview Widget
                          </button>
                          <button
                            type="button"
                            onClick={() => loadBizIntoForm(c)}
                            className="px-2 py-1.5 rounded-md border border-stone-300 dark:border-stone-700 font-medium"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => deactivateWidgetTargetConfig(c.id, !deactivated)}
                            className="px-2 py-1.5 rounded-md border border-amber-400/50 text-amber-700 dark:text-amber-400 inline-flex items-center gap-1"
                          >
                            <PauseCircle className="w-3 h-3" />
                            {deactivated ? 'Activate' : 'Pause'}
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteWidgetTargetConfig(c.id)}
                            className="p-1.5 text-stone-400 hover:text-rose-600"
                            aria-label="Delete business setup"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      {c.platform_url && (
                        <p className="text-[11px] font-mono-tabular text-stone-500 truncate">
                          Platform Filter: {c.platform_url}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
