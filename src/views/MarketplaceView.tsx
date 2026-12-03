import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Flag,
  Link2,
  MapPin,
  Play,
  Power,
  Plus,
  Receipt,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { getEffectiveListingAvailability, useAlirada } from '../context/AliradaContext';
import { computeListingDemandCount, karamToUsd, resolveReceiptNumber } from '../lib/ledgerMath';
import { getEmbeddableVideoUrl, normalizeMediaImageUrl } from '../lib/mediaUtils';
import { Listing, Order, PaymentModel } from '../types/alirada';
import { UserAvatar } from '../components/UserAvatar';

export const MarketplaceView: React.FC = () => {
  const {
    isLiveFirestore,
    currentProfile,
    myObligationBoundary,
    isAdmin,
    listings,
    projects,
    orders,
    deliveries,
    transactionRefs,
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
    openUnifiedLedger,
    setInspectedUid,
    setReportModalTarget,
    setActiveCheckoutRefCode,
  } = useAlirada();

  const [subTab, setSubTab] = useState<'browse' | 'orders'>('browse');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'All' | 'Product' | 'Service' | 'Course'>('All');
  const [carouselIdx, setCarouselIdx] = useState<Record<string, number>>({});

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
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState(systemConfig.custom_categories[0] || 'Crafts & Production');
  const [newDescription, setNewDescription] = useState('');
  const [newHours, setNewHours] = useState(6);
  const [newHardship, setNewHardship] = useState(5);
  const [newPaymentModel, setNewPaymentModel] = useState<PaymentModel>('One-Time');
  const [newEndDate, setNewEndDate] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [newMapLink, setNewMapLink] = useState('');
  const [newImagesRaw, setNewImagesRaw] = useState('/src/assets/images/listing_artisan_craft_1795619022780.jpg');
  const [newVideoUrl, setNewVideoUrl] = useState('');
  const [newLinkedProjectId, setNewLinkedProjectId] = useState('');

  // Order Confirmation Form
  const [orderQty, setOrderQty] = useState(1);
  const [orderMap, setOrderMap] = useState('');
  const [orderNotes, setOrderNotes] = useState('');

  // Delivery Confirmation Form
  const [delStatus, setDelStatus] = useState<'Delivered' | 'Partially Delivered' | 'Rejected'>('Delivered');
  const [delEvidence, setDelEvidence] = useState('');
  const [delNotes, setDelNotes] = useState('');
  const [delRejectionReason, setDelRejectionReason] = useState('');

  const sortedLinkableProjects = useMemo(() => {
    const uid = currentProfile.universal_id;
    return [...projects].sort((a, b) => {
      const aMine = a.owner_uid === uid || a.members.includes(uid) ? 0 : 1;
      const bMine = b.owner_uid === uid || b.members.includes(uid) ? 0 : 1;
      return aMine - bMine || a.name.localeCompare(b.name);
    });
  }, [projects, currentProfile.universal_id]);

  const filteredListings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return listings.filter((l) => {
      if (typeFilter !== 'All' && l.listing_type !== typeFilter) return false;
      if (!q) return true;
      return (
        l.title.toLowerCase().includes(q) ||
        l.category.toLowerCase().includes(q) ||
        l.listing_code.toLowerCase().includes(q) ||
        l.description.toLowerCase().includes(q)
      );
    });
  }, [listings, search, typeFilter]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingCreate) return;
    setSubmittingCreate(true);
    try {
      const imgs = newImagesRaw
        .split(',')
        .map((s) => normalizeMediaImageUrl(s.trim()))
        .filter(Boolean);
      const ok = await createListing({
        listing_type: newType,
        title: newTitle,
        category: newCategory,
        description: newDescription,
        location: newLocation,
        google_map_link: newMapLink,
        image_urls: imgs.length > 0 ? imgs : ['/src/assets/images/listing_solar_kit_1795619023780.jpg'],
        video_url: newVideoUrl,
        price_points: Number((newHours * newHardship).toFixed(2)),
        payment_model: newPaymentModel,
        end_date: newEndDate || undefined,
        linked_project_id: newLinkedProjectId || undefined,
        availability_status: 'Active',
      });
      if (ok) {
        setCreateOpen(false);
        setNewTitle('');
        setNewDescription('');
        setNewLinkedProjectId('');
      }
    } finally {
      setSubmittingCreate(false);
    }
  };

  const handleOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderModalListing || submittingOrder) return;
    setSubmittingOrder(true);
    try {
      const ord = await placeOrder({
        listing: orderModalListing,
        quantity: orderQty,
        google_map_link: orderMap,
        notes: orderNotes,
      });
      if (ord) {
        setOrderModalListing(null);
        setOrderQty(1);
        setOrderNotes('');
      }
    } finally {
      setSubmittingOrder(false);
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
            Point prices anchored to Production Hours × Hardship · Link listings to Investment Projects for real-time revenue
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-stone-100 dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-lg">
            {(
              [
                ['browse', 'Browse Listings'],
                ['orders', `Orders & Delivery (${orders.length})`],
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
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-stone-400 absolute start-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search products, services, courses, codes..."
                className="w-full ps-9 pe-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B] text-stone-900 dark:text-stone-100"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-stone-100 dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-lg self-start">
              {(['All', 'Product', 'Service', 'Course'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    typeFilter === t
                      ? 'bg-white dark:bg-[#1D222C] text-stone-900 dark:text-stone-100 shadow-sm'
                      : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* Listing Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {filteredListings.map((item) => {
              const images = item.image_urls.length > 0 ? item.image_urls : [];
              const idx = carouselIdx[item.id] || 0;
              const currentImg = images[idx] ? normalizeMediaImageUrl(images[idx]) : '';
              const demand = computeListingDemandCount(item.id, orders);
              const effectiveAvailability = getEffectiveListingAvailability(item);
              const isDeactivated = effectiveAvailability === 'Deactivated';
              const isOwn = item.owner_uid === currentProfile.universal_id;
              const videoEmbed = getEmbeddableVideoUrl(item.video_url);
              const linkedProject = item.linked_project_id
                ? projects.find((p) => p.id === item.linked_project_id)
                : undefined;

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
                      {linkedProject && (
                        <p className="text-[11px] text-[#B88B1E] dark:text-[#D4AF37] inline-flex items-center gap-1">
                          <Link2 className="w-3 h-3" />
                          Investment Project: {linkedProject.name} ({linkedProject.project_code})
                        </p>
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
                        disabled={isOwn || isDeactivated}
                        onClick={() => {
                          if (!isLiveFirestore) {
                            setAuthModalOpen(true);
                            pushToast('warning', 'Please sign in with a verified email account to place an order.');
                            return;
                          }
                          setOrderQty(1);
                          setOrderMap('');
                          setOrderNotes('');
                          setOrderModalListing(item);
                        }}
                        title={
                          isDeactivated
                            ? 'Listing is deactivated for new buyers'
                            : undefined
                        }
                        className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg disabled:opacity-40 whitespace-nowrap ${
                          isDeactivated
                            ? 'border border-stone-300 dark:border-stone-700 text-stone-500 dark:text-stone-400'
                            : 'bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 hover:opacity-90'
                        }`}
                      >
                        {isOwn ? 'Your Listing' : isDeactivated ? 'Deactivated' : 'Order'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      {subTab === 'orders' && (
        <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
            Orders, C2P Payment Links & Delivery Settlement
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 dark:border-stone-800 text-stone-500 dark:text-stone-400">
                  <th className="py-2 pr-3 font-medium">Order &amp; Receipt #</th>
                  <th className="py-2 pr-3 font-medium">Listing</th>
                  <th className="py-2 pr-3 font-medium">C2P Ref & Pay Link</th>
                  <th className="py-2 pr-3 font-medium">Buyer</th>
                  <th className="py-2 pr-3 font-medium">Seller</th>
                  <th className="py-2 pr-3 text-right font-medium">Total</th>
                  <th className="py-2 pr-3 font-medium">Delivery Status</th>
                  <th className="py-2 text-right font-medium">Receiver Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-800/70">
                {orders.map((ord) => {
                  const isAwaiting =
                    ord.delivery_status === 'Awaiting' &&
                    ord.order_status !== 'Completed' &&
                    ord.order_status !== 'Rejected' &&
                    ord.order_status !== 'Cancelled';
                  const canConfirmDelivery =
                    isAwaiting &&
                    ord.buyer_uid === currentProfile.universal_id &&
                    ord.buyer_uid !== ord.seller_uid;
                  const canCancelOrder =
                    isAwaiting &&
                    (ord.buyer_uid === currentProfile.universal_id ||
                      ord.seller_uid === currentProfile.universal_id ||
                      isAdmin);
                  const receiptNo = resolveReceiptNumber(ord.receipt_number, ord.order_number);
                  const linkedDelivery = deliveries.find((d) => d.order_id === ord.id);
                  const listingExists = listings.some((l) => l.id === ord.listing_id);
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
                      </td>
                      <td className="py-3 pr-3">
                        <UserAvatar universalId={ord.buyer_uid} showUid />
                      </td>
                      <td className="py-3 pr-3">
                        <UserAvatar universalId={ord.seller_uid} showUid />
                      </td>
                      <td className="py-3 pr-3 text-right font-mono-tabular font-semibold">
                        {ord.total_points} KRM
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
                              className="px-2.5 py-1 text-xs font-medium rounded-md bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950"
                            >
                              Confirm / Reject
                            </button>
                          ) : isAwaiting ? (
                            <span className="text-[11px] text-stone-400">Buyer ({ord.buyer_uid}) confirms</span>
                          ) : null}
                          {canCancelOrder && (
                            <button
                              type="button"
                              onClick={() =>
                                cancelPendingOrder(ord.id, `Cancelled from Orders table (${ord.order_number})`)
                              }
                              className="px-2 py-1 text-[11px] font-medium rounded-md border border-rose-400/60 text-rose-700 dark:text-rose-400"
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
                              className="px-2 py-1 text-[11px] font-medium rounded-md bg-emerald-700 text-white"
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
                  <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">Category</label>
                  <input
                    type="text"
                    required
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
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
                  <label className="block font-medium text-stone-600 dark:text-stone-300 mb-1">Location</label>
                  <input
                    type="text"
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
          <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl max-w-md w-full p-6 space-y-4">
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
            <form onSubmit={handleOrderSubmit} className="space-y-3 text-xs">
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
                  {orderModalListing.price_points * orderQty >
                    myObligationBoundary.remainingRecurringKaram && (
                    <p className="text-rose-700 dark:text-rose-400 font-medium">
                      Exceeds your remaining recurring obligation boundary. Only One-Time payment listings are allowed above {myObligationBoundary.cycleCapKaram} KRM.
                    </p>
                  )}
                </div>
              )}
              <div className="flex items-center justify-between pt-2 border-t border-stone-200 dark:border-stone-800">
                <div>
                  <span className="text-sm font-mono-tabular font-bold text-[#B88B1E] dark:text-[#D4AF37] block">
                    Total: {(orderModalListing.price_points * orderQty).toFixed(2)} KRM
                  </span>
                  <span className="text-[11px] font-mono-tabular text-stone-500">
                    ${karamToUsd(orderModalListing.price_points * orderQty, systemConfig).toFixed(2)} USD Anchor
                  </span>
                </div>
                <button
                  type="submit"
                  disabled={
                    submittingOrder ||
                    (orderModalListing.payment_model !== 'One-Time' &&
                      orderModalListing.price_points * orderQty >
                        myObligationBoundary.remainingRecurringKaram)
                  }
                  className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 disabled:opacity-50"
                >
                  {submittingOrder ? 'Processing...' : 'Confirm & Pay Karam'}
                </button>
              </div>
            </form>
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
