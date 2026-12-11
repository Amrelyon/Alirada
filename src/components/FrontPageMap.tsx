import React, { useEffect, useMemo, useState } from 'react';
import { APIProvider, Map as GoogleMap, AdvancedMarker, Pin } from '@vis.gl/react-google-maps';
import {
  Award,
  BookmarkCheck,
  BookmarkPlus,
  Building2,
  Clock,
  Edit3,
  ExternalLink,
  Globe,
  MapPin,
  Package,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  User,
  Video,
  X,
} from 'lucide-react';
import { useAlirada } from '../context/AliradaContext';
import { FRONT_PAGE_22_CATEGORIES } from '../data/masterData';
import { computeRecognitionTrust, isControllerOfProjectOrEntity } from '../lib/ledgerMath';
import { getEmbeddableVideoUrl, normalizeMediaImageUrl, sanitizeExternalLink } from '../lib/mediaUtils';
import { MapServicePin } from '../types/alirada';
import { UserAvatar } from './UserAvatar';

export const FrontPageMap: React.FC = () => {
  const {
    firebaseUser,
    isAdmin,
    currentProfile,
    mapPins,
    entities,
    listings,
    recognitionVotes,
    serviceDemands,
    setActiveSection,
    setInspectedUid,
    setAuthModalOpen,
    saveMapServicePin,
    toggleMapPinOnline,
    deleteMapServicePin,
    addToDemandList,
    removeFromDemandList,
    pushToast,
  } = useAlirada();

  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const [mapsQuotaError, setMapsQuotaError] = useState(false);

  useEffect(() => {
    const onQuota = () => setMapsQuotaError(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Map Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [actorFilter, setActorFilter] = useState<'All' | 'Individual' | 'Entity'>('All');
  const [fulfillmentFilter, setFulfillmentFilter] = useState<'All' | 'On Location' | 'Delivery'>('All');
  const [showAllCategoryFilters, setShowAllCategoryFilters] = useState(false);

  // Selected Pin & Editor
  const [selectedPinId, setSelectedPinId] = useState<string>('');
  const [showEditor, setShowEditor] = useState(false);
  const [editingPinId, setEditingPinId] = useState<string | undefined>(undefined);
  const [pickingCoords, setPickingCoords] = useState(false);

  // Pin Form State
  const [actorMode, setActorMode] = useState<'Individual' | 'Entity'>('Individual');
  const [selectedEntityId, setSelectedEntityId] = useState('');
  const [pinTitle, setPinTitle] = useState('');
  const [pinCategories, setPinCategories] = useState<string[]>([FRONT_PAGE_22_CATEGORIES[0]]);
  const [pinDescription, setPinDescription] = useState('');
  const [pinCountry, setPinCountry] = useState('');
  const [pinCity, setPinCity] = useState('');
  const [pinDistrict, setPinDistrict] = useState('');
  const [pinAddress, setPinAddress] = useState('');
  const [pinLat, setPinLat] = useState<number>(24.7136);
  const [pinLng, setPinLng] = useState<number>(46.6753);
  const [pinOnline, setPinOnline] = useState(true);
  const [pinHoursLimit, setPinHoursLimit] = useState<number>(10);
  const [pinOnLocation, setPinOnLocation] = useState(true);
  const [pinDelivery, setPinDelivery] = useState(false);
  const [pinLinkedListingId, setPinLinkedListingId] = useState('');
  const [pinImageUrl, setPinImageUrl] = useState('');
  const [pinVideoUrl, setPinVideoUrl] = useState('');
  const [pinEvidenceUrl, setPinEvidenceUrl] = useState('');
  const [pinContact, setPinContact] = useState('');
  const [savingPin, setSavingPin] = useState(false);

  const controlledEntities = useMemo(
    () =>
      entities.filter(
        (e) =>
          e.verification_status !== 'Flagged' &&
          (isAdmin || isControllerOfProjectOrEntity(currentProfile, null, e))
      ),
    [entities, currentProfile, isAdmin]
  );

  const myListings = useMemo(
    () =>
      listings.filter(
        (l) =>
          !l.is_deactivated &&
          l.availability_status !== 'Deactivated' &&
          (l.owner_uid.toUpperCase() === currentProfile.universal_id.toUpperCase() || isAdmin)
      ),
    [listings, currentProfile.universal_id, isAdmin]
  );

  const filteredPins = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mapPins.filter((pin) => {
      if (onlineOnly && !pin.online_available) return false;
      if (actorFilter !== 'All' && pin.actor_mode !== actorFilter) return false;
      if (fulfillmentFilter === 'On Location' && !pin.on_location_available) return false;
      if (fulfillmentFilter === 'Delivery' && !pin.delivery_available) return false;
      if (
        selectedCategories.length > 0 &&
        !selectedCategories.some((cat) => (pin.categories || []).includes(cat))
      ) {
        return false;
      }
      if (q) {
        const hay = [
          pin.title,
          pin.description,
          pin.owner_uid,
          pin.entity_name || '',
          pin.country,
          pin.city,
          pin.district || '',
          ...(pin.categories || []),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [mapPins, searchQuery, selectedCategories, onlineOnly, actorFilter, fulfillmentFilter]);

  useEffect(() => {
    if (filteredPins.length === 0) {
      if (selectedPinId) setSelectedPinId('');
      return;
    }
    if (!filteredPins.some((p) => p.id === selectedPinId)) {
      setSelectedPinId(filteredPins[0].id);
    }
  }, [filteredPins, selectedPinId]);

  const selectedPin = filteredPins.find((p) => p.id === selectedPinId) || filteredPins[0] || null;

  const canManagePin = (pin: MapServicePin): boolean => {
    if (!firebaseUser) return false;
    if (isAdmin) return true;
    if (pin.owner_auth_uid && pin.owner_auth_uid === firebaseUser.uid) return true;
    if (pin.owner_uid.toUpperCase() === currentProfile.universal_id.toUpperCase()) return true;
    if (pin.actor_mode === 'Entity' && pin.entity_id) {
      const ent = entities.find((e) => e.id === pin.entity_id);
      if (ent && isControllerOfProjectOrEntity(currentProfile, null, ent)) return true;
    }
    return false;
  };

  const toggleCategoryFilter = (cat: string) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const toggleFormCategory = (cat: string) => {
    setPinCategories((prev) => {
      if (prev.includes(cat)) {
        return prev.length > 1 ? prev.filter((c) => c !== cat) : prev;
      }
      return [...prev, cat];
    });
  };

  const openNewPinForm = () => {
    if (!firebaseUser) {
      setAuthModalOpen(true);
      return;
    }
    setEditingPinId(undefined);
    setActorMode('Individual');
    setSelectedEntityId(controlledEntities[0]?.id || '');
    setPinTitle('');
    setPinCategories([FRONT_PAGE_22_CATEGORIES[0]]);
    setPinDescription('');
    setPinCountry(currentProfile.country || '');
    setPinCity(currentProfile.city || '');
    setPinDistrict('');
    setPinAddress('');
    setPinLat(24.7136);
    setPinLng(46.6753);
    setPinOnline(true);
    setPinHoursLimit(10);
    setPinOnLocation(true);
    setPinDelivery(false);
    setPinLinkedListingId('');
    setPinImageUrl('');
    setPinVideoUrl('');
    setPinEvidenceUrl('');
    setPinContact('');
    setShowEditor(true);
  };

  const openEditPinForm = (pin: MapServicePin) => {
    setEditingPinId(pin.id);
    setActorMode(pin.actor_mode);
    setSelectedEntityId(pin.entity_id || controlledEntities[0]?.id || '');
    setPinTitle(pin.title);
    setPinCategories(pin.categories?.length ? pin.categories : [FRONT_PAGE_22_CATEGORIES[0]]);
    setPinDescription(pin.description);
    setPinCountry(pin.country);
    setPinCity(pin.city);
    setPinDistrict(pin.district || '');
    setPinAddress(pin.address_label || '');
    setPinLat(pin.lat);
    setPinLng(pin.lng);
    setPinOnline(pin.online_available);
    setPinHoursLimit(Math.min(12, Math.max(1, pin.daily_hours_limit || 8)));
    setPinOnLocation(pin.on_location_available);
    setPinDelivery(pin.delivery_available);
    setPinLinkedListingId(pin.linked_listing_id || '');
    setPinImageUrl((pin.image_urls || [])[0] || '');
    setPinVideoUrl(pin.video_url || '');
    setPinEvidenceUrl(pin.evidence_link || '');
    setPinContact(pin.contact_info || '');
    setShowEditor(true);
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingPin) return;
    setSavingPin(true);
    try {
      const saved = await saveMapServicePin({
        id: editingPinId,
        actor_mode: actorMode,
        entity_id: actorMode === 'Entity' ? selectedEntityId : undefined,
        title: pinTitle,
        categories: pinCategories,
        description: pinDescription,
        country: pinCountry,
        city: pinCity,
        district: pinDistrict || undefined,
        address_label: pinAddress || undefined,
        lat: Number(pinLat),
        lng: Number(pinLng),
        online_available: pinOnline,
        daily_hours_limit: Math.min(12, Math.max(1, Number(pinHoursLimit) || 8)),
        on_location_available: pinOnLocation,
        delivery_available: pinDelivery,
        linked_listing_id: pinLinkedListingId || undefined,
        image_urls: pinImageUrl.trim() ? [pinImageUrl.trim()] : [],
        video_url: pinVideoUrl.trim() || undefined,
        evidence_link: pinEvidenceUrl.trim() || undefined,
        contact_info: pinContact.trim() || undefined,
      });
      if (saved) {
        setSelectedPinId(saved.id);
        setShowEditor(false);
        setPickingCoords(false);
      }
    } finally {
      setSavingPin(false);
    }
  };

  const selectedTrust = useMemo(() => {
    if (!selectedPin) return null;
    return computeRecognitionTrust(
      selectedPin.owner_uid,
      recognitionVotes,
      selectedPin.categories?.[0]
    );
  }, [selectedPin, recognitionVotes]);

  const selectedPinDemands = useMemo(() => {
    if (!selectedPin) return [];
    return serviceDemands.filter((d) => d.target_id === selectedPin.id);
  }, [serviceDemands, selectedPin]);

  const myDemandOnSelected = useMemo(() => {
    if (!selectedPin || !firebaseUser) return undefined;
    return serviceDemands.find(
      (d) =>
        d.target_id === selectedPin.id &&
        d.requester_uid.toUpperCase() === currentProfile.universal_id.toUpperCase()
    );
  }, [serviceDemands, selectedPin, firebaseUser, currentProfile.universal_id]);

  const selectedLinkedListing = useMemo(
    () => (selectedPin?.linked_listing_id ? listings.find((l) => l.id === selectedPin.linked_listing_id) : undefined),
    [selectedPin, listings]
  );

  const visibleCategoryButtons = showAllCategoryFilters
    ? FRONT_PAGE_22_CATEGORIES
    : FRONT_PAGE_22_CATEGORIES.slice(0, 11);

  const useInteractiveMap = Boolean(apiKey) && !mapsQuotaError;

  return (
    <section className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-5">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-[#B88B1E] dark:text-[#D4AF37]">
            <Globe className="w-4 h-4" />
            <span>Global Cooperative Work &amp; Service Availability Map · 22 Categories</span>
          </div>
          <h2 className="font-cinzel text-xl font-bold text-stone-900 dark:text-stone-100">
            Examine Online Providers, Add Demand, Recognize, or Order
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Every Individual or Cooperative Entity pin shows online availability (up to 12h/day), Recognition Trust hourly Karam rate, and On Location or Delivery coverage.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => (showEditor ? setShowEditor(false) : openNewPinForm())}
            className="px-3.5 py-2 rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 whitespace-nowrap"
          >
            {showEditor ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            {showEditor ? 'Close Pin Form' : 'Publish Work Location Pin'}
          </button>
        </div>
      </div>

      {/* Collapsible Publish / Edit Pin Form */}
      {showEditor && (
        <form
          onSubmit={handleSavePin}
          className="p-4 rounded-xl bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-4 text-xs"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
              {editingPinId ? 'Update Work Location Pin' : 'Publish New Online Work Location Pin'}
            </h3>
            <span className="text-[11px] text-stone-500 dark:text-stone-400">
              Daily work availability capped at 12 hours/day
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">
                Availability Mode
              </label>
              <select
                value={actorMode}
                onChange={(e) => {
                  const next = e.target.value as 'Individual' | 'Entity';
                  setActorMode(next);
                  if (next === 'Entity' && !selectedEntityId && controlledEntities[0]) {
                    setSelectedEntityId(controlledEntities[0].id);
                  }
                }}
                className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B] text-stone-900 dark:text-stone-100"
              >
                <option value="Individual">Individual ({currentProfile.universal_id})</option>
                <option value="Entity" disabled={controlledEntities.length === 0}>
                  Cooperative Entity ({controlledEntities.length} controlled)
                </option>
              </select>
            </div>

            {actorMode === 'Entity' && (
              <div>
                <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">
                  Controlled Entity
                </label>
                <select
                  value={selectedEntityId}
                  onChange={(e) => setSelectedEntityId(e.target.value)}
                  required={actorMode === 'Entity'}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B] text-stone-900 dark:text-stone-100"
                >
                  {controlledEntities.map((ent) => (
                    <option key={ent.id} value={ent.id}>
                      {ent.entity_code} · {ent.name} ({ent.entity_type})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className={actorMode === 'Entity' ? '' : 'sm:col-span-2'}>
              <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">
                Pin Service / Workshop Title
              </label>
              <input
                type="text"
                required
                value={pinTitle}
                onChange={(e) => setPinTitle(e.target.value)}
                placeholder="e.g. Solar Microgrid Installation & Neighborhood Advisory"
                className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B] text-stone-900 dark:text-stone-100"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="font-medium text-stone-600 dark:text-stone-300">
                Service Categories (Select from all 22 categories · {pinCategories.length} selected)
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {FRONT_PAGE_22_CATEGORIES.map((cat) => {
                const active = pinCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleFormCategory(cat)}
                    className={`px-2.5 py-1 text-[11px] rounded-md border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 border-[#B88B1E] dark:border-[#D4AF37] font-semibold'
                        : 'border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:border-[#B88B1E]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">
              Work Description &amp; Inspection Scope
            </label>
            <textarea
              rows={2}
              required
              value={pinDescription}
              onChange={(e) => setPinDescription(e.target.value)}
              placeholder="Describe the services or products people can examine, demand, recognize, or order..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B] text-stone-900 dark:text-stone-100"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">Country</label>
              <input
                type="text"
                required
                value={pinCountry}
                onChange={(e) => setPinCountry(e.target.value)}
                placeholder="Country"
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">City</label>
              <input
                type="text"
                required
                value={pinCity}
                onChange={(e) => setPinCity(e.target.value)}
                placeholder="City"
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">District</label>
              <input
                type="text"
                value={pinDistrict}
                onChange={(e) => setPinDistrict(e.target.value)}
                placeholder="Neighborhood / District"
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">
                Daily Hours Limit (1–12h)
              </label>
              <input
                type="number"
                min={1}
                max={12}
                step={0.5}
                required
                value={pinHoursLimit}
                onChange={(e) => setPinHoursLimit(Number(e.target.value))}
                className="w-full px-3 py-1.5 text-xs font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">Latitude</label>
              <input
                type="number"
                step="0.0001"
                required
                value={pinLat}
                onChange={(e) => setPinLat(Number(e.target.value))}
                className="w-full px-3 py-1.5 text-xs font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">Longitude</label>
              <input
                type="number"
                step="0.0001"
                required
                value={pinLng}
                onChange={(e) => setPinLng(Number(e.target.value))}
                className="w-full px-3 py-1.5 text-xs font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">Address Label</label>
              <input
                type="text"
                value={pinAddress}
                onChange={(e) => setPinAddress(e.target.value)}
                placeholder="Workshop / Clinic street..."
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setPickingCoords((v) => !v);
                if (!pickingCoords) {
                  pushToast('success', 'Click anywhere on the map below to set pin coordinates.');
                }
              }}
              className={`px-3 py-2 rounded-lg border font-medium whitespace-nowrap ${
                pickingCoords
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:border-[#B88B1E]'
              }`}
            >
              {pickingCoords ? 'Click Map Now...' : 'Pick Location on Map'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">
                Linked Marketplace Listing (Optional)
              </label>
              <select
                value={pinLinkedListingId}
                onChange={(e) => setPinLinkedListingId(e.target.value)}
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
              >
                <option value="">None (Direct Service Only)</option>
                {myListings.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.listing_code} · {l.title} ({l.price_points} KRM)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">
                Work / Product Image URL (Optional)
              </label>
              <input
                type="text"
                value={pinImageUrl}
                onChange={(e) => setPinImageUrl(e.target.value)}
                placeholder="https://... or /src/assets/..."
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">
                Demo Video or Evidence URL (Optional)
              </label>
              <input
                type="url"
                value={pinVideoUrl}
                onChange={(e) => setPinVideoUrl(e.target.value)}
                placeholder="https://youtube.com/..."
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-stone-700 dark:text-stone-200">
                <input
                  type="checkbox"
                  checked={pinOnline}
                  onChange={(e) => setPinOnline(e.target.checked)}
                />
                <span>Available Online Now</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-stone-700 dark:text-stone-200">
                <input
                  type="checkbox"
                  checked={pinOnLocation}
                  onChange={(e) => setPinOnLocation(e.target.checked)}
                />
                <span>On Location Service / Pickup</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-stone-700 dark:text-stone-200">
                <input
                  type="checkbox"
                  checked={pinDelivery}
                  onChange={(e) => setPinDelivery(e.target.checked)}
                />
                <span>Delivery Available (via Logistics)</span>
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowEditor(false);
                  setPickingCoords(false);
                }}
                className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingPin}
                className="px-4 py-1.5 rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold disabled:opacity-50"
              >
                {savingPin ? 'Saving Pin...' : editingPinId ? 'Save Pin Updates' : 'Publish Map Pin'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Search & Multi-Facet Filters */}
      <div className="space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-stone-400 absolute start-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search providers, entities, cities, countries, or UID..."
              className="w-full ps-9 pe-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] text-stone-900 dark:text-stone-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-stone-100 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 text-xs">
              {(['All', 'Individual', 'Entity'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setActorFilter(mode)}
                  className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors ${
                    actorFilter === mode
                      ? 'bg-white dark:bg-[#1D222C] text-stone-900 dark:text-stone-100 shadow-sm'
                      : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-stone-100 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 text-xs">
              {(['All', 'On Location', 'Delivery'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFulfillmentFilter(mode)}
                  className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors ${
                    fulfillmentFilter === mode
                      ? 'bg-white dark:bg-[#1D222C] text-stone-900 dark:text-stone-100 shadow-sm'
                      : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setOnlineOnly((v) => !v)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap transition-colors ${
                onlineOnly
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:border-emerald-600'
              }`}
            >
              {onlineOnly ? 'Online Only: Active' : 'Online Only'}
            </button>
          </div>
        </div>

        {/* Interactive 22-Category Filter Bar */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCategories([])}
            className={`px-2.5 py-1 rounded-md border text-[11px] font-medium whitespace-nowrap transition-colors ${
              selectedCategories.length === 0
                ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 border-stone-900 dark:border-stone-100'
                : 'border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:border-[#B88B1E]'
            }`}
          >
            All 22 Categories ({mapPins.length})
          </button>
          {visibleCategoryButtons.map((cat) => {
            const active = selectedCategories.includes(cat);
            return (
              <button
                key={cat}
                type="button"
                onClick={() => toggleCategoryFilter(cat)}
                className={`px-2.5 py-1 rounded-md border text-[11px] font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 border-[#B88B1E] dark:border-[#D4AF37]'
                    : 'border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300 hover:border-[#B88B1E]'
                }`}
              >
                {cat}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setShowAllCategoryFilters((v) => !v)}
            className="px-2.5 py-1 text-[11px] font-semibold text-[#B88B1E] dark:text-[#D4AF37] hover:underline whitespace-nowrap"
          >
            {showAllCategoryFilters
              ? 'Show Fewer Categories'
              : `Show All 22 Categories (+${FRONT_PAGE_22_CATEGORIES.length - visibleCategoryButtons.length})`}
          </button>
        </div>
      </div>

      {/* Main Split: Interactive Google Map + Selected Pin Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Map Canvas Column */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          {useInteractiveMap ? (
            <div className="w-full h-[460px] rounded-xl overflow-hidden border border-stone-200 dark:border-stone-800 bg-stone-100 dark:bg-[#0B0D10]">
              <APIProvider apiKey={apiKey} libraries={['marker']}>
                <GoogleMap
                  className="w-full h-full"
                  mapId="DEMO_MAP_ID"
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  defaultCenter={{ lat: 34, lng: 14 }}
                  defaultZoom={2.3}
                  gestureHandling="greedy"
                  onClick={(ev) => {
                    if (pickingCoords && ev.detail?.latLng) {
                      setPinLat(Number(ev.detail.latLng.lat.toFixed(4)));
                      setPinLng(Number(ev.detail.latLng.lng.toFixed(4)));
                      setPickingCoords(false);
                      pushToast('success', 'Coordinates updated from map click.');
                    }
                  }}
                >
                  {filteredPins.map((pin) => {
                    const isSelected = selectedPin?.id === pin.id;
                    const bg = !pin.online_available
                      ? '#64748b'
                      : pin.actor_mode === 'Entity'
                        ? '#B88B1E'
                        : '#059669';
                    return (
                      <AdvancedMarker
                        key={pin.id}
                        position={{ lat: pin.lat, lng: pin.lng }}
                        onClick={() => setSelectedPinId(pin.id)}
                        title={`${pin.title} (${pin.owner_uid})`}
                      >
                        <Pin
                          background={bg}
                          borderColor={isSelected ? '#111827' : '#ffffff'}
                          glyphColor="#ffffff"
                          scale={isSelected ? 1.2 : 1}
                        />
                      </AdvancedMarker>
                    );
                  })}
                </GoogleMap>
              </APIProvider>
            </div>
          ) : (
            <div className="w-full h-[460px] rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10] p-5 flex flex-col justify-between gap-4 overflow-y-auto">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                  {mapsQuotaError
                    ? 'Interactive map tiles temporarily unavailable due to Google Maps quota limit.'
                    : 'Interactive map key not configured — browsing regional pin directory.'}
                </p>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Select any active Individual or Cooperative Entity work location below to inspect ratings, demand, and delivery options.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredPins.map((pin) => (
                  <button
                    key={pin.id}
                    type="button"
                    onClick={() => setSelectedPinId(pin.id)}
                    className={`text-left p-3 rounded-lg border transition-colors ${
                      selectedPin?.id === pin.id
                        ? 'border-[#B88B1E] dark:border-[#D4AF37] bg-white dark:bg-[#12151B]'
                        : 'border-stone-200 dark:border-stone-800 bg-white/70 dark:bg-[#12151B]/60 hover:border-stone-400'
                    }`}
                  >
                    <p className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                      {pin.title}
                    </p>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                      {pin.actor_mode === 'Entity' ? pin.entity_name : pin.owner_uid} · {pin.city}, {pin.country} ·{' '}
                      <span className={pin.online_available ? 'text-emerald-700 dark:text-emerald-400 font-medium' : ''}>
                        {pin.online_available ? 'Online' : 'Offline'}
                      </span>
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Compact Legend & Quick Pin Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500 dark:text-stone-400">
            <div className="flex flex-wrap items-center gap-3">
              <span>Showing {filteredPins.length} of {mapPins.length} work pins</span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-medium">Emerald: Online Individual</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#B88B1E] dark:text-[#D4AF37] font-medium">Gold: Online Entity</span>
              <span aria-hidden="true">·</span>
              <span>Slate: Offline</span>
            </div>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            {filteredPins.map((pin) => (
              <button
                key={pin.id}
                type="button"
                onClick={() => setSelectedPinId(pin.id)}
                className={`px-3 py-1.5 rounded-lg border text-xs shrink-0 transition-colors text-left ${
                  selectedPin?.id === pin.id
                    ? 'border-[#B88B1E] dark:border-[#D4AF37] bg-[#B88B1E]/10 dark:bg-[#D4AF37]/10 text-stone-900 dark:text-stone-100 font-semibold'
                    : 'border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300 hover:border-stone-400'
                }`}
              >
                <span className="block truncate max-w-[180px]">{pin.title}</span>
                <span className="text-[10px] text-stone-500 font-mono-tabular">
                  {pin.city} · {pin.daily_hours_limit}h/day · {pin.online_available ? 'Online' : 'Offline'}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Selected Pin Inspector Column */}
        <div className="lg:col-span-5 bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 rounded-xl p-5 flex flex-col justify-between gap-4">
          {selectedPin ? (
            <>
              <div className="space-y-4">
                {/* Media Preview */}
                {selectedPin.image_urls?.[0] && (
                  <div className="aspect-video w-full rounded-lg overflow-hidden bg-stone-200 dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
                    <img
                      src={normalizeMediaImageUrl(selectedPin.image_urls[0]) || selectedPin.image_urls[0]}
                      alt={selectedPin.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                {/* Title & Quiet Metadata */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] text-stone-500 dark:text-stone-400">
                    <span className="font-mono-tabular">{selectedPin.pin_code}</span>
                    <span className={selectedPin.online_available ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-stone-500'}>
                      {selectedPin.online_available ? 'Online Now' : 'Currently Offline'} · Max {selectedPin.daily_hours_limit}h/day
                    </span>
                  </div>

                  <h3 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                    {selectedPin.title}
                  </h3>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600 dark:text-stone-300">
                    {selectedPin.actor_mode === 'Entity' ? (
                      <span className="inline-flex items-center gap-1 font-medium text-[#B88B1E] dark:text-[#D4AF37]">
                        <Building2 className="w-3.5 h-3.5" />
                        {selectedPin.entity_name || selectedPin.entity_code} ({selectedPin.entity_type})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-medium">
                        <User className="w-3.5 h-3.5 text-[#B88B1E] dark:text-[#D4AF37]" />
                        Individual Provider
                      </span>
                    )}
                    <span aria-hidden="true">·</span>
                    <UserAvatar universalId={selectedPin.owner_uid} showName showUid />
                  </div>

                  <p className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {[selectedPin.district, selectedPin.city, selectedPin.country].filter(Boolean).join(', ')}
                    </span>
                  </p>
                </div>

                <p className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed">
                  {selectedPin.description}
                </p>

                {/* Categories + Delivery Modes as unboxed typographic metadata */}
                <div className="space-y-1 text-xs text-stone-600 dark:text-stone-300 border-t border-stone-200 dark:border-stone-800 pt-3">
                  <p>
                    <span className="font-medium text-stone-900 dark:text-stone-100">Categories:</span>{' '}
                    {(selectedPin.categories || []).join(' · ')}
                  </p>
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-stone-900 dark:text-stone-100">Fulfillment:</span>
                    <span>
                      {selectedPin.on_location_available ? 'On Location Supported' : 'Remote / Delivery Only'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {selectedPin.delivery_available ? 'Delivery Available (Logistics)' : 'No Delivery Dispatch'}
                    </span>
                  </p>
                </div>

                {/* Recognition Trust Majority Box */}
                {selectedTrust && (
                  <div className="p-3 rounded-lg bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-stone-900 dark:text-stone-100 inline-flex items-center gap-1.5">
                        <Award className="w-3.5 h-3.5 text-[#B88B1E] dark:text-[#D4AF37]" />
                        Recognition Trust Majority
                      </span>
                      <span className="font-mono-tabular font-bold text-[#B88B1E] dark:text-[#D4AF37]">
                        {selectedTrust.trustedHourlyKaram} KRM/hr
                      </span>
                    </div>
                    <p className="text-[11px] font-mono-tabular text-stone-600 dark:text-stone-300">
                      Appreciation {selectedTrust.majorityAppreciation}/10 ÷ Availability {selectedTrust.majorityAvailability}/10 · {selectedTrust.voteCount} peer recognition{selectedTrust.voteCount === 1 ? '' : 's'} ({selectedTrust.consensusSharePct}% consensus)
                    </p>
                    <p className="text-[11px] font-mono-tabular text-stone-500 dark:text-stone-400">
                      Demand List Requests: {selectedPinDemands.length} · Daily Cap: {selectedPin.daily_hours_limit}h/day
                    </p>
                  </div>
                )}

                {/* External / Video links */}
                {selectedPin.video_url && sanitizeExternalLink(selectedPin.video_url) && !getEmbeddableVideoUrl(selectedPin.video_url) && (
                  <a
                    href={sanitizeExternalLink(selectedPin.video_url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#B88B1E] dark:text-[#D4AF37] hover:underline"
                  >
                    <Video className="w-3.5 h-3.5" />
                    Watch Service Demo
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              {/* Action Buttons */}
              <div className="space-y-2.5 pt-3 border-t border-stone-200 dark:border-stone-800">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!firebaseUser) {
                        setAuthModalOpen(true);
                        return;
                      }
                      if (myDemandOnSelected) {
                        removeFromDemandList(myDemandOnSelected.id);
                      } else {
                        addToDemandList({
                          target_type: 'MapPin',
                          target_id: selectedPin.id,
                          target_title: selectedPin.title,
                          provider_uid: selectedPin.owner_uid,
                          category: selectedPin.categories?.[0] || FRONT_PAGE_22_CATEGORIES[0],
                        });
                      }
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
                      myDemandOnSelected
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 hover:opacity-90'
                    }`}
                  >
                    {myDemandOnSelected ? (
                      <>
                        <BookmarkCheck className="w-3.5 h-3.5" />
                        In Demand List ({selectedPinDemands.length})
                      </>
                    ) : (
                      <>
                        <BookmarkPlus className="w-3.5 h-3.5" />
                        + Demand List ({selectedPinDemands.length})
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setInspectedUid(selectedPin.owner_uid)}
                    className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-medium text-stone-800 dark:text-stone-100 hover:border-[#B88B1E] inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Award className="w-3.5 h-3.5 text-[#B88B1E] dark:text-[#D4AF37]" />
                    Examine &amp; Recognize
                  </button>

                  {selectedLinkedListing ? (
                    <button
                      type="button"
                      onClick={() => setActiveSection('marketplace')}
                      className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-medium text-stone-800 dark:text-stone-100 hover:border-[#B88B1E] inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <ShoppingBag className="w-3.5 h-3.5 text-[#B88B1E] dark:text-[#D4AF37]" />
                      Order ({selectedLinkedListing.price_points} KRM)
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActiveSection('ledger')}
                      className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-medium text-stone-800 dark:text-stone-100 hover:border-[#B88B1E] inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Clock className="w-3.5 h-3.5 text-[#B88B1E] dark:text-[#D4AF37]" />
                      Record Service
                    </button>
                  )}

                  {selectedPin.delivery_available && (
                    <button
                      type="button"
                      onClick={() => setActiveSection('marketplace')}
                      className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-[#B88B1E] inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Package className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      Logistics Delivery
                    </button>
                  )}
                </div>

                {canManagePin(selectedPin) && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-200 dark:border-stone-800 text-[11px]">
                    <button
                      type="button"
                      onClick={() => toggleMapPinOnline(selectedPin.id, !selectedPin.online_available)}
                      className="px-2.5 py-1 rounded border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:border-emerald-600 whitespace-nowrap"
                    >
                      {selectedPin.online_available ? 'Switch Offline' : 'Go Online Now'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditPinForm(selectedPin)}
                      className="px-2.5 py-1 rounded border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:border-[#B88B1E] inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <Edit3 className="w-3 h-3" /> Edit Pin
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteMapServicePin(selectedPin.id)}
                      className="px-2.5 py-1 rounded border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-400 hover:bg-rose-500/10 inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <Trash2 className="w-3 h-3" /> Remove
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-12 space-y-3">
              <MapPin className="w-6 h-6 text-stone-400" />
              <p className="text-xs text-stone-500 dark:text-stone-400">
                No work pins match your current category or availability filters.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategories([]);
                  setOnlineOnly(false);
                  setActorFilter('All');
                  setFulfillmentFilter('All');
                }}
                className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-200"
              >
                Reset Map Filters
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
