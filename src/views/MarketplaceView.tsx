import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Flag,
  Globe,
  Heart,
  Link2,
  MapPin,
  Play,
  Power,
  Plus,
  Receipt,
  Search,
  ShieldCheck,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { getEffectiveListingAvailability, useAlirada } from '../context/AliradaContext';
import { EXACT_22_SERVICE_CATEGORIES, LEVEL_1_SERVICE_CATEGORIES } from '../data/masterData';
import {
  computeListingDemandCount,
  isControllerOfProjectOrEntity,
  karamToUsd,
  matchesProfileAccount,
  resolveReceiptNumber,
} from '../lib/ledgerMath';
import { getEmbeddableVideoUrl, normalizeMediaImageUrl } from '../lib/mediaUtils';
import {
  AliradaProfile,
  DeliveryCoverageScope,
  Listing,
  LogisticsProvider,
  Order,
  PaymentModel,
} from '../types/alirada';
import { UserAvatar } from '../components/UserAvatar';

const extractListingArea = (
  listing: Listing,
  ownerProfile?: AliradaProfile
): { country: string; city: string } => {
  let country = (listing.country || '').trim();
  let city = (listing.city || '').trim();

  if ((!country || !city) && listing.location) {
    const cleanedLoc = listing.location.replace(/\s*&\s*Remote/gi, '').trim();
    const parts = cleanedLoc
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length >= 2) {
      if (!country) country = parts[parts.length - 1];
      if (!city) city = parts[parts.length - 2];
    } else if (parts.length === 1 && !city && !country) {
      city = parts[0];
    }
  }

  if (!country && ownerProfile?.country) country = ownerProfile.country.trim();
  if (!city && ownerProfile?.city) city = ownerProfile.city.trim();

  return { country, city };
};

const matchesLogisticsForListing = (
  provider: LogisticsProvider,
  listing: Listing,
  area: { country: string; city: string }
): boolean => {
  if (!provider.active) return false;

  const listingCat = (listing.category || '').trim().toLowerCase();
  const providerCats = (provider.delivered_categories || []).map((c) => c.trim().toLowerCase());
  const categoryMatches =
    providerCats.length === 0 ||
    providerCats.includes('all') ||
    providerCats.includes(listingCat);
  if (!categoryMatches) return false;

  if (provider.coverage_scope === 'Global') return true;

  const areaPool = [
    provider.country,
    provider.city,
    provider.district,
    ...(provider.coverage_areas || []),
  ]
    .map((x) => (x || '').trim().toLowerCase())
    .filter(Boolean);

  if (provider.coverage_scope === 'Country') {
    if (!area.country) return true;
    return areaPool.includes(area.country.toLowerCase());
  }

  if (provider.coverage_scope === 'City' || provider.coverage_scope === 'District') {
    if (area.city && areaPool.includes(area.city.toLowerCase())) return true;
    if (area.country && areaPool.includes(area.country.toLowerCase())) return true;
    return !area.city && !area.country;
  }

  return true;
};

export const MarketplaceView: React.FC = () => {
  const {
    isLiveFirestore,
    currentProfile,
    myObligationBoundary,
    isAdmin,
    profiles,
    entities,
    listings,
    projects,
    orders,
    deliveries,
    transactionRefs,
    serviceDemands,
    logisticsProviders,
    systemConfig,
    setAuthModalOpen,
    pushToast,
    createListing,
    deactivateListing,
    deleteListing,
    placeOrder,
    confirmOrderDelivery,
    cancelPendingOrder,
    adminResolveObligation,
    addToDemandList,
    removeFromDemandList,
    saveLogisticsProvider,
    toggleLogisticsProviderActive,
    deleteLogisticsProvider,
    assignOrderLogistics,
    payLogisticsFeeOnDelivery,
    confirmLogisticsDeliveryCompletion,
    openUnifiedLedger,
    setInspectedUid,
    setReportModalTarget,
    setActiveCheckoutRefCode,
  } = useAlirada();

  const [subTab, setSubTab] = useState<'browse' | 'orders' | 'logistics'>('browse');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'All' | 'Product' | 'Service' | 'Course'>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [activeOnly, setActiveOnly] = useState<boolean>(true);
  const [areaScope, setAreaScope] = useState<'global' | 'country' | 'city'>('global');
  const [countryFilter, setCountryFilter] = useState<string>('');
  const [cityFilter, setCityFilter] = useState<string>('');
  const [carouselIdx, setCarouselIdx] = useState<Record<string, number>>({});
  const [expandedDeliveryCardIds, setExpandedDeliveryCardIds] = useState<Record<string, boolean>>({});
  const [expandedOrderDeliveryIds, setExpandedOrderDeliveryIds] = useState<Record<string, boolean>>({});
  const [orderAssignProviderMap, setOrderAssignProviderMap] = useState<Record<string, string>>({});

  // Modals & Submit Locks
  const [createOpen, setCreateOpen] = useState(false);
  const [orderModalListing, setOrderModalListing] = useState<Listing | null>(null);
  const [videoModalUrl, setVideoModalUrl] = useState<string | null>(null);
  const [deliveryModalOrder, setDeliveryModalOrder] = useState<Order | null>(null);
  const [submittingCreate, setSubmittingCreate] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [submittingDelivery, setSubmittingDelivery] = useState(false);
  const [togglingDeactivateId, setTogglingDeactivateId] = useState<string | null>(null);

  // Create Listing Form
  const [newType, setNewType] = useState<'Product' | 'Service' | 'Course'>('Product');
  const [newCategory, setNewCategory] = useState(
    LEVEL_1_SERVICE_CATEGORIES[0] || systemConfig.custom_categories[0] || 'Housing & Assets'
  );
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newHours, setNewHours] = useState(6);
  const [newHardship, setNewHardship] = useState(5);
  const [newPaymentModel, setNewPaymentModel] = useState<PaymentModel>('One-Time');
  const [newEndDate, setNewEndDate] = useState('');
  const [newCountry, setNewCountry] = useState(currentProfile.country || '');
  const [newCity, setNewCity] = useState(currentProfile.city || '');
  const [newLocation, setNewLocation] = useState('');
  const [newMapLink, setNewMapLink] = useState('');
  const [newLat, setNewLat] = useState('');
  const [newLng, setNewLng] = useState('');
  const [newOnLocationAvailable, setNewOnLocationAvailable] = useState(true);
  const [newDeliveryAvailable, setNewDeliveryAvailable] = useState(false);
  const [newServiceHoursLimit, setNewServiceHoursLimit] = useState(8);
  const [newDeliveryCategories, setNewDeliveryCategories] = useState<string[]>([]);
  const [newImagesRaw, setNewImagesRaw] = useState('/src/assets/images/listing_artisan_craft_1795619022780.jpg');
  const [newVideoUrl, setNewVideoUrl] = useState('');
  const [newLinkedProjectId, setNewLinkedProjectId] = useState('');

  // Order Confirmation Form
  const [orderQty, setOrderQty] = useState(1);
  const [orderMap, setOrderMap] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [orderDeliveryOption, setOrderDeliveryOption] = useState<'On Location' | 'Delivery Service'>('On Location');
  const [orderLogisticsProviderId, setOrderLogisticsProviderId] = useState('');

  // Delivery Confirmation Form
  const [delStatus, setDelStatus] = useState<'Delivered' | 'Partially Delivered' | 'Rejected'>('Delivered');
  const [delEvidence, setDelEvidence] = useState('');
  const [delNotes, setDelNotes] = useState('');
  const [delRejectionReason, setDelRejectionReason] = useState('');

  // Logistics Provider Registration / Edit Form
  const [editingLogisticsId, setEditingLogisticsId] = useState<string | null>(null);
  const [lpName, setLpName] = useState('');
  const [lpMode, setLpMode] = useState<'Individual' | 'Association'>('Individual');
  const [lpEntityId, setLpEntityId] = useState('');
  const [lpScope, setLpScope] = useState<DeliveryCoverageScope>('City');
  const [lpAreasRaw, setLpAreasRaw] = useState('');
  const [lpCountry, setLpCountry] = useState(currentProfile.country || '');
  const [lpCity, setLpCity] = useState(currentProfile.city || '');
  const [lpDistrict, setLpDistrict] = useState('');
  const [lpFeePoints, setLpFeePoints] = useState(2.5);
  const [lpCategories, setLpCategories] = useState<string[]>([
    EXACT_22_SERVICE_CATEGORIES[1] || 'Food & Agriculture',
  ]);
  const [lpVehicle, setLpVehicle] = useState('');
  const [lpNotes, setLpNotes] = useState('');
  const [lpActive, setLpActive] = useState(true);
  const [submittingLogistics, setSubmittingLogistics] = useState(false);

  const controlledEntities = useMemo(
    () =>
      entities.filter((ent) => {
        const uid = currentProfile.universal_id;
        return (
          isAdmin ||
          ent.ceo_uid === uid ||
          ent.founder_uid === uid ||
          ent.creator_uid === uid ||
          (ent.controlling_uids || []).includes(uid)
        );
      }),
    [entities, currentProfile.universal_id, isAdmin]
  );

  useEffect(() => {
    if (createOpen) {
      if (!newCountry && currentProfile.country) setNewCountry(currentProfile.country);
      if (!newCity && currentProfile.city) setNewCity(currentProfile.city);
    }
  }, [createOpen, currentProfile.country, currentProfile.city, newCountry, newCity]);

  const sortedLinkableProjects = useMemo(() => {
    return projects
      .filter((p) => {
        if (isAdmin) return true;
        const ent = p.entity_id ? entities.find((e) => e.id === p.entity_id) : undefined;
        return isControllerOfProjectOrEntity(currentProfile, p, ent);
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [projects, entities, currentProfile, isAdmin]);

  const profileByUid = useMemo(() => {
    const map = new Map<string, AliradaProfile>();
    profiles.forEach((p) => {
      map.set(p.universal_id, p);
    });
    return map;
  }, [profiles]);

  const level1ServiceCategories = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const pushUnique = (val?: string) => {
      const trimmed = (val || '').trim();
      if (!trimmed) return;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      list.push(trimmed);
    };
    LEVEL_1_SERVICE_CATEGORIES.forEach(pushUnique);
    systemConfig.custom_categories.forEach(pushUnique);
    listings.forEach((l) => pushUnique(l.category));
    return list;
  }, [systemConfig.custom_categories, listings]);

  const listingsWithArea = useMemo(
    () =>
      listings.map((l) => ({
        listing: l,
        area: extractListingArea(l, profileByUid.get(l.owner_uid)),
      })),
    [listings, profileByUid]
  );

  const availableCountries = useMemo(() => {
    const map = new Map<string, string>();
    listingsWithArea.forEach(({ area }) => {
      if (area.country) {
        const key = area.country.toLowerCase();
        if (!map.has(key)) map.set(key, area.country);
      }
    });
    profiles.forEach((p) => {
      const c = (p.country || '').trim();
      if (c && !map.has(c.toLowerCase())) map.set(c.toLowerCase(), c);
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [listingsWithArea, profiles]);

  const availableCities = useMemo(() => {
    const map = new Map<string, string>();
    const normCountry = countryFilter.trim().toLowerCase();
    listingsWithArea.forEach(({ area }) => {
      if (normCountry && area.country.toLowerCase() !== normCountry) return;
      if (area.city) {
        const key = area.city.toLowerCase();
        if (!map.has(key)) map.set(key, area.city);
      }
    });
    profiles.forEach((p) => {
      const pc = (p.country || '').trim().toLowerCase();
      const city = (p.city || '').trim();
      if (normCountry && pc !== normCountry) return;
      if (city && !map.has(city.toLowerCase())) map.set(city.toLowerCase(), city);
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [listingsWithArea, profiles, countryFilter]);

  const baseMatchedListings = useMemo(() => {
    const normCountry = countryFilter.trim().toLowerCase();
    const normCity = cityFilter.trim().toLowerCase();
    const q = search.trim().toLowerCase();

    return listingsWithArea.filter(({ listing: l, area }) => {
      if (activeOnly && getEffectiveListingAvailability(l) !== 'Active') return false;
      if (typeFilter !== 'All' && l.listing_type !== typeFilter) return false;

      const locLower = (l.location || '').toLowerCase();

      if (areaScope === 'country') {
        if (normCountry) {
          if (area.country.toLowerCase() !== normCountry && !locLower.includes(normCountry)) {
            return false;
          }
        } else if (!area.country) {
          return false;
        }
      } else if (areaScope === 'city') {
        if (normCountry && area.country.toLowerCase() !== normCountry && !locLower.includes(normCountry)) {
          return false;
        }
        if (normCity) {
          if (area.city.toLowerCase() !== normCity && !locLower.includes(normCity)) {
            return false;
          }
        } else if (!area.city) {
          return false;
        }
      }

      if (!q) return true;
      return (
        l.title.toLowerCase().includes(q) ||
        l.category.toLowerCase().includes(q) ||
        l.listing_code.toLowerCase().includes(q) ||
        l.description.toLowerCase().includes(q) ||
        l.owner_uid.toLowerCase().includes(q) ||
        area.country.toLowerCase().includes(q) ||
        area.city.toLowerCase().includes(q) ||
        locLower.includes(q)
      );
    });
  }, [listingsWithArea, activeOnly, typeFilter, areaScope, countryFilter, cityFilter, search]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    baseMatchedListings.forEach(({ listing }) => {
      const key = listing.category.trim().toLowerCase();
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return counts;
  }, [baseMatchedListings]);

  const filteredListingsWithArea = useMemo(() => {
    if (categoryFilter === 'ALL') return baseMatchedListings;
    const target = categoryFilter.trim().toLowerCase();
    return baseMatchedListings.filter(({ listing }) => listing.category.trim().toLowerCase() === target);
  }, [baseMatchedListings, categoryFilter]);

  const activeTotalCount = useMemo(
    () => listings.filter((l) => getEffectiveListingAvailability(l) === 'Active').length,
    [listings]
  );

  const handleSelectAreaScope = (scope: 'global' | 'country' | 'city') => {
    setAreaScope(scope);
    if (scope === 'global') {
      setCountryFilter('');
      setCityFilter('');
    } else if (scope === 'country') {
      setCityFilter('');
      if (!countryFilter && currentProfile.country) {
        setCountryFilter(currentProfile.country.trim());
      }
    } else if (scope === 'city') {
      if (!countryFilter && currentProfile.country) {
        setCountryFilter(currentProfile.country.trim());
      }
      if (!cityFilter && currentProfile.city) {
        setCityFilter(currentProfile.city.trim());
      }
    }
  };

  const resetMarketplaceFilters = () => {
    setSearch('');
    setTypeFilter('All');
    setCategoryFilter('ALL');
    setActiveOnly(true);
    setAreaScope('global');
    setCountryFilter('');
    setCityFilter('');
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingCreate) return;
    if (!newOnLocationAvailable && !newDeliveryAvailable) {
      pushToast('warning', 'Enable On Location, Delivery Service, or both.');
      return;
    }
    setSubmittingCreate(true);
    try {
      const imgs = newImagesRaw
        .split(',')
        .map((s) => normalizeMediaImageUrl(s.trim()))
        .filter(Boolean);
      const cleanCountry = newCountry.trim();
      const cleanCity = newCity.trim();
      const computedLocation =
        newLocation.trim() || [cleanCity, cleanCountry].filter(Boolean).join(', ');
      const parsedLat = Number(newLat);
      const parsedLng = Number(newLng);
      const clampedHoursLimit = Math.min(12, Math.max(1, Number(newServiceHoursLimit) || 8));
      const ok = await createListing({
        listing_type: newType,
        title: newTitle,
        category: newCategory,
        description: newDescription,
        country: cleanCountry || undefined,
        city: cleanCity || undefined,
        location: computedLocation,
        google_map_link: newMapLink,
        image_urls: imgs.length > 0 ? imgs : ['/src/assets/images/listing_solar_kit_1795619023780.jpg'],
        video_url: newVideoUrl,
        price_points: Number((newHours * newHardship).toFixed(2)),
        payment_model: newPaymentModel,
        end_date: newEndDate || undefined,
        linked_project_id: newLinkedProjectId || undefined,
        linked_entity_id:
          (newLinkedProjectId
            ? projects.find((p) => p.id === newLinkedProjectId)?.entity_id
            : undefined) || undefined,
        availability_status: 'Active',
        on_location_available: newOnLocationAvailable,
        delivery_available: newDeliveryAvailable,
        delivery_categories: newDeliveryAvailable
          ? newDeliveryCategories.length > 0
            ? newDeliveryCategories
            : [newCategory]
          : undefined,
        service_hours_limit: clampedHoursLimit,
        lat: newLat.trim() && Number.isFinite(parsedLat) ? parsedLat : undefined,
        lng: newLng.trim() && Number.isFinite(parsedLng) ? parsedLng : undefined,
      });
      if (ok) {
        setCreateOpen(false);
        setNewTitle('');
        setNewDescription('');
        setNewLocation('');
        setNewLinkedProjectId('');
        setNewDeliveryCategories([]);
      }
    } finally {
      setSubmittingCreate(false);
    }
  };

  const handleOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderModalListing || submittingOrder) return;
    const selectedProvider =
      orderDeliveryOption === 'Delivery Service' && orderLogisticsProviderId
        ? logisticsProviders.find((lp) => lp.id === orderLogisticsProviderId)
        : undefined;
    if (orderDeliveryOption === 'Delivery Service' && !selectedProvider) {
      pushToast('warning', 'Select an active Logistics Association / Provider for Delivery Service.');
      return;
    }
    setSubmittingOrder(true);
    try {
      const ord = await placeOrder({
        listing: orderModalListing,
        quantity: orderQty,
        google_map_link: orderMap,
        notes: orderNotes,
        delivery_option: orderDeliveryOption,
        logistics_provider: selectedProvider,
      });
      if (ord) {
        setOrderModalListing(null);
        setOrderQty(1);
        setOrderNotes('');
        setOrderLogisticsProviderId('');
      }
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleSaveLogistics = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingLogistics) return;
    setSubmittingLogistics(true);
    try {
      const parsedAreas = lpAreasRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const saved = await saveLogisticsProvider({
        id: editingLogisticsId || undefined,
        provider_name: lpName,
        provider_mode: lpMode,
        entity_id: lpMode === 'Association' ? lpEntityId || undefined : undefined,
        coverage_scope: lpScope,
        coverage_areas: parsedAreas,
        country: lpCountry.trim() || undefined,
        city: lpCity.trim() || undefined,
        district: lpDistrict.trim() || undefined,
        fee_points: Math.max(0.1, Number(lpFeePoints) || 1),
        delivered_categories:
          lpCategories.length > 0 ? lpCategories : [EXACT_22_SERVICE_CATEGORIES[0]],
        vehicle_or_method: lpVehicle,
        notes: lpNotes.trim() || undefined,
        active: lpActive,
      });
      if (saved) {
        setEditingLogisticsId(null);
        setLpName('');
        setLpVehicle('');
        setLpNotes('');
        setLpAreasRaw('');
      }
    } finally {
      setSubmittingLogistics(false);
    }
  };

  const handleDeliverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deliveryModalOrder || submittingDelivery) return;
    setSubmittingDelivery(true);
    try {
      const ok = await confirmOrderDelivery({
        order: deliveryModalOrder,
        status: delStatus,
        evidence: delEvidence,
        notes: delNotes,
        rejection_reason: delRejectionReason,
      });
      if (ok) {
        setDeliveryModalOrder(null);
        setDelNotes('');
        setDelRejectionReason('');
        setDelEvidence('');
      }
    } finally {
      setSubmittingDelivery(false);
    }
  };

  const stepCarousel = (listingId: string, total: number, delta: number) => {
    setCarouselIdx((prev) => {
      const cur = prev[listingId] || 0;
      return { ...prev, [listingId]: (cur + delta + total) % total };
    });
  };

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-cinzel text-2xl font-bold text-stone-900 dark:text-stone-100">
            Marketplace & Delivery Settlement
          </h1>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            22 Service Categories · Karam-anchored pricing, Demand List, On-Location pickup & Logistics Delivery Associations
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-stone-100 dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-lg">
            {(
              [
                ['browse', 'Browse Listings'],
                ['orders', `Orders & Delivery (${orders.length})`],
                [
                  'logistics',
                  `Logistics & Delivery (${logisticsProviders.filter((lp) => lp.active).length})`,
                ],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setSubTab(k)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  subTab === k
                    ? 'bg-white dark:bg-[#1D222C] text-stone-900 dark:text-stone-100 shadow-sm'
                    : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              if (!isLiveFirestore) {
                setAuthModalOpen(true);
                pushToast('warning', 'Please sign in with a verified email account to publish a listing.');
                return;
              }
              setCreateOpen(true);
            }}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 hover:opacity-90 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Publish Listing
          </button>
        </div>
      </div>

      {subTab === 'browse' && (
        <>
          {/* Filter Bar */}
          <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-stone-400 absolute start-3 top-2.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search products, services, courses, cities, codes..."
                  className="w-full ps-9 pe-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] text-stone-900 dark:text-stone-100"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {/* Listing Type Filter */}
                <div className="flex items-center gap-1 p-1 bg-stone-100 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 rounded-lg">
                  {(['All', 'Product', 'Service', 'Course'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTypeFilter(t)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        typeFilter === t
                          ? 'bg-white dark:bg-[#1D222C] text-stone-900 dark:text-stone-100 shadow-sm'
                          : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>

                {/* Active Listings Only Toggle */}
                <button
                  type="button"
                  onClick={() => setActiveOnly((prev) => !prev)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    activeOnly
                      ? 'bg-emerald-500/10 border-emerald-600/40 text-emerald-700 dark:text-emerald-400'
                      : 'bg-stone-100 dark:bg-[#0B0D10] border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300'
                  }`}
                  title="Show active listings only or include deactivated listings"
                >
                  {activeOnly && <Check className="w-3.5 h-3.5" />}
                  <span>
                    {activeOnly
                      ? `Active Listings Only (${activeTotalCount})`
                      : `All Statuses (${listings.length})`}
                  </span>
                </button>
              </div>
            </div>

            {/* Area Scope Filter: Global / Country / City */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-stone-200/80 dark:border-stone-800">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400 inline-flex items-center gap-1">
                  <Globe className="w-3.5 h-3.5 text-[#B88B1E] dark:text-[#D4AF37]" />
                  Area Scope:
                </span>
                <div className="flex items-center gap-1 p-1 bg-stone-100 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 rounded-lg">
                  {(
                    [
                      ['global', 'Global'],
                      ['country', 'Country'],
                      ['city', 'City'],
                    ] as const
                  ).map(([scopeKey, scopeLabel]) => (
                    <button
                      key={scopeKey}
                      type="button"
                      onClick={() => handleSelectAreaScope(scopeKey)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        areaScope === scopeKey
                          ? 'bg-white dark:bg-[#1D222C] text-stone-900 dark:text-stone-100 shadow-sm'
                          : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                      }`}
                    >
                      {scopeLabel}
                    </button>
                  ))}
                </div>

                {(areaScope === 'country' || areaScope === 'city') && (
                  <select
                    aria-label="Filter by country"
                    value={countryFilter}
                    onChange={(e) => {
                      setCountryFilter(e.target.value);
                      setCityFilter('');
                    }}
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] text-stone-900 dark:text-stone-100"
                  >
                    <option value="">All Countries</option>
                    {availableCountries.map((country) => (
                      <option key={country} value={country}>
                        {country}
                      </option>
                    ))}
                  </select>
                )}

                {areaScope === 'city' && (
                  <select
                    aria-label="Filter by city"
                    value={cityFilter}
                    onChange={(e) => setCityFilter(e.target.value)}
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] text-stone-900 dark:text-stone-100"
                  >
                    <option value="">All Cities</option>
                    {availableCities.map((city) => (
                      <option key={city} value={city}>
                        {city}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex items-center gap-2 text-[11px] text-stone-500 dark:text-stone-400">
                <span>
                  Showing {filteredListingsWithArea.length} of {listings.length} listings
                </span>
                {(search ||
                  typeFilter !== 'All' ||
                  categoryFilter !== 'ALL' ||
                  !activeOnly ||
                  areaScope !== 'global') && (
                  <button
                    type="button"
                    onClick={resetMarketplaceFilters}
                    className="text-[#B88B1E] dark:text-[#D4AF37] hover:underline font-medium"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            {/* Level-1 Service Categories */}
            <div className="pt-2 border-t border-stone-200/80 dark:border-stone-800 space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">
                  Service Categories (Level 1)
                </span>
                <select
                  aria-label="Select Level 1 service category"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="sm:hidden w-full px-2.5 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] text-stone-900 dark:text-stone-100"
                >
                  <option value="ALL">All Categories ({baseMatchedListings.length})</option>
                  {level1ServiceCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat} ({categoryCounts.get(cat.toLowerCase()) || 0})
                    </option>
                  ))}
                </select>
              </div>
              <div className="hidden sm:flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('ALL')}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                    categoryFilter === 'ALL'
                      ? 'bg-[#B88B1E] dark:bg-[#D4AF37] border-[#B88B1E] dark:border-[#D4AF37] text-white dark:text-stone-950 font-semibold'
                      : 'bg-stone-50 dark:bg-[#0B0D10] border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300 hover:border-stone-400 dark:hover:border-stone-600'
                  }`}
                >
                  All Categories ({baseMatchedListings.length})
                </button>
                {level1ServiceCategories.map((cat) => {
                  const count = categoryCounts.get(cat.toLowerCase()) || 0;
                  const isSelected = categoryFilter.toLowerCase() === cat.toLowerCase();
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(isSelected ? 'ALL' : cat)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                        isSelected
                          ? 'bg-[#B88B1E] dark:bg-[#D4AF37] border-[#B88B1E] dark:border-[#D4AF37] text-white dark:text-stone-950 font-semibold'
                          : count > 0
                            ? 'bg-stone-50 dark:bg-[#0B0D10] border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-200 hover:border-[#B88B1E] dark:hover:border-[#D4AF37]'
                            : 'bg-stone-50/50 dark:bg-[#0B0D10]/50 border-stone-200/70 dark:border-stone-800/70 text-stone-400 dark:text-stone-500 hover:text-stone-700 dark:hover:text-stone-300'
                      }`}
                    >
                      {cat} ({count})
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Listing Cards */}
          {filteredListingsWithArea.length === 0 ? (
            <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-10 text-center space-y-3">
              <p className="text-sm font-medium text-stone-700 dark:text-stone-200">
                No listings match the selected Level-1 category, status, or area scope filters.
              </p>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Active filters: {activeOnly ? 'Active Only' : 'All Statuses'} ·{' '}
                {categoryFilter === 'ALL' ? 'All Categories' : categoryFilter} · Scope:{' '}
                {areaScope === 'global'
                  ? 'Global'
                  : areaScope === 'country'
                    ? countryFilter || 'All Countries'
                    : [cityFilter || 'All Cities', countryFilter].filter(Boolean).join(', ')}
              </p>
              <button
                type="button"
                onClick={resetMarketplaceFilters}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950"
              >
                Reset Marketplace Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {filteredListingsWithArea.map(({ listing: item, area }) => {
              const images = item.image_urls.length > 0 ? item.image_urls : [];
              const idx = carouselIdx[item.id] || 0;
              const currentImg = images[idx] ? normalizeMediaImageUrl(images[idx]) : '';
              const orderDemand = computeListingDemandCount(item.id, orders);
              const listDemands = serviceDemands.filter((d) => d.target_id === item.id);
              const myDemandItem = listDemands.find(
                (d) => d.requester_uid === currentProfile.universal_id
              );
              const demand = orderDemand + listDemands.length;
              const effectiveAvailability = getEffectiveListingAvailability(item);
              const isDeactivated = effectiveAvailability === 'Deactivated';
              const isOwn = matchesProfileAccount(currentProfile, item.owner_auth_uid, item.owner_uid);
              const videoEmbed = getEmbeddableVideoUrl(item.video_url);
              const linkedProject = item.linked_project_id
                ? projects.find((p) => p.id === item.linked_project_id)
                : undefined;
              const linkedEntity =
                (item.linked_entity_id
                  ? entities.find((e) => e.id === item.linked_entity_id)
                  : undefined) ||
                (linkedProject?.entity_id
                  ? entities.find((e) => e.id === linkedProject.entity_id)
                  : undefined);
              const isControllerBlocked = Boolean(
                (linkedProject || linkedEntity) &&
                  isControllerOfProjectOrEntity(currentProfile, linkedProject, linkedEntity)
              );
              const supportsOnLocation = item.on_location_available ?? true;
              const supportsDelivery = item.delivery_available ?? false;
              const matchingProviders = logisticsProviders.filter((lp) =>
                matchesLogisticsForListing(lp, item, area)
              );
              const isDeliveryExpanded = Boolean(expandedDeliveryCardIds[item.id]);

              return (
                <article
                  key={item.id}
                  className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    {/* Image Carousel */}
                    <div className="relative aspect-[4/3] bg-stone-200 dark:bg-[#0B0D10] overflow-hidden">
                      {currentImg ? (
                        <img
                          src={currentImg}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs text-stone-500">
                          {item.title}
                        </div>
                      )}

                      {images.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={() => stepCarousel(item.id, images.length, -1)}
                            className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80"
                            aria-label="Previous image"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => stepCarousel(item.id, images.length, 1)}
                            className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80"
                            aria-label="Next image"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </>
                      )}

                      {videoEmbed && (
                        <button
                          type="button"
                          onClick={() => setVideoModalUrl(videoEmbed)}
                          className="absolute bottom-2 right-2 px-2.5 py-1 rounded-md bg-black/75 text-white text-xs inline-flex items-center gap-1 hover:bg-black"
                        >
                          <Play className="w-3 h-3" /> Video
                        </button>
                      )}
                    </div>

                    <div className="p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <p className="text-stone-500 dark:text-stone-400">
                          {item.listing_type} · {item.category} · {item.listing_code} · Demand: {demand}
                        </p>
                        <span
                          className={
                            isDeactivated
                              ? 'text-rose-700 dark:text-rose-400 font-medium shrink-0'
                              : 'text-emerald-700 dark:text-emerald-400 font-medium shrink-0'
                          }
                        >
                          {effectiveAvailability}
                        </span>
                      </div>
                      <h3 className="text-base font-semibold text-stone-900 dark:text-stone-100 leading-snug">
                        {item.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-stone-500 dark:text-stone-400">
                        {(area.city || area.country || item.location) && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 shrink-0 text-[#B88B1E] dark:text-[#D4AF37]" />
                            {[area.city, area.country].filter(Boolean).join(', ') || item.location}
                          </span>
                        )}
                        <span>
                          {supportsOnLocation && supportsDelivery
                            ? 'On Location + Delivery Service'
                            : supportsDelivery
                              ? 'Delivery Service Available'
                              : 'On Location'}
                        </span>
                        {item.service_hours_limit && (
                          <span className="font-mono-tabular">
                            Max {Math.min(12, item.service_hours_limit)}h/day
                          </span>
                        )}
                      </div>
                      {(linkedProject || linkedEntity) && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {linkedProject && (
                            <span className="text-[11px] text-[#B88B1E] dark:text-[#D4AF37] inline-flex items-center gap-1">
                              <Link2 className="w-3 h-3" />
                              Project: {linkedProject.name} ({linkedProject.project_code})
                            </span>
                          )}
                          {linkedEntity && (
                            <span className="px-1.5 py-0.5 rounded bg-stone-100 dark:bg-stone-800 text-[10px] text-stone-700 dark:text-stone-300 inline-flex items-center gap-1">
                              <Building2 className="w-2.5 h-2.5 text-[#B88B1E] dark:text-[#D4AF37]" />
                              {linkedEntity.name} ({linkedEntity.entity_type} · {linkedEntity.verification_status})
                            </span>
                          )}
                        </div>
                      )}
                      <p className="text-xs text-stone-600 dark:text-stone-300 line-clamp-3 leading-relaxed">
                        {item.description}
                      </p>

                      {isDeactivated && (
                        <p className="text-[11px] text-amber-700 dark:text-amber-400 leading-relaxed">
                          Deactivated for new buyers — existing active orders & period end dates must still be fulfilled.
                        </p>
                      )}

                      <div className="flex items-center justify-between pt-1">
                        <UserAvatar universalId={item.owner_uid} showName showUid />
                        <div className="text-right">
                          <p className="text-lg font-mono-tabular font-bold text-[#B88B1E] dark:text-[#D4AF37]">
                            {item.price_points} KRM
                          </p>
                          <p className="text-[11px] font-mono-tabular text-stone-500 dark:text-stone-400">
                            ${karamToUsd(item.price_points, systemConfig).toFixed(2)} USD · {item.payment_model}
                            {item.end_date ? ` · Until ${item.end_date}` : ''}
                          </p>
                        </div>
                      </div>

                      {/* Collapsible Delivery Service & Logistics Providers Disclosure */}
                      {(supportsDelivery || matchingProviders.length > 0) && (
                        <div className="border border-stone-200 dark:border-stone-800 rounded-lg overflow-hidden">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedDeliveryCardIds((prev) => ({
                                ...prev,
                                [item.id]: !prev[item.id],
                              }))
                            }
                            className="w-full px-3 py-2 bg-stone-50 dark:bg-[#0B0D10] flex items-center justify-between text-[11px] font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-900"
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <Truck className="w-3.5 h-3.5 text-[#B88B1E] dark:text-[#D4AF37]" />
                              Delivery Service ({matchingProviders.length} matching{' '}
                              {matchingProviders.length === 1 ? 'provider' : 'providers'})
                            </span>
                            {isDeliveryExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5 text-stone-500" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5 text-stone-500" />
                            )}
                          </button>
                          {isDeliveryExpanded && (
                            <div className="p-3 bg-white dark:bg-[#12151B] border-t border-stone-200 dark:border-stone-800 space-y-2 text-[11px]">
                              <p className="text-stone-500 dark:text-stone-400">
                                Delivery settlement: select a provider at checkout · Buyer pays fee on delivery (`Paid On Delivery`) · Logistics Provider confirms completion.
                              </p>
                              {matchingProviders.length === 0 ? (
                                <p className="text-stone-500">
                                  No active Logistics Association covers {area.city || area.country || item.category} yet. Register one in Logistics &amp; Delivery.
                                </p>
                              ) : (
                                matchingProviders.map((lp) => (
                                  <div
                                    key={lp.id}
                                    className="p-2 rounded border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10] flex items-center justify-between gap-2"
                                  >
                                    <div className="min-w-0">
                                      <p className="font-semibold text-stone-900 dark:text-stone-100 truncate">
                                        {lp.provider_name} ({lp.provider_mode})
                                      </p>
                                      <p className="text-stone-500 dark:text-stone-400 truncate">
                                        {lp.coverage_scope}: {lp.coverage_areas.join(', ') || lp.city || lp.country || 'Global'} · {lp.vehicle_or_method}
                                      </p>
                                    </div>
                                    <div className="text-right shrink-0">
                                      <span className="block font-mono-tabular font-semibold text-[#B88B1E] dark:text-[#D4AF37]">
                                        {lp.fee_points} KRM
                                      </span>
                                      {!isOwn && !isControllerBlocked && !isDeactivated && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (!isLiveFirestore) {
                                              setAuthModalOpen(true);
                                              pushToast('warning', 'Please sign in with a verified email account to place an order.');
                                              return;
                                            }
                                            setOrderQty(1);
                                            setOrderMap('');
                                            setOrderNotes('');
                                            setOrderDeliveryOption('Delivery Service');
                                            setOrderLogisticsProviderId(lp.id);
                                            setOrderModalListing(item);
                                          }}
                                          className="text-[10px] font-semibold text-[#B88B1E] dark:text-[#D4AF37] hover:underline whitespace-nowrap"
                                        >
                                          Order w/ Provider →
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                ))
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {/* All Issued Transactions & Fulfillment Controls Under This Listing Card */}
                      {(() => {
                        const listingOrders = orders.filter(
                          (o) =>
                            o.listing_id === item.id ||
                            o.listing_code.toUpperCase() === item.listing_code.toUpperCase()
                        );
                        const listingRefs = transactionRefs.filter(
                          (r) =>
                            r.linked_listing_code &&
                            r.linked_listing_code.toUpperCase() === item.listing_code.toUpperCase()
                        );
                        if (
                          listingOrders.length === 0 &&
                          listingRefs.length === 0 &&
                          item.obligation_status !== 'HasObligations'
                        ) {
                          return null;
                        }
                        return (
                          <div className="mt-2 p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-2 text-[11px]">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="font-semibold text-stone-800 dark:text-stone-200">
                                Issued Transactions ({listingOrders.length} orders · {listingRefs.length} refs)
                              </span>
                              <div className="flex items-center gap-1.5">
                                {item.obligation_status === 'HasObligations' && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 font-mono-tabular text-[10px] font-semibold">
                                    HasObligations
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openUnifiedLedger({ search: item.listing_code })}
                                  className="text-[#B88B1E] dark:text-[#D4AF37] hover:underline font-medium"
                                >
                                  Unified Ledger →
                                </button>
                              </div>
                            </div>

                            {listingOrders.map((ord) => {
                              const rcp = resolveReceiptNumber(ord.receipt_number, ord.order_number);
                              const isAwaiting =
                                ord.delivery_status === 'Awaiting' &&
                                ord.order_status !== 'Completed' &&
                                ord.order_status !== 'Rejected' &&
                                ord.order_status !== 'Cancelled';
                              const isBuyer = ord.buyer_uid === currentProfile.universal_id;
                              const isSeller = ord.seller_uid === currentProfile.universal_id;
                              const isAssignedLogistics =
                                ord.logistics_provider_uid === currentProfile.universal_id;
                              const canPayDeliveryFee =
                                isAwaiting &&
                                isBuyer &&
                                ord.delivery_option === 'Delivery Service' &&
                                Boolean(ord.logistics_provider_id) &&
                                ord.delivery_payment_status === 'Pending On Delivery';
                              const canLogisticsConfirm =
                                isAwaiting &&
                                (isAssignedLogistics || isAdmin) &&
                                ord.delivery_option === 'Delivery Service' &&
                                ord.delivery_payment_status === 'Paid On Delivery' &&
                                ord.buyer_uid !== ord.logistics_provider_uid;

                              return (
                                <div
                                  key={ord.id}
                                  className="pt-1.5 border-t border-stone-200/70 dark:border-stone-800 flex flex-col gap-1"
                                >
                                  <div className="flex items-center justify-between gap-2 flex-wrap font-mono-tabular">
                                    <span className="font-semibold text-stone-900 dark:text-stone-100">
                                      {ord.order_number} ({rcp})
                                    </span>
                                    <span
                                      className={
                                        ord.delivery_status === 'Delivered'
                                          ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                          : isAwaiting
                                            ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                            : 'text-rose-700 dark:text-rose-400 font-semibold'
                                      }
                                    >
                                      {ord.delivery_status}
                                    </span>
                                  </div>
                                  <p className="text-stone-500 font-mono-tabular">
                                    {ord.buyer_uid} → {ord.seller_uid} · {ord.total_points} KRM ($
                                    {karamToUsd(ord.total_points, systemConfig).toFixed(2)} USD)
                                  </p>
                                  {ord.delivery_option === 'Delivery Service' && (
                                    <p className="text-stone-600 dark:text-stone-300">
                                      Delivery: {ord.logistics_provider_name || 'Unassigned'} · Fee:{' '}
                                      {ord.delivery_fee_points ?? 0} KRM ·{' '}
                                      <span className="font-semibold">
                                        {ord.delivery_payment_status || 'Pending On Delivery'}
                                      </span>
                                    </p>
                                  )}
                                  {isAwaiting && (
                                    <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                                      {isBuyer && ord.buyer_uid !== ord.seller_uid && (
                                        <button
                                          type="button"
                                          onClick={() => setDeliveryModalOrder(ord)}
                                          className="px-2 py-0.5 rounded bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold"
                                        >
                                          Confirm / Reject
                                        </button>
                                      )}
                                      {canPayDeliveryFee && (
                                        <button
                                          type="button"
                                          onClick={() => payLogisticsFeeOnDelivery(ord.id)}
                                          className="px-2 py-0.5 rounded bg-emerald-700 text-white font-semibold"
                                        >
                                          Paid On Delivery
                                        </button>
                                      )}
                                      {canLogisticsConfirm && (
                                        <button
                                          type="button"
                                          onClick={() => confirmLogisticsDeliveryCompletion(ord.id)}
                                          className="px-2 py-0.5 rounded bg-emerald-600 text-white font-semibold"
                                        >
                                          Confirm Logistics Delivered
                                        </button>
                                      )}
                                      {(isBuyer || isSeller || isAdmin) && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            cancelPendingOrder(
                                              ord.id,
                                              `Cancelled from listing card ${item.listing_code}`
                                            )
                                          }
                                          className="px-2 py-0.5 rounded border border-rose-400/60 text-rose-700 dark:text-rose-400 font-medium"
                                        >
                                          Cancel Pending
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}

                            {listingRefs.map((r) => (
                              <div
                                key={r.id}
                                className="pt-1.5 border-t border-stone-200/70 dark:border-stone-800 flex items-center justify-between gap-2 font-mono-tabular"
                              >
                                <span>
                                  {r.ref_code} ({r.ref_type}) · {r.points_amount} KRM · {r.status}
                                </span>
                                {(r.status === 'Open' || r.status === 'Pending') && (
                                  <button
                                    type="button"
                                    onClick={() => setActiveCheckoutRefCode(r.ref_code)}
                                    className="text-[#B88B1E] dark:text-[#D4AF37] hover:underline font-sans font-semibold"
                                  >
                                    Pay / Preview
                                  </button>
                                )}
                              </div>
                            ))}

                            {isAdmin &&
                              item.obligation_status === 'HasObligations' &&
                              listingOrders.every(
                                (o) =>
                                  o.delivery_status !== 'Awaiting' ||
                                  o.order_status === 'Cancelled' ||
                                  o.order_status === 'Rejected' ||
                                  o.order_status === 'Completed'
                              ) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    adminResolveObligation(
                                      'listing',
                                      item.id,
                                      'UNLOCK_ONLY',
                                      `Admin cleared stale obligation on ${item.listing_code}`
                                    )
                                  }
                                  className="mt-1 px-2.5 py-1 rounded bg-emerald-700 text-white font-semibold inline-flex items-center gap-1"
                                >
                                  <ShieldCheck className="w-3 h-3" /> Unlock Stale Listing Obligation
                                </button>
                              )}
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  {/* Card Action Bar */}
                  <div className="px-5 py-3.5 border-t border-stone-200 dark:border-stone-800 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {item.google_map_link && (
                        <a
                          href={item.google_map_link}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 text-stone-500 hover:text-stone-900 dark:hover:text-stone-100"
                          title="Open Location on Google Maps"
                        >
                          <MapPin className="w-4 h-4" />
                        </a>
                      )}
                      {!isOwn && !isControllerBlocked && (
                        <button
                          type="button"
                          onClick={() => {
                            if (!isLiveFirestore) {
                              setAuthModalOpen(true);
                              pushToast('warning', 'Please sign in to manage your Demand List.');
                              return;
                            }
                            if (myDemandItem) {
                              removeFromDemandList(myDemandItem.id);
                            } else {
                              addToDemandList({
                                target_type: 'Listing',
                                target_id: item.id,
                                target_title: item.title,
                                provider_uid: item.owner_uid,
                                category: item.category,
                              });
                            }
                          }}
                          className={`px-2 py-1 text-[11px] font-medium rounded-md border inline-flex items-center gap-1 whitespace-nowrap ${
                            myDemandItem
                              ? 'border-[#B88B1E] dark:border-[#D4AF37] bg-[#B88B1E]/10 dark:bg-[#D4AF37]/10 text-[#B88B1E] dark:text-[#D4AF37]'
                              : 'border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:border-[#B88B1E]'
                          }`}
                          title="Add or remove from your Karam Demand List"
                        >
                          <Heart className="w-3 h-3" />
                          {myDemandItem ? 'In Demand' : '+ Demand List'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setReportModalTarget({ type: 'Listing', id: item.listing_code })}
                        className="p-1.5 text-stone-400 hover:text-rose-600 dark:hover:text-rose-400"
                        title="Report Listing"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                      {(isOwn || isAdmin) && item.obligation_status === 'None' && (
                        <button
                          type="button"
                          onClick={() => deleteListing(item.id)}
                          className="p-1.5 text-stone-400 hover:text-rose-600 dark:hover:text-rose-400"
                          title="Delete Listing (No Obligations)"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap justify-end">
                      {(isOwn || isAdmin) && (
                        <button
                          type="button"
                          disabled={togglingDeactivateId === item.id}
                          onClick={async () => {
                            setTogglingDeactivateId(item.id);
                            try {
                              await deactivateListing(item.id, !isDeactivated);
                            } finally {
                              setTogglingDeactivateId(null);
                            }
                          }}
                          className={`px-3 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-50 ${
                            isDeactivated
                              ? 'border-emerald-600/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10'
                              : 'border-rose-600/40 text-rose-700 dark:text-rose-400 hover:bg-rose-500/10'
                          }`}
                          title="Deactivate or reactivate listing for new orders"
                        >
                          <Power className="w-3.5 h-3.5" />
                          {togglingDeactivateId === item.id
                            ? 'Updating...'
                            : isDeactivated
                              ? 'Reactivate'
                              : 'Deactivate'}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isOwn || isControllerBlocked || isDeactivated}
                        onClick={() => {
                          if (!isLiveFirestore) {
                            setAuthModalOpen(true);
                            pushToast('warning', 'Please sign in with a verified email account to place an order.');
                            return;
                          }
                          setOrderQty(1);
                          setOrderMap('');
                          setOrderNotes('');
                          setOrderDeliveryOption('On Location');
                          setOrderLogisticsProviderId('');
                          setOrderModalListing(item);
                        }}
                        title={
                          isControllerBlocked && !isOwn
                            ? 'Entity/Project controllers cannot self-order their Entity listings'
                            : isDeactivated
                              ? 'Listing is deactivated for new buyers'
                              : undefined
                        }
                        className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg disabled:opacity-40 whitespace-nowrap ${
                          isDeactivated
                            ? 'border border-stone-300 dark:border-stone-700 text-stone-500 dark:text-stone-400'
                            : 'bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 hover:opacity-90'
                        }`}
                      >
                        {isOwn
                          ? 'Your Listing'
                          : isControllerBlocked
                            ? 'Controller Blocked'
                            : isDeactivated
                              ? 'Deactivated'
                              : 'Order'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
          )}
        </>
      )}

      {subTab === 'orders' && (
        <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                Orders, C2P Payment Links &amp; Delivery Settlement
              </h2>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                Expand &quot;Delivery Service&quot; on any order to assign a Logistics Provider, mark Paid On Delivery (Buyer), or confirm completion (Logistics Provider).
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 dark:border-stone-800 text-stone-500 dark:text-stone-400">
                  <th className="py-2 pr-3 font-medium">Order &amp; Receipt #</th>
                  <th className="py-2 pr-3 font-medium">Listing</th>
                  <th className="py-2 pr-3 font-medium">C2P Ref &amp; Delivery Service</th>
                  <th className="py-2 pr-3 font-medium">Buyer</th>
                  <th className="py-2 pr-3 font-medium">Seller</th>
                  <th className="py-2 pr-3 text-right font-medium">Total</th>
                  <th className="py-2 pr-3 font-medium">Delivery Status</th>
                  <th className="py-2 text-right font-medium">Receiver &amp; Logistics Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-800/70">
                {orders.map((ord) => {
                  const isAwaiting =
                    ord.delivery_status === 'Awaiting' &&
                    ord.order_status !== 'Completed' &&
                    ord.order_status !== 'Rejected' &&
                    ord.order_status !== 'Cancelled';
                  const isBuyer = ord.buyer_uid === currentProfile.universal_id;
                  const isSeller = ord.seller_uid === currentProfile.universal_id;
                  const isAssignedLogistics =
                    ord.logistics_provider_uid === currentProfile.universal_id;
                  const canConfirmDelivery =
                    isAwaiting && isBuyer && ord.buyer_uid !== ord.seller_uid;
                  const canCancelOrder =
                    isAwaiting && (isBuyer || isSeller || isAdmin);
                  const canPayDeliveryFee =
                    isAwaiting &&
                    isBuyer &&
                    ord.delivery_option === 'Delivery Service' &&
                    Boolean(ord.logistics_provider_id) &&
                    ord.delivery_payment_status === 'Pending On Delivery';
                  const canConfirmLogistics =
                    isAwaiting &&
                    (isAssignedLogistics || isAdmin) &&
                    ord.delivery_option === 'Delivery Service' &&
                    ord.delivery_payment_status === 'Paid On Delivery' &&
                    ord.buyer_uid !== ord.logistics_provider_uid;
                  const receiptNo = resolveReceiptNumber(ord.receipt_number, ord.order_number);
                  const linkedDelivery = deliveries.find((d) => d.order_id === ord.id);
                  const listingExists = listings.some((l) => l.id === ord.listing_id);
                  const isOrderDeliveryOpen = Boolean(expandedOrderDeliveryIds[ord.id]);
                  const eligibleProvidersForOrder = logisticsProviders.filter(
                    (lp) => lp.active && lp.provider_uid !== ord.buyer_uid
                  );

                  return (
                    <tr key={ord.id}>
                      <td className="py-3 pr-3 font-mono-tabular">
                        <span className="block text-stone-900 dark:text-stone-100">{ord.order_number}</span>
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#B88B1E] dark:text-[#D4AF37]">
                          <Receipt className="w-3 h-3 shrink-0" />
                          {receiptNo}
                        </span>
                        <span className="block text-[11px] text-stone-500">{ord.order_date}</span>
                      </td>
                      <td className="py-3 pr-3 font-mono-tabular">
                        <span>
                          {ord.listing_code} × {ord.quantity} ({ord.payment_model})
                        </span>
                        {!listingExists && (
                          <span className="mt-0.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-400 text-[10px]">
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            Orphaned listing_id: {ord.listing_id}
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-3">
                        <div className="space-y-1.5">
                          {ord.c2p_ref_code ? (
                            <div className="space-y-0.5">
                              <span className="block font-mono-tabular font-semibold text-stone-900 dark:text-stone-100">
                                {ord.c2p_ref_code}
                              </span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setActiveCheckoutRefCode(ord.c2p_ref_code!)}
                                  className="text-[11px] text-[#B88B1E] dark:text-[#D4AF37] hover:underline inline-flex items-center gap-1"
                                >
                                  Open Pay Card
                                </button>
                                {ord.c2p_payment_link && (
                                  <a
                                    href={ord.c2p_payment_link}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[11px] text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 inline-flex items-center gap-0.5"
                                    title={ord.c2p_payment_link}
                                  >
                                    Link <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                            </div>
                          ) : (
                            <span className="text-stone-400">Direct Order</span>
                          )}

                          {/* Collapsible Delivery Service Panel */}
                          <div className="border border-stone-200 dark:border-stone-800 rounded-md overflow-hidden max-w-xs">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedOrderDeliveryIds((prev) => ({
                                  ...prev,
                                  [ord.id]: !prev[ord.id],
                                }))
                              }
                              className="w-full px-2 py-1 bg-stone-50 dark:bg-[#0B0D10] flex items-center justify-between gap-2 text-[11px] font-medium text-stone-700 dark:text-stone-200"
                            >
                              <span className="inline-flex items-center gap-1 truncate">
                                <Truck className="w-3 h-3 text-[#B88B1E] dark:text-[#D4AF37] shrink-0" />
                                Delivery Service: {ord.delivery_option || 'On Location'}
                              </span>
                              {isOrderDeliveryOpen ? (
                                <ChevronUp className="w-3 h-3 shrink-0" />
                              ) : (
                                <ChevronDown className="w-3 h-3 shrink-0" />
                              )}
                            </button>
                            {isOrderDeliveryOpen && (
                              <div className="p-2 bg-white dark:bg-[#12151B] border-t border-stone-200 dark:border-stone-800 space-y-1.5 text-[11px]">
                                <p>
                                  Provider:{' '}
                                  <strong>{ord.logistics_provider_name || 'None assigned'}</strong>
                                  {ord.logistics_provider_uid ? ` (${ord.logistics_provider_uid})` : ''}
                                </p>
                                <p className="font-mono-tabular">
                                  Delivery Fee: {ord.delivery_fee_points ?? 0} KRM · Payment:{' '}
                                  <strong>{ord.delivery_payment_status || 'None'}</strong>
                                </p>
                                {isAwaiting && (isBuyer || isSeller || isAdmin) && !ord.logistics_provider_id && (
                                  <div className="flex items-center gap-1 pt-0.5">
                                    <select
                                      value={orderAssignProviderMap[ord.id] || ''}
                                      onChange={(e) =>
                                        setOrderAssignProviderMap((prev) => ({
                                          ...prev,
                                          [ord.id]: e.target.value,
                                        }))
                                      }
                                      className="flex-1 px-1.5 py-1 rounded border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] text-[10px]"
                                    >
                                      <option value="">Assign Logistics Provider...</option>
                                      {eligibleProvidersForOrder.map((lp) => (
                                        <option key={lp.id} value={lp.id}>
                                          {lp.provider_name} ({lp.fee_points} KRM · {lp.coverage_scope})
                                        </option>
                                      ))}
                                    </select>
                                    <button
                                      type="button"
                                      disabled={!orderAssignProviderMap[ord.id]}
                                      onClick={() => {
                                        const lpId = orderAssignProviderMap[ord.id];
                                        if (lpId) assignOrderLogistics(ord.id, lpId);
                                      }}
                                      className="px-2 py-1 rounded bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold text-[10px] disabled:opacity-40 whitespace-nowrap"
                                    >
                                      Assign
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-3">
                        <UserAvatar universalId={ord.buyer_uid} showUid />
                      </td>
                      <td className="py-3 pr-3">
                        <UserAvatar universalId={ord.seller_uid} showUid />
                      </td>
                      <td className="py-3 pr-3 text-right font-mono-tabular font-semibold">
                        <span>{ord.total_points} KRM</span>
                        {(ord.delivery_fee_points ?? 0) > 0 && (
                          <span className="block text-[10px] text-stone-500">
                            +{ord.delivery_fee_points} KRM deliv.
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={
                            ord.delivery_status === 'Delivered'
                              ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                              : ord.delivery_status === 'Rejected' || ord.delivery_status === 'Cancelled'
                                ? 'text-rose-700 dark:text-rose-400 font-medium'
                                : 'text-amber-700 dark:text-amber-400 font-medium'
                          }
                        >
                          {ord.delivery_status}
                        </span>
                        {linkedDelivery && (
                          <p className="text-[11px] font-mono-tabular text-stone-500">
                            {linkedDelivery.delivery_number} ({resolveReceiptNumber(linkedDelivery.receipt_number, linkedDelivery.delivery_number)})
                          </p>
                        )}
                        {ord.rejection_reason && (
                          <p className="text-[11px] text-stone-500">{ord.rejection_reason}</p>
                        )}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                          {canConfirmDelivery ? (
                            <button
                              type="button"
                              onClick={() => setDeliveryModalOrder(ord)}
                              className="px-2.5 py-1 text-xs font-medium rounded-md bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 whitespace-nowrap"
                            >
                              Confirm / Reject
                            </button>
                          ) : isAwaiting ? (
                            <span className="text-[11px] text-stone-400">Buyer ({ord.buyer_uid}) confirms</span>
                          ) : null}
                          {canPayDeliveryFee && (
                            <button
                              type="button"
                              onClick={() => payLogisticsFeeOnDelivery(ord.id)}
                              className="px-2 py-1 text-[11px] font-semibold rounded-md bg-emerald-700 text-white whitespace-nowrap"
                            >
                              Paid On Delivery
                            </button>
                          )}
                          {canConfirmLogistics && (
                            <button
                              type="button"
                              onClick={() => confirmLogisticsDeliveryCompletion(ord.id)}
                              className="px-2 py-1 text-[11px] font-semibold rounded-md bg-emerald-600 text-white whitespace-nowrap"
                            >
                              Confirm Logistics Done
                            </button>
                          )}
                          {canCancelOrder && (
                            <button
                              type="button"
                              onClick={() =>
                                cancelPendingOrder(ord.id, `Cancelled from Orders table (${ord.order_number})`)
                              }
                              className="px-2 py-1 text-[11px] font-medium rounded-md border border-rose-400/60 text-rose-700 dark:text-rose-400 whitespace-nowrap"
                            >
                              Cancel
                            </button>
                          )}
                          {isAdmin && isAwaiting && (
                            <button
                              type="button"
                              onClick={() =>
                                adminResolveObligation(
                                  'order',
                                  ord.id,
                                  'FULFILL',
                                  `Admin fulfilled ${ord.order_number}`
                                )
                              }
                              className="px-2 py-1 text-[11px] font-medium rounded-md bg-emerald-700 text-white whitespace-nowrap"
                            >
                              Admin Fulfill
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setReportModalTarget({ type: 'Order', id: ord.order_number })}
                            className="p-1 text-stone-400 hover:text-rose-600"
                            title="Report Order"
                          >
                            <Flag className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'logistics' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Register / Edit Logistics Association or Individual Provider */}
          <form
            onSubmit={handleSaveLogistics}
            className="lg:col-span-5 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
              <div>
                <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100 inline-flex items-center gap-2">
                  <Truck className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
                  {editingLogisticsId ? 'Edit Logistics Provider' : 'Register Delivery Association / Courier'}
                </h2>
                <p className="text-[11px] text-stone-500 dark:text-stone-400">
                  Set area coverage scope, fee in Karam, and supported Level-1 service categories.
                </p>
              </div>
              {editingLogisticsId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingLogisticsId(null);
                    setLpName('');
                    setLpVehicle('');
                    setLpNotes('');
                    setLpAreasRaw('');
                  }}
                  className="text-[11px] text-stone-500 hover:text-stone-900 dark:hover:text-stone-100"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">Provider Mode</label>
                <select
                  value={lpMode}
                  onChange={(e) => setLpMode(e.target.value as 'Individual' | 'Association')}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                >
                  <option value="Individual">Individual Courier</option>
                  <option value="Association">Cooperative Association</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Coverage Scope</label>
                <select
                  value={lpScope}
                  onChange={(e) => setLpScope(e.target.value as DeliveryCoverageScope)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                >
                  <option value="District">District</option>
                  <option value="City">City</option>
                  <option value="Country">Country</option>
                  <option value="Global">Global</option>
                </select>
              </div>
            </div>

            {lpMode === 'Association' && (
              <div>
                <label className="block font-medium mb-1">Cooperative Entity (Optional)</label>
                <select
                  value={lpEntityId}
                  onChange={(e) => setLpEntityId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                >
                  <option value="">Independent Association</option>
                  {controlledEntities.map((ent) => (
                    <option key={ent.id} value={ent.id}>
                      {ent.entity_code} — {ent.name} ({ent.entity_type})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block font-medium mb-1">Association / Courier Name</label>
              <input
                type="text"
                required
                value={lpName}
                onChange={(e) => setLpName(e.target.value)}
                placeholder="e.g. Amman Rapid Cooperative Logistics"
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block font-medium mb-1">Country</label>
                <input
                  type="text"
                  value={lpCountry}
                  onChange={(e) => setLpCountry(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">City</label>
                <input
                  type="text"
                  value={lpCity}
                  onChange={(e) => setLpCity(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">District</label>
                <input
                  type="text"
                  value={lpDistrict}
                  onChange={(e) => setLpDistrict(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
            </div>

            <div>
              <label className="block font-medium mb-1">
                Covered Areas (comma-separated neighborhoods, cities, or countries)
              </label>
              <input
                type="text"
                value={lpAreasRaw}
                onChange={(e) => setLpAreasRaw(e.target.value)}
                placeholder="e.g. Amman, Abdoun, Zarqa"
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">Delivery Fee (KRM)</label>
                <input
                  type="number"
                  min={0.1}
                  step={0.1}
                  required
                  value={lpFeePoints}
                  onChange={(e) => setLpFeePoints(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
                <p className="text-[11px] font-mono-tabular text-stone-500 mt-1">
                  ≈ ${karamToUsd(Number(lpFeePoints) || 0, systemConfig).toFixed(2)} USD
                </p>
              </div>
              <div>
                <label className="block font-medium mb-1">Vehicle / Delivery Method</label>
                <input
                  type="text"
                  required
                  value={lpVehicle}
                  onChange={(e) => setLpVehicle(e.target.value)}
                  placeholder="e.g. Refrigerated Van / E-Bike"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
            </div>

            <div>
              <label className="block font-medium mb-1">
                Delivered Service Categories ({lpCategories.length} selected)
              </label>
              <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-2.5 rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10]">
                {EXACT_22_SERVICE_CATEGORIES.map((cat) => {
                  const checked = lpCategories.includes(cat);
                  return (
                    <label
                      key={cat}
                      className="flex items-center gap-1.5 text-[11px] cursor-pointer text-stone-700 dark:text-stone-200"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setLpCategories((prev) =>
                            prev.includes(cat)
                              ? prev.filter((c) => c !== cat)
                              : [...prev, cat]
                          )
                        }
                      />
                      <span className="truncate">{cat}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block font-medium mb-1">Service Notes (Optional)</label>
              <textarea
                rows={2}
                value={lpNotes}
                onChange={(e) => setLpNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
            </div>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={lpActive}
                onChange={(e) => setLpActive(e.target.checked)}
              />
              <span>Online &amp; Active for Marketplace Delivery Selection</span>
            </label>

            <button
              type="submit"
              disabled={submittingLogistics}
              className="w-full py-2.5 text-sm font-semibold rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 disabled:opacity-50"
            >
              {submittingLogistics
                ? 'Saving Provider...'
                : editingLogisticsId
                  ? 'Update Logistics Provider'
                  : 'Register Logistics Provider'}
            </button>
          </form>

          {/* Directory of Logistics Associations & Individual Couriers */}
          <div className="lg:col-span-7 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 dark:border-stone-800 pb-3">
              <div>
                <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                  Registered Logistics Associations &amp; Couriers ({logisticsProviders.length})
                </h2>
                <p className="text-[11px] text-stone-500 dark:text-stone-400">
                  Buyers mark Paid On Delivery; assigned Logistics Providers confirm completion to settle delivery fees.
                </p>
              </div>
            </div>

            {logisticsProviders.length === 0 ? (
              <p className="text-xs text-stone-500 py-8 text-center">
                No logistics providers registered yet. Create your courier profile or cooperative logistics association on the left.
              </p>
            ) : (
              <div className="space-y-3">
                {logisticsProviders.map((lp) => {
                  const isOwnProvider =
                    lp.provider_uid === currentProfile.universal_id ||
                    lp.provider_auth_uid === currentProfile.id;
                  return (
                    <div
                      key={lp.id}
                      className="p-4 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10] space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                              {lp.provider_name}
                            </span>
                            <span className="font-mono-tabular text-[11px] text-stone-500">
                              {lp.provider_code} · {lp.provider_mode}
                            </span>
                            <span
                              className={
                                lp.active
                                  ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                  : 'text-rose-700 dark:text-rose-400 font-semibold'
                              }
                            >
                              {lp.active ? 'Active' : 'Paused'}
                            </span>
                          </div>
                          <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                            Owner: {lp.provider_uid}
                            {lp.entity_name ? ` · Entity: ${lp.entity_name}` : ''} · Vehicle: {lp.vehicle_or_method}
                          </p>
                        </div>

                        <div className="text-right">
                          <p className="text-base font-mono-tabular font-bold text-[#B88B1E] dark:text-[#D4AF37]">
                            {lp.fee_points} KRM
                          </p>
                          <p className="text-[11px] font-mono-tabular text-stone-500">
                            ${karamToUsd(lp.fee_points, systemConfig).toFixed(2)} USD fee
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-stone-600 dark:text-stone-300">
                        <span>
                          <strong>Scope:</strong> {lp.coverage_scope} (
                          {lp.coverage_areas.join(', ') ||
                            [lp.district, lp.city, lp.country].filter(Boolean).join(', ') ||
                            'All Regions'}
                          )
                        </span>
                        <span>
                          <strong>Categories:</strong>{' '}
                          {lp.delivered_categories.slice(0, 4).join(', ')}
                          {lp.delivered_categories.length > 4
                            ? ` +${lp.delivered_categories.length - 4} more`
                            : ''}
                        </span>
                      </div>

                      {lp.notes && (
                        <p className="text-[11px] text-stone-500 dark:text-stone-400">{lp.notes}</p>
                      )}

                      {(isOwnProvider || isAdmin) && (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingLogisticsId(lp.id);
                              setLpName(lp.provider_name);
                              setLpMode(lp.provider_mode);
                              setLpEntityId(lp.entity_id || '');
                              setLpScope(lp.coverage_scope);
                              setLpAreasRaw(lp.coverage_areas.join(', '));
                              setLpCountry(lp.country || '');
                              setLpCity(lp.city || '');
                              setLpDistrict(lp.district || '');
                              setLpFeePoints(lp.fee_points);
                              setLpCategories(lp.delivered_categories);
                              setLpVehicle(lp.vehicle_or_method);
                              setLpNotes(lp.notes || '');
                              setLpActive(lp.active);
                            }}
                            className="px-2.5 py-1 rounded border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 font-medium"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleLogisticsProviderActive(lp.id, !lp.active)}
                            className="px-2.5 py-1 rounded border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 font-medium"
                          >
                            {lp.active ? 'Pause' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteLogisticsProvider(lp.id)}
                            className="px-2.5 py-1 rounded border border-rose-400/60 text-rose-700 dark:text-rose-400 font-medium"
                          >
                            Delete
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create Listing Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
              <h3 className="font-cinzel text-lg font-bold text-stone-900 dark:text-stone-100">
                Publish Marketplace Listing
              </h3>
              <button onClick={() => setCreateOpen(false)} className="p-1 text-stone-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">Type</label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as 'Product' | 'Service' | 'Course')}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  >
                    <option value="Product">Product</option>
                    <option value="Service">Service</option>
                    <option value="Course">Course</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">
                    Service Category (Level 1)
                  </label>
                  <select
                    required
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  >
                    {level1ServiceCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
              <div>
                <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">Description</label>
                <textarea
                  rows={3}
                  required
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">Prod. Hours</label>
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    value={newHours}
                    onChange={(e) => setNewHours(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">Hardship (1-10)</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={newHardship}
                    onChange={(e) => setNewHardship(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">Karam Price</label>
                  <div className="px-3 py-2 text-sm font-mono-tabular font-bold text-[#B88B1E] dark:text-[#D4AF37]">
                    {newHours * newHardship} KRM (${karamToUsd(newHours * newHardship, systemConfig).toFixed(2)})
                  </div>
                </div>
              </div>
              {newPaymentModel !== 'One-Time' &&
                newHours * newHardship > myObligationBoundary.cycleCapKaram && (
                  <p className="text-[11px] text-rose-700 dark:text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
                    Exceeds Obligation Boundary ({myObligationBoundary.dailyMaxHours}h × H
                    {myObligationBoundary.dailyMaxHardship} = {myObligationBoundary.cycleCapKaram} KRM/cycle). Switch to One-Time payment for this price.
                  </p>
                )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">Payment Model</label>
                  <select
                    value={newPaymentModel}
                    onChange={(e) => setNewPaymentModel(e.target.value as PaymentModel)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  >
                    <option value="One-Time">One-Time</option>
                    <option value="Monthly Installment">Monthly Installment</option>
                    <option value="Monthly Subscription">Monthly Subscription</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">End Date (Optional)</label>
                  <input
                    type="date"
                    value={newEndDate}
                    onChange={(e) => setNewEndDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">Country</label>
                  <input
                    type="text"
                    placeholder="e.g. Jordan"
                    value={newCountry}
                    onChange={(e) => setNewCountry(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">City</label>
                  <input
                    type="text"
                    placeholder="e.g. Amman"
                    value={newCity}
                    onChange={(e) => setNewCity(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">
                    Area / Pickup Details (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Amman & Remote"
                    value={newLocation}
                    onChange={(e) => setNewLocation(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">Google Map Link</label>
                  <input
                    type="url"
                    value={newMapLink}
                    onChange={(e) => setNewMapLink(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
                </div>
              </div>

              {/* Fulfillment, 12h Daily Service Limit & Delivery Service Options */}
              <div className="p-3 rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newOnLocationAvailable}
                        onChange={(e) => setNewOnLocationAvailable(e.target.checked)}
                      />
                      <span className="font-medium">On Location Available</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newDeliveryAvailable}
                        onChange={(e) => setNewDeliveryAvailable(e.target.checked)}
                      />
                      <span className="font-medium">Delivery Service Available</span>
                    </label>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="font-medium text-stone-600 dark:text-stone-300">
                      Daily Hours Limit (≤12h)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={newServiceHoursLimit}
                      onChange={(e) =>
                        setNewServiceHoursLimit(Math.min(12, Math.max(1, Number(e.target.value) || 8)))
                      }
                      className="w-16 px-2 py-1 text-xs font-mono-tabular rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
                    />
                  </div>
                </div>

                {newDeliveryAvailable && (
                  <div className="space-y-1">
                    <label className="block font-medium text-stone-600 dark:text-stone-300">
                      Delivery Categories Covered
                    </label>
                    <div className="max-h-28 overflow-y-auto grid grid-cols-2 gap-1 p-2 rounded border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#12151B]">
                      {EXACT_22_SERVICE_CATEGORIES.map((cat) => {
                        const checked = newDeliveryCategories.includes(cat);
                        return (
                          <label key={cat} className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setNewDeliveryCategories((prev) =>
                                  prev.includes(cat)
                                    ? prev.filter((c) => c !== cat)
                                    : [...prev, cat]
                                )
                              }
                            />
                            <span className="truncate">{cat}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-medium text-stone-600 dark:text-stone-300 mb-0.5">
                      Latitude (Optional Map Pin)
                    </label>
                    <input
                      type="text"
                      value={newLat}
                      onChange={(e) => setNewLat(e.target.value)}
                      placeholder="e.g. 31.9539"
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-stone-600 dark:text-stone-300 mb-0.5">
                      Longitude (Optional Map Pin)
                    </label>
                    <input
                      type="text"
                      value={newLng}
                      onChange={(e) => setNewLng(e.target.value)}
                      placeholder="e.g. 35.9106"
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">
                  Image URLs (comma-separated, Imgur/Drive supported)
                </label>
                <input
                  type="text"
                  value={newImagesRaw}
                  onChange={(e) => setNewImagesRaw(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">Video URL (Optional)</label>
                  <input
                    type="url"
                    value={newVideoUrl}
                    onChange={(e) => setNewVideoUrl(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">
                    Link to Investment Project (Optional)
                  </label>
                  <select
                    value={newLinkedProjectId}
                    onChange={(e) => setNewLinkedProjectId(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  >
                    <option value="">No Linked Investment Project</option>
                    {sortedLinkableProjects.map((prj) => (
                      <option key={prj.id} value={prj.id}>
                        {prj.project_code} — {prj.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                Linking a project streams Delivered order income into that project&apos;s real-time investment revenue & shareholder dividends.
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 rounded-lg border border-stone-300 dark:border-stone-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingCreate}
                  className="px-4 py-2 rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold disabled:opacity-50"
                >
                  {submittingCreate ? 'Publishing...' : 'Publish'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Order Confirmation Modal */}
      {orderModalListing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
              <h3 className="font-cinzel text-lg font-bold text-stone-900 dark:text-stone-100">
                Confirm Order
              </h3>
              <button onClick={() => setOrderModalListing(null)} className="p-1 text-stone-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-xs space-y-1 text-stone-600 dark:text-stone-300">
              <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">{orderModalListing.title}</p>
              <p>
                Seller:{' '}
                <button
                  type="button"
                  onClick={() => {
                    const sellerUid = orderModalListing.owner_uid;
                    setOrderModalListing(null);
                    setInspectedUid(sellerUid);
                  }}
                  className="notranslate font-mono-tabular font-medium text-[#B88B1E] dark:text-[#D4AF37] hover:underline"
                  title="View Seller UID Profile"
                >
                  {orderModalListing.owner_uid}
                </button>{' '}
                · Payment: {orderModalListing.payment_model}
              </p>
              {orderModalListing.end_date && <p>End Date: {orderModalListing.end_date}</p>}
            </div>
            {(() => {
              const linkedPrj = orderModalListing.linked_project_id
                ? projects.find((p) => p.id === orderModalListing.linked_project_id)
                : undefined;
              const linkedEnt = orderModalListing.linked_entity_id
                ? entities.find((e) => e.id === orderModalListing.linked_entity_id)
                : linkedPrj?.entity_id
                  ? entities.find((e) => e.id === linkedPrj.entity_id)
                  : undefined;
              const isControllerBlocked =
                matchesProfileAccount(
                  currentProfile,
                  orderModalListing.owner_auth_uid,
                  orderModalListing.owner_uid
                ) ||
                isControllerOfProjectOrEntity(currentProfile, linkedPrj, linkedEnt);

              const listingArea = extractListingArea(
                orderModalListing,
                profileByUid.get(orderModalListing.owner_uid)
              );
              const eligibleProviders = logisticsProviders.filter(
                (lp) =>
                  lp.provider_uid !== currentProfile.universal_id &&
                  matchesLogisticsForListing(lp, orderModalListing, listingArea)
              );
              const selectedLogistics =
                orderDeliveryOption === 'Delivery Service'
                  ? eligibleProviders.find((lp) => lp.id === orderLogisticsProviderId) || null
                  : null;
              const subtotalKaram = Number((orderModalListing.price_points * orderQty).toFixed(2));
              const deliveryFeeKaram = selectedLogistics ? selectedLogistics.fee_points : 0;
              const totalWithDelivery = Number((subtotalKaram + deliveryFeeKaram).toFixed(2));

              return (
                <form onSubmit={handleOrderSubmit} className="space-y-3 text-xs">
                  {isControllerBlocked && (
                    <div className="p-2.5 rounded-lg border border-rose-400/50 bg-rose-50/70 dark:bg-rose-950/20 text-rose-700 dark:text-rose-300 text-[11px] font-medium">
                      Anti-Self-Dealing Rule: An Entity cannot issue rewards, salaries, service points, or payments to its CEO, Owner, Founder, or controlling UID unless they result from a verified transaction involving another UID through one of the Entity&apos;s listings.
                    </div>
                  )}
                  <div>
                    <label className="block font-medium mb-1">Quantity</label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={orderQty}
                      onChange={(e) => setOrderQty(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                    />
                  </div>

                  {/* Collapsible / Interactive Fulfillment & Delivery Service Option */}
                  <div className="p-3 rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10] space-y-2">
                    <label className="block font-medium text-stone-800 dark:text-stone-200">
                      Delivery Service Option
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(['On Location', 'Delivery Service'] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            setOrderDeliveryOption(opt);
                            if (opt === 'On Location') setOrderLogisticsProviderId('');
                          }}
                          className={`py-2 px-2.5 rounded-md font-medium border text-xs transition-colors ${
                            orderDeliveryOption === opt
                              ? 'bg-[#B88B1E] dark:bg-[#D4AF37] border-[#B88B1E] dark:border-[#D4AF37] text-white dark:text-stone-950 font-semibold'
                              : 'bg-white dark:bg-[#12151B] border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>

                    {orderDeliveryOption === 'Delivery Service' && (
                      <div className="space-y-1.5 pt-1">
                        <label className="block font-medium text-stone-700 dark:text-stone-300">
                          Select Logistics Association / Courier
                        </label>
                        {eligibleProviders.length === 0 ? (
                          <p className="text-[11px] text-amber-700 dark:text-amber-400">
                            No third-party Logistics Provider matches this category/region yet. Register one under Logistics &amp; Delivery or pick On Location.
                          </p>
                        ) : (
                          <select
                            required
                            value={orderLogisticsProviderId}
                            onChange={(e) => setOrderLogisticsProviderId(e.target.value)}
                            className="w-full px-2.5 py-2 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
                          >
                            <option value="">Choose active Logistics Provider...</option>
                            {eligibleProviders.map((lp) => (
                              <option key={lp.id} value={lp.id}>
                                {lp.provider_name} ({lp.coverage_scope}) · {lp.fee_points} KRM ($
                                {karamToUsd(lp.fee_points, systemConfig).toFixed(2)} USD)
                              </option>
                            ))}
                          </select>
                        )}
                        <p className="text-[10px] text-stone-500">
                          Fee is held Pending On Delivery until you click Paid On Delivery and the Logistics Provider confirms completion.
                        </p>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block font-medium mb-1">Delivery Google Map Link (Optional)</label>
                    <input
                      type="url"
                      value={orderMap}
                      onChange={(e) => setOrderMap(e.target.value)}
                      placeholder="https://maps.google.com/?q=..."
                      className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Order Notes</label>
                    <textarea
                      rows={2}
                      value={orderNotes}
                      onChange={(e) => setOrderNotes(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                    />
                  </div>
                  {orderModalListing.payment_model !== 'One-Time' && (
                    <div className="p-2.5 rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10] space-y-1 text-[11px]">
                      <p className="font-semibold text-stone-800 dark:text-stone-200">
                        Obligation Boundary ({myObligationBoundary.dailyMaxHours}h/day × H
                        {myObligationBoundary.dailyMaxHardship} = {myObligationBoundary.cycleCapKaram} KRM/cycle)
                      </p>
                      <p className="font-mono-tabular text-stone-500">
                        Active Recurring: {myObligationBoundary.activeRecurringKaram} KRM · Remaining:{' '}
                        {myObligationBoundary.remainingRecurringKaram} KRM
                      </p>
                      {subtotalKaram > myObligationBoundary.remainingRecurringKaram && (
                        <p className="text-rose-700 dark:text-rose-400 font-medium">
                          Exceeds your remaining recurring obligation boundary. Only One-Time payment listings are allowed above {myObligationBoundary.cycleCapKaram} KRM.
                        </p>
                      )}
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-2 border-t border-stone-200 dark:border-stone-800">
                    <div>
                      <span className="text-sm font-mono-tabular font-bold text-[#B88B1E] dark:text-[#D4AF37] block">
                        Total: {totalWithDelivery.toFixed(2)} KRM
                      </span>
                      <span className="text-[11px] font-mono-tabular text-stone-500">
                        ${karamToUsd(totalWithDelivery, systemConfig).toFixed(2)} USD Anchor
                        {deliveryFeeKaram > 0 ? ` (incl. ${deliveryFeeKaram} KRM delivery)` : ''}
                      </span>
                    </div>
                    <button
                      type="submit"
                      disabled={
                        isControllerBlocked ||
                        submittingOrder ||
                        (orderDeliveryOption === 'Delivery Service' && !selectedLogistics) ||
                        (orderModalListing.payment_model !== 'One-Time' &&
                          subtotalKaram > myObligationBoundary.remainingRecurringKaram)
                      }
                      className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 disabled:opacity-50"
                    >
                      {isControllerBlocked
                        ? 'Controller Blocked'
                        : submittingOrder
                          ? 'Processing...'
                          : 'Confirm & Pay Karam'}
                    </button>
                  </div>
                </form>
              );
            })()}
          </div>
        </div>
      )}

      {/* Buyer Delivery Confirmation Modal */}
      {deliveryModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
              <div>
                <h3 className="font-cinzel text-lg font-bold text-stone-900 dark:text-stone-100">
                  Confirm Delivery ({deliveryModalOrder.order_number})
                </h3>
                <p className="text-[11px] font-mono-tabular text-stone-500">
                  Receipt: {resolveReceiptNumber(deliveryModalOrder.receipt_number, deliveryModalOrder.order_number)} · Receiver Only ({deliveryModalOrder.buyer_uid})
                </p>
              </div>
              <button onClick={() => setDeliveryModalOrder(null)} className="p-1 text-stone-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleDeliverySubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Delivery Outcome</label>
                <select
                  value={delStatus}
                  onChange={(e) =>
                    setDelStatus(e.target.value as 'Delivered' | 'Partially Delivered' | 'Rejected')
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                >
                  <option value="Delivered">Delivered (Settle Seller & Dividends)</option>
                  <option value="Partially Delivered">Partially Delivered</option>
                  <option value="Rejected">Rejected</option>
                </select>
              </div>
              {delStatus === 'Rejected' && (
                <div>
                  <label className="block font-medium mb-1">Rejection Reason (Required)</label>
                  <input
                    type="text"
                    required
                    value={delRejectionReason}
                    onChange={(e) => setDelRejectionReason(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
                </div>
              )}
              <div>
                <label className="block font-medium mb-1">Delivery Evidence Link (Optional)</label>
                <input
                  type="url"
                  value={delEvidence}
                  onChange={(e) => setDelEvidence(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={delNotes}
                  onChange={(e) => setDelNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
              <button
                type="submit"
                disabled={submittingDelivery}
                className="w-full py-2.5 text-sm font-semibold rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 disabled:opacity-50"
              >
                {submittingDelivery ? 'Submitting...' : 'Submit Delivery Record'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Playable Video Modal */}
      {videoModalUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="bg-black border border-stone-800 rounded-xl max-w-3xl w-full overflow-hidden">
            <div className="flex justify-end p-2">
              <button onClick={() => setVideoModalUrl(null)} className="text-stone-300 hover:text-white p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="aspect-video w-full">
              <iframe src={videoModalUrl} title="Listing Video" className="w-full h-full" allowFullScreen />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
