/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CRAFT_IMAGE_DATA_URI,
  getProductGalleryImages,
  HERO_TIE_DATA_URI,
  SHOP_PRODUCTS_DATA,
  ShopProduct,
  TIE_CARDS_DATA
} from './standaloneHtml';

export interface CartItem {
  id: string;
  name: string;
  price: number;
  length: string;
  qty: number;
  image: string;
}

export interface CartProductInput {
  id: string;
  name: string;
  price: number;
  length?: string;
  image: string;
}

declare global {
  interface Window {
    cartState: {
      items: CartItem[];
      readonly count: number;
      readonly subtotal: number;
    };
    addToCart: (product?: CartProductInput) => void;
    removeFromCart: (itemId: string, length?: string) => void;
    updateQty: (itemId: string, length: string, qty: number) => void;
    clearCart: () => void;
    openCartDrawer: () => void;
    closeCartDrawer: () => void;
    dataLayer?: Record<string, unknown>[];
  }
}

const WISHLIST_STORAGE_KEY = 'maisonTieWishlist';
const CART_STORAGE_KEY = 'maisonCart';

function loadPersistedCart(): CartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CartItem =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.price === 'number' &&
        typeof item.length === 'string' &&
        typeof item.qty === 'number' &&
        item.qty > 0 &&
        typeof item.image === 'string'
    );
  } catch {
    return [];
  }
}

function savePersistedCart(items: CartItem[]): void {
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

if (typeof window !== 'undefined' && !window.cartState) {
  window.cartState = {
    items: loadPersistedCart(),
    get count() {
      return this.items.reduce((n, i) => n + i.qty, 0);
    },
    get subtotal() {
      return this.items.reduce((n, i) => n + i.qty * i.price, 0);
    }
  };
}

type FilterCategory = 'color' | 'pattern' | 'fabric' | 'price';

interface FilterState {
  color: string[];
  pattern: string[];
  fabric: string[];
  price: string[];
}

const FILTER_OPTIONS: Record<FilterCategory, { value: string; label: string }[]> = {
  color: [
    { value: 'navy', label: 'Navy' },
    { value: 'burgundy', label: 'Burgundy' },
    { value: 'forest', label: 'Forest' },
    { value: 'black', label: 'Black' },
    { value: 'ivory', label: 'Ivory' }
  ],
  pattern: [
    { value: 'solid', label: 'Solid' },
    { value: 'herringbone', label: 'Herringbone' },
    { value: 'paisley', label: 'Paisley' },
    { value: 'stripe', label: 'Stripe' }
  ],
  fabric: [
    { value: 'silk', label: 'Silk' },
    { value: 'wool', label: 'Wool' }
  ],
  price: [
    { value: 'under-190', label: 'Under $190' },
    { value: '190-220', label: '$190 – $220' },
    { value: 'over-220', label: 'Over $220' }
  ]
};

function matchesPriceBucket(price: number, buckets: string[]): boolean {
  if (buckets.length === 0) return true;
  return buckets.some((b) => {
    if (b === 'under-190') return price < 190;
    if (b === '190-220') return price >= 190 && price <= 220;
    if (b === 'over-220') return price > 220;
    return true;
  });
}

type DeliveryMethodId = 'standard' | 'express' | 'pickup';

const US_STATES = [
  'Alabama',
  'Alaska',
  'Arizona',
  'Arkansas',
  'California',
  'Colorado',
  'Connecticut',
  'Delaware',
  'District of Columbia',
  'Florida',
  'Georgia',
  'Hawaii',
  'Idaho',
  'Illinois',
  'Indiana',
  'Iowa',
  'Kansas',
  'Kentucky',
  'Louisiana',
  'Maine',
  'Maryland',
  'Massachusetts',
  'Michigan',
  'Minnesota',
  'Mississippi',
  'Missouri',
  'Montana',
  'Nebraska',
  'Nevada',
  'New Hampshire',
  'New Jersey',
  'New Mexico',
  'New York',
  'North Carolina',
  'North Dakota',
  'Ohio',
  'Oklahoma',
  'Oregon',
  'Pennsylvania',
  'Rhode Island',
  'South Carolina',
  'South Dakota',
  'Tennessee',
  'Texas',
  'Utah',
  'Vermont',
  'Virginia',
  'Washington',
  'West Virginia',
  'Wisconsin',
  'Wyoming'
];

function passesLuhn(digitsOnly: string): boolean {
  if (!/^\d{13,19}$/.test(digitsOnly)) return false;
  if (/^(\d)\1+$/.test(digitsOnly)) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digitsOnly.length - 1; i >= 0; i -= 1) {
    let digit = parseInt(digitsOnly.charAt(i), 10);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

function formatArrivalRange(method: DeliveryMethodId): string {
  if (method === 'pickup') {
    return 'Ready within 24 hours at Via Vittorio Emanuele II 42, Como';
  }
  const now = new Date();
  const addBusinessDays = (start: Date, days: number) => {
    const result = new Date(start);
    let added = 0;
    while (added < days) {
      result.setDate(result.getDate() + 1);
      const day = result.getDay();
      if (day !== 0 && day !== 6) added += 1;
    }
    return result;
  };
  const minDays = method === 'express' ? 1 : 2;
  const maxDays = method === 'express' ? 2 : 4;
  const d1 = addBusinessDays(now, minDays);
  const d2 = addBusinessDays(now, maxDays);
  const fmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
  return `${fmt.format(d1)} – ${fmt.format(d2)}`;
}

type PageId =
  | 'checkout'
  | 'privacy'
  | 'contact'
  | 'about'
  | 'craftsmanship'
  | 'product'
  | 'shop'
  | 'home';

const LANDING_SAFE: PageId[] = [
  'home',
  'shop',
  'product',
  'craftsmanship',
  'about',
  'contact',
  'privacy'
];

// Detect reload via PerformanceNavigationTiming (with performance.navigation fallback)
function isPageReload(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = performance.getEntriesByType('navigation')[0] as
    | PerformanceNavigationTiming
    | undefined;
  if (nav) return nav.type === 'reload' || nav.type === 'back_forward';
  const legacyNav = (performance as unknown as { navigation?: { type?: number } }).navigation;
  return legacyNav?.type === 1 || legacyNav?.type === 2;
}

// Resolve initial route: always land on Home on reload or unsafe entry hashes (#checkout, #cart)
function initRouterState(): PageId {
  if (typeof window === 'undefined') return 'home';
  const rawHash = (window.location.hash.replace('#', '') || 'home').split('/')[0];
  const mappedHash: PageId =
    rawHash === 'accessibility' ? 'privacy' : (rawHash as PageId);

  if (isPageReload() || !LANDING_SAFE.includes(mappedHash)) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    return 'home';
  }
  return mappedHash;
}

export default function App() {
  // Active page inside <main id="main">: resolved via initRouterState() (Home on reload)
  const [activePage, setActivePageState] = useState<PageId>(initRouterState);
  const [selectedProduct, setSelectedProduct] = useState<ShopProduct>(SHOP_PRODUCTS_DATA[0]);

  // Update activePage and push hash to history for in-session Back/Forward navigation
  const setActivePage = useCallback((nextPage: PageId) => {
    setActivePageState(nextPage);
    if (typeof window !== 'undefined') {
      const targetHash = nextPage === 'home' ? '#home' : `#${nextPage}`;
      if (window.location.hash !== targetHash) {
        window.history.pushState(null, '', targetHash);
      }
    }
  }, []);

  // Listen to browser Back / Forward (popstate / hashchange) within the active session
  useEffect(() => {
    if (isPageReload()) {
      window.closeCartDrawer?.();
    }
    const onPopOrHash = () => {
      const current = (window.location.hash.replace('#', '') || 'home').split('/')[0];
      const validPages: PageId[] = [
        'home',
        'shop',
        'product',
        'craftsmanship',
        'about',
        'contact',
        'privacy',
        'checkout'
      ];
      const next: PageId =
        current === 'accessibility'
          ? 'privacy'
          : validPages.includes(current as PageId)
          ? (current as PageId)
          : 'home';
      setActivePageState(next);
    };
    window.addEventListener('popstate', onPopOrHash);
    window.addEventListener('hashchange', onPopOrHash);
    return () => {
      window.removeEventListener('popstate', onPopOrHash);
      window.removeEventListener('hashchange', onPopOrHash);
    };
  }, []);

  const [cartItems, setCartItems] = useState<CartItem[]>(() =>
    typeof window !== 'undefined' && window.cartState ? [...window.cartState.items] : []
  );
  const [cartDrawerHidden, setCartDrawerHidden] = useState<boolean>(true);
  const [cartDrawerAnimClass, setCartDrawerAnimClass] = useState<'is-open' | 'is-closing' | ''>('');
  const [removingItemKeys, setRemovingItemKeys] = useState<Record<string, boolean>>({});
  const [fadingQtyKey, setFadingQtyKey] = useState<string | null>(null);
  const [subtotalFading, setSubtotalFading] = useState<boolean>(false);
  const [cartLiveMsg, setCartLiveMsg] = useState<string>('');
  const [cartPopping, setCartPopping] = useState<boolean>(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>('');
  const [isScrolled, setIsScrolled] = useState<boolean>(false);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Card "Added ✓" feedback map (1200ms toggle)
  const [addedCardMap, setAddedCardMap] = useState<Record<string, boolean>>({});

  // Persistent Wishlist state stored in localStorage
  const [wishlistIds, setWishlistIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(WISHLIST_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter((id): id is string => typeof id === 'string');
        }
      }
    } catch {
      // ignore localStorage errors
    }
    return [];
  });

  // Track per-card heart animation state ('save' | 'unsave' | null)
  const [heartAnimMap, setHeartAnimMap] = useState<Record<string, 'save' | 'unsave' | null>>({});

  // =========================================================================
  // PAGE 3: PRODUCT DETAIL STATES
  // =========================================================================
  const galleryViews = useMemo(
    () => getProductGalleryImages(selectedProduct),
    [selectedProduct]
  );
  const [activeGalleryIdx, setActiveGalleryIdx] = useState<number>(0);
  const [displayedGalleryIdx, setDisplayedGalleryIdx] = useState<number>(0);
  const [gallerySwappingOut, setGallerySwappingOut] = useState<boolean>(false);

  // Lightbox state
  const [lightboxHidden, setLightboxHidden] = useState<boolean>(true);
  const [lightboxAnimClass, setLightboxAnimClass] = useState<'is-open' | 'is-closing' | ''>('');
  const [pdpLength, setPdpLength] = useState<'standard' | 'long'>('standard');
  const [pdpBtnAdded, setPdpBtnAdded] = useState<boolean>(false);
  const [openAccordion, setOpenAccordion] = useState<'materials' | 'care' | 'shipping' | null>(
    'materials'
  );

  // Toast state (fixed bottom-right, rendered once)
  const [toastHidden, setToastHidden] = useState<boolean>(true);
  const [toastAnimClass, setToastAnimClass] = useState<'is-visible' | 'is-hiding' | ''>('');
  const [toastMessage, setToastMessage] = useState<string>('The Midnight added to cart');
  const [toastHovered, setToastHovered] = useState<boolean>(false);

  // =========================================================================
  // PAGE 2: SHOP FILTER & MODAL STATES
  // =========================================================================
  const [filters, setFilters] = useState<FilterState>({
    color: [],
    pattern: [],
    fabric: [],
    price: []
  });
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'name-asc'>(
    'featured'
  );
  const [openDropdown, setOpenDropdown] = useState<FilterCategory | null>(null);
  const [filterPhase, setFilterPhase] = useState<'idle' | 'fading-out' | 'fading-in'>('idle');
  const [displayedIds, setDisplayedIds] = useState<string[]>(() =>
    SHOP_PRODUCTS_DATA.map((p) => p.id)
  );
  const [mobileSheetHidden, setMobileSheetHidden] = useState<boolean>(true);
  const [mobileSheetOpenClass, setMobileSheetOpenClass] = useState<boolean>(false);
  const [loadMoreState, setLoadMoreState] = useState<'idle' | 'loading' | 'exhausted'>('idle');
  const [loadMoreLiveText, setLoadMoreLiveText] = useState<string>('');
  const [qvProduct, setQvProduct] = useState<ShopProduct>(SHOP_PRODUCTS_DATA[0]);
  const [qvLength, setQvLength] = useState<'Standard' | 'Long'>('Standard');
  const [modalHidden, setModalHidden] = useState<boolean>(true);
  const [modalAnimClass, setModalAnimClass] = useState<'is-open' | 'is-closing' | ''>('');

  // =========================================================================
  // PAGE 1: HOME NEWSLETTER & GLOBAL COOKIE STATES
  // =========================================================================
  const [emailValue, setEmailValue] = useState<string>('');
  const [newsletterSubscribed, setNewsletterSubscribed] = useState<boolean>(false);
  const [newsletterErrorFlash, setNewsletterErrorFlash] = useState<boolean>(false);
  const [newsletterStatusMsg, setNewsletterStatusMsg] = useState<string>('');

  const [cookieState, setCookieState] = useState<'unmounted' | 'waiting' | 'visible' | 'hiding'>(
    () => {
      try {
        if (localStorage.getItem('cookiesAccepted') === 'true') {
          return 'unmounted';
        }
      } catch {
        // ignore storage errors
      }
      return 'waiting';
    }
  );

  // Refs
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchBtnRef = useRef<HTMLButtonElement | null>(null);
  const cartBtnRef = useRef<HTMLButtonElement | null>(null);
  const cartPanelRef = useRef<HTMLElement | null>(null);
  const cartCloseBtnRef = useRef<HTMLButtonElement | null>(null);
  const newsletterInputRef = useRef<HTMLInputElement | null>(null);
  const popTimeoutRef = useRef<number | null>(null);
  const qtyFadeTimeoutRef = useRef<number | null>(null);
  const filterBarRef = useRef<HTMLDivElement | null>(null);
  const modalPanelRef = useRef<HTMLDivElement | null>(null);
  const modalCloseBtnRef = useRef<HTMLButtonElement | null>(null);
  const qvTriggerBtnRef = useRef<HTMLButtonElement | null>(null);
  const mobileFilterBtnRef = useRef<HTMLButtonElement | null>(null);
  const mobileSheetPanelRef = useRef<HTMLDivElement | null>(null);

  // PDP Refs
  const galleryMainRef = useRef<HTMLDivElement | null>(null);
  const zoomRafRef = useRef<number | null>(null);
  const lightboxRef = useRef<HTMLDivElement | null>(null);
  const lightboxCloseBtnRef = useRef<HTMLButtonElement | null>(null);
  const lightboxOpenerRef = useRef<HTMLElement | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const pdpBtnTimerRef = useRef<number | null>(null);
  const materialsDetailsRef = useRef<HTMLDetailsElement | null>(null);

  // =========================================================================
  // PAGE 4: CRAFTSMANSHIP STATES & REFS
  // =========================================================================
  const [stitchDrawn, setStitchDrawn] = useState<boolean>(false);
  const [litSteps, setLitSteps] = useState<boolean[]>([false, false, false, false]);
  const [isMobileStitch, setIsMobileStitch] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 768px)').matches : false
  );
  const craftProcessRef = useRef<HTMLElement | null>(null);
  const craftStepTimersRef = useRef<number[]>([]);
  const craftVideoRef = useRef<HTMLVideoElement | null>(null);
  const [craftVideoPaused, setCraftVideoPaused] = useState<boolean>(true);
  const [craftVideoHasSrc, setCraftVideoHasSrc] = useState<boolean>(false);

  // =========================================================================
  // PAGE 6: CONTACT STATES & REFS
  // =========================================================================
  const [contactName, setContactName] = useState<string>('');
  const [contactEmail, setContactEmail] = useState<string>('');
  const [contactSubject, setContactSubject] = useState<string>('General enquiry');
  const [contactMessage, setContactMessage] = useState<string>('');
  const [contactHoneypot, setContactHoneypot] = useState<string>('');
  const [contactErrors, setContactErrors] = useState<{
    name?: string;
    email?: string;
    message?: string;
  }>({});
  const [contactSubmitState, setContactSubmitState] = useState<'idle' | 'loading' | 'success'>(
    'idle'
  );
  const [contactCheckDrawn, setContactCheckDrawn] = useState<boolean>(false);
  const [contactShowSendAnother, setContactShowSendAnother] = useState<boolean>(false);
  const [contactStatusText, setContactStatusText] = useState<string>('');
  const [openContactFaq, setOpenContactFaq] = useState<number | null>(0);

  const contactNameRef = useRef<HTMLInputElement | null>(null);
  const contactEmailRef = useRef<HTMLInputElement | null>(null);
  const contactMessageRef = useRef<HTMLTextAreaElement | null>(null);
  const sendAnotherBtnRef = useRef<HTMLButtonElement | null>(null);
  const contactStatusRef = useRef<HTMLParagraphElement | null>(null);
  const contactTimersRef = useRef<number[]>([]);

  // Sync wishlistIds to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlistIds));
    } catch {
      // ignore
    }
  }, [wishlistIds]);

  // =========================================================================
  // 4. GLOBAL CART STATE MODULE + DRAWER CONTROLLERS
  // =========================================================================
  const syncFromWindowCart = useCallback((announceSubtotal = false) => {
    const nextItems = [...window.cartState.items];
    savePersistedCart(nextItems);
    setCartItems(nextItems);
    if (announceSubtotal) {
      setCartLiveMsg(`Cart updated. Subtotal $${window.cartState.subtotal}.`);
    }
  }, []);

  const triggerSubtotalCrossfade = useCallback((itemKey?: string) => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    setSubtotalFading(true);
    if (itemKey) {
      setFadingQtyKey(itemKey);
    }
    if (qtyFadeTimeoutRef.current) {
      window.clearTimeout(qtyFadeTimeoutRef.current);
    }
    qtyFadeTimeoutRef.current = window.setTimeout(() => {
      setSubtotalFading(false);
      setFadingQtyKey(null);
    }, 200);
  }, []);

  const openCartDrawer = useCallback(() => {
    setCartDrawerHidden(false);
    document.documentElement.style.overflow = 'hidden';

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      setCartDrawerAnimClass('is-open');
      window.requestAnimationFrame(() => {
        cartCloseBtnRef.current?.focus();
      });
      return;
    }

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setCartDrawerAnimClass('is-open');
        cartCloseBtnRef.current?.focus();
      });
    });
  }, []);

  const closeCartDrawer = useCallback(() => {
    if (cartDrawerHidden) return;

    const finalizeClose = () => {
      setCartDrawerHidden(true);
      setCartDrawerAnimClass('');
      document.documentElement.style.overflow = '';
      cartBtnRef.current?.focus();
    };

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const panelEl = cartPanelRef.current;
    if (reducedMotion || !panelEl) {
      finalizeClose();
      return;
    }

    setCartDrawerAnimClass('is-closing');
    const onTransitionEnd = (e: TransitionEvent) => {
      if (e.target !== panelEl) return;
      panelEl.removeEventListener('transitionend', onTransitionEnd);
      finalizeClose();
    };
    panelEl.addEventListener('transitionend', onTransitionEnd);
  }, [cartDrawerHidden]);

  const finalizeRemoveFromCart = useCallback(
    (itemId: string, length = 'Standard') => {
      window.cartState.items = window.cartState.items.filter(
        (item) => !(item.id === itemId && item.length === length)
      );
      setRemovingItemKeys((prev) => {
        const next = { ...prev };
        delete next[`${itemId}::${length}`];
        return next;
      });
      triggerSubtotalCrossfade();
      syncFromWindowCart(true);
    },
    [syncFromWindowCart, triggerSubtotalCrossfade]
  );

  const removeFromCart = useCallback(
    (itemId: string, length = 'Standard') => {
      const key = `${itemId}::${length}`;
      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const rowExistsInDom =
        !cartDrawerHidden &&
        Boolean(
          cartPanelRef.current?.querySelector(
            `.cart-item-collapse[data-key="${CSS.escape(key)}"]`
          )
        );

      if (reducedMotion || !rowExistsInDom) {
        finalizeRemoveFromCart(itemId, length);
        return;
      }

      setRemovingItemKeys((prev) => ({ ...prev, [key]: true }));
    },
    [cartDrawerHidden, finalizeRemoveFromCart]
  );

  const updateQty = useCallback(
    (itemId: string, length: string, qty: number) => {
      const normalizedLength = length || 'Standard';
      if (qty <= 0) {
        removeFromCart(itemId, normalizedLength);
        return;
      }
      const existing = window.cartState.items.find(
        (item) => item.id === itemId && item.length === normalizedLength
      );
      if (!existing) return;
      existing.qty = qty;
      triggerSubtotalCrossfade(`${itemId}::${normalizedLength}`);
      syncFromWindowCart(true);
    },
    [removeFromCart, syncFromWindowCart, triggerSubtotalCrossfade]
  );

  const clearCart = useCallback(() => {
    window.cartState.items = [];
    setRemovingItemKeys({});
    syncFromWindowCart(true);
  }, [syncFromWindowCart]);

  const triggerAddToCart = useCallback(
    (product?: CartProductInput) => {
      let resolved: CartProductInput;
      if (!product || !product.id) {
        console.warn(
          '[Maison Tie] window.addToCart() called without product object — using default placeholder.'
        );
        const fallback = SHOP_PRODUCTS_DATA[0];
        resolved = {
          id: fallback.id,
          name: fallback.name,
          price: fallback.price,
          length: 'Standard',
          image: fallback.svgUri
        };
      } else {
        resolved = {
          id: product.id,
          name: product.name,
          price: Number(product.price) || 185,
          length: product.length || 'Standard',
          image: product.image || SHOP_PRODUCTS_DATA[0].svgUri
        };
      }

      const normalizedLength = resolved.length || 'Standard';
      const existing = window.cartState.items.find(
        (item) => item.id === resolved.id && item.length === normalizedLength
      );

      if (existing) {
        existing.qty += 1;
        triggerSubtotalCrossfade(`${resolved.id}::${normalizedLength}`);
      } else {
        window.cartState.items.push({
          id: resolved.id,
          name: resolved.name,
          price: resolved.price,
          length: normalizedLength,
          qty: 1,
          image: resolved.image
        });
        triggerSubtotalCrossfade();
      }

      syncFromWindowCart(true);

      setCartPopping(false);
      window.requestAnimationFrame(() => {
        setCartPopping(true);
      });

      if (popTimeoutRef.current) {
        window.clearTimeout(popTimeoutRef.current);
      }
      popTimeoutRef.current = window.setTimeout(() => {
        setCartPopping(false);
      }, 450);

      setLiveAnnouncement('');
      window.setTimeout(() => {
        setLiveAnnouncement(`${resolved.name} added to cart.`);
      }, 20);

      openCartDrawer();
    },
    [openCartDrawer, syncFromWindowCart, triggerSubtotalCrossfade]
  );

  useEffect(() => {
    window.addToCart = triggerAddToCart;
    window.removeFromCart = removeFromCart;
    window.updateQty = updateQty;
    window.clearCart = clearCart;
    window.openCartDrawer = openCartDrawer;
    window.closeCartDrawer = closeCartDrawer;
    return () => {
      if (popTimeoutRef.current) {
        window.clearTimeout(popTimeoutRef.current);
      }
      if (qtyFadeTimeoutRef.current) {
        window.clearTimeout(qtyFadeTimeoutRef.current);
      }
    };
  }, [
    triggerAddToCart,
    removeFromCart,
    updateQty,
    clearCart,
    openCartDrawer,
    closeCartDrawer
  ]);

  const cartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.qty, 0),
    [cartItems]
  );
  const cartSubtotal = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.qty * item.price, 0),
    [cartItems]
  );

  // 3b. HEADER SCROLL SHADOW — Throttled with requestAnimationFrame (scroll > 40px -> .scrolled)
  useEffect(() => {
    let ticking = false;
    const updateScrollState = () => {
      setIsScrolled(window.scrollY > 40);
      ticking = false;
    };

    const onScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(updateScrollState);
        ticking = true;
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    updateScrollState();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // ONE SHARED INTERSECTION OBSERVER — Reused for all cards & [data-reveal] elements
  useEffect(() => {
    const elements = document.querySelectorAll<HTMLElement>('.js-reveal, [data-reveal]');
    if (!('IntersectionObserver' in window)) {
      elements.forEach((el) => {
        el.classList.add('is-visible', 'is-revealed');
        const sig = el.querySelector('.signature');
        if (sig) sig.classList.add('is-signed');
      });
      return;
    }

    const observer = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const target = entry.target as HTMLElement;
            const delay = target.getAttribute('data-delay');
            if (delay) {
              target.style.transitionDelay = `${delay}ms`;
            }
            target.classList.add('is-visible', 'is-revealed');
            const sig = target.querySelector('.signature');
            if (sig) {
              sig.classList.add('is-signed');
            }
            obs.unobserve(target);
          }
        });
      },
      { threshold: 0.2 }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [activePage, selectedProduct]);

  // PAGE 4: CRAFTSMANSHIP — Responsive Stitch-Line Path Swap + Process Observer + Sequenced Timers
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 768px)');
    const onMqChange = (e: MediaQueryListEvent) => setIsMobileStitch(e.matches);
    setIsMobileStitch(mq.matches);
    mq.addEventListener('change', onMqChange);
    return () => mq.removeEventListener('change', onMqChange);
  }, []);

  useEffect(() => {
    if (activePage !== 'craftsmanship') return;

    const clearStepTimers = () => {
      craftStepTimersRef.current.forEach((id) => window.clearTimeout(id));
      craftStepTimersRef.current = [];
    };

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const vid = craftVideoRef.current;
    if (vid) {
      const hasSource = Boolean(vid.currentSrc || vid.getAttribute('src') || vid.querySelector('source'));
      setCraftVideoHasSrc(hasSource);
      if (reducedMotion) {
        vid.pause();
        setCraftVideoPaused(true);
      }
    }

    if (reducedMotion) {
      setStitchDrawn(true);
      setLitSteps([true, true, true, true]);
      return;
    }

    setStitchDrawn(false);
    setLitSteps([false, false, false, false]);

    const onVisibilityChange = () => {
      if (document.hidden) {
        clearStepTimers();
        setStitchDrawn(true);
        setLitSteps([true, true, true, true]);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const processEl = craftProcessRef.current;
    if (!processEl || !('IntersectionObserver' in window)) {
      setStitchDrawn(true);
      setLitSteps([true, true, true, true]);
      return () => {
        clearStepTimers();
        document.removeEventListener('visibilitychange', onVisibilityChange);
      };
    }

    const processObserver = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setStitchDrawn(true);
            const scheduleDelays = [0, 550, 1100, 1650];
            scheduleDelays.forEach((delayMs, idx) => {
              const tId = window.setTimeout(() => {
                setLitSteps((prev) => {
                  const next = [...prev];
                  next[idx] = true;
                  return next;
                });
              }, delayMs);
              craftStepTimersRef.current.push(tId);
            });
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.3 }
    );

    processObserver.observe(processEl);

    return () => {
      clearStepTimers();
      processObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [activePage]);

  // 7. COOKIE BANNER — Slides up from bottom after 1200ms delay on first visit
  useEffect(() => {
    if (cookieState !== 'waiting') return;
    const timer = window.setTimeout(() => {
      setCookieState('visible');
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [cookieState]);

  const handleAcceptCookies = useCallback(() => {
    try {
      localStorage.setItem('cookiesAccepted', 'true');
    } catch {
      // ignore
    }
    setCookieState('hiding');
    window.setTimeout(() => {
      setCookieState('unmounted');
    }, 300);
  }, []);

  // 3d. SEARCH ICON CLICK
  const toggleSearch = () => {
    setSearchOpen((prev) => {
      const next = !prev;
      if (next) {
        window.setTimeout(() => {
          searchInputRef.current?.focus();
        }, 50);
      }
      return next;
    });
  };

  const closeSearch = useCallback((returnFocus = true) => {
    setSearchOpen(false);
    if (returnFocus) {
      searchBtnRef.current?.focus();
    }
  }, []);

  // Navigate to Product Detail page for a given product
  const openProductDetail = (product: ShopProduct) => {
    setSelectedProduct(product);
    setActiveGalleryIdx(0);
    setDisplayedGalleryIdx(0);
    setGallerySwappingOut(false);
    setPdpBtnAdded(false);
    setActivePage('product');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // =========================================================================
  // PAGE 3: GALLERY THUMBNAIL CROSSFADE (200ms out -> src swap -> 300ms in)
  // =========================================================================
  const handleSelectThumbnail = useCallback(
    (index: number) => {
      if (index === activeGalleryIdx) return;
      setActiveGalleryIdx(index);

      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (reducedMotion) {
        setDisplayedGalleryIdx(index);
        setGallerySwappingOut(false);
        return;
      }

      setGallerySwappingOut(true);
      window.setTimeout(() => {
        setDisplayedGalleryIdx(index);
        window.requestAnimationFrame(() => {
          setGallerySwappingOut(false);
        });
      }, 200);
    },
    [activeGalleryIdx]
  );

  // =========================================================================
  // PAGE 3: HOVER-ZOOM PAN (rAF-throttled, disabled under reduced-motion or hover:none)
  // =========================================================================
  const handleGalleryMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const canHoverZoom =
      typeof window !== 'undefined' &&
      window.matchMedia('(hover: hover)').matches &&
      window.matchMedia('(prefers-reduced-motion: no-preference)').matches;

    if (!canHoverZoom || !galleryMainRef.current) return;

    const clientX = e.clientX;
    const clientY = e.clientY;

    if (zoomRafRef.current) return;
    zoomRafRef.current = window.requestAnimationFrame(() => {
      if (galleryMainRef.current) {
        const rect = galleryMainRef.current.getBoundingClientRect();
        const xPct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
        const yPct = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
        galleryMainRef.current.style.setProperty('--origin-x', `${xPct.toFixed(1)}%`);
        galleryMainRef.current.style.setProperty('--origin-y', `${yPct.toFixed(1)}%`);
      }
      zoomRafRef.current = null;
    });
  };

  const handleGalleryMouseLeave = () => {
    if (zoomRafRef.current) {
      window.cancelAnimationFrame(zoomRafRef.current);
      zoomRafRef.current = null;
    }
    if (galleryMainRef.current) {
      galleryMainRef.current.style.setProperty('--origin-x', '50%');
      galleryMainRef.current.style.setProperty('--origin-y', '50%');
    }
  };

  // =========================================================================
  // PAGE 3: LIGHTBOX OPEN/CLOSE + SWIPE + ARROWS + FOCUS TRAP
  // =========================================================================
  const openLightbox = (opener: HTMLElement) => {
    lightboxOpenerRef.current = opener;
    setLightboxHidden(false);
    document.documentElement.style.overflow = 'hidden';
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setLightboxAnimClass('is-open');
        lightboxCloseBtnRef.current?.focus();
      });
    });
  };

  const closeLightbox = useCallback(() => {
    if (lightboxHidden) return;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const finalize = () => {
      setLightboxHidden(true);
      setLightboxAnimClass('');
      document.documentElement.style.overflow = '';
      lightboxOpenerRef.current?.focus();
    };

    if (reducedMotion) {
      finalize();
      return;
    }

    setLightboxAnimClass('is-closing');
    window.setTimeout(finalize, 250);
  }, [lightboxHidden]);

  const stepLightboxImage = useCallback(
    (delta: number) => {
      const next = (activeGalleryIdx + delta + galleryViews.length) % galleryViews.length;
      handleSelectThumbnail(next);
    },
    [activeGalleryIdx, galleryViews.length, handleSelectThumbnail]
  );

  // =========================================================================
  // PAGE 3: TOAST NOTIFICATION (3500ms auto-hide, pause on hover, re-trigger reset)
  // =========================================================================
  const hideToast = useCallback(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      setToastHidden(true);
      setToastAnimClass('');
      return;
    }

    setToastAnimClass('is-hiding');
    window.setTimeout(() => {
      setToastHidden(true);
      setToastAnimClass('');
    }, 250);
  }, []);

  const showToast = useCallback((productName: string) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }

    setToastMessage(`${productName} added to cart`);
    setToastHidden(false);
    setToastAnimClass('');

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setToastAnimClass('is-visible');
      });
    });
  }, []);

  useEffect(() => {
    if (toastHidden || toastAnimClass !== 'is-visible' || toastHovered) return;
    toastTimerRef.current = window.setTimeout(() => {
      hideToast();
    }, 3500);

    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [toastHidden, toastAnimClass, toastHovered, toastMessage, hideToast]);

  // =========================================================================
  // PAGE 3: GLOBAL ADD-TO-CART WRAPPER (window.addToCart + showToast + flashButton + dataLayer)
  // =========================================================================
  const handlePdpAddToCart = (product: ShopProduct) => {
    const chosenLength = pdpLength === 'long' ? 'Long' : 'Standard';
    window.addToCart({
      id: product.id,
      name: product.name,
      price: product.price,
      length: chosenLength,
      image: product.svgUri
    });
    showToast(product.name);

    // Analytics hook if window.dataLayer is present
    if (Array.isArray(window.dataLayer)) {
      window.dataLayer.push({
        event: 'add_to_cart',
        ecommerce: {
          currency: 'USD',
          value: product.price,
          items: [{ item_id: 'MT-MID-001', item_name: product.name, price: product.price }]
        }
      });
    }

    setPdpBtnAdded(true);
    if (pdpBtnTimerRef.current) {
      window.clearTimeout(pdpBtnTimerRef.current);
    }
    pdpBtnTimerRef.current = window.setTimeout(() => {
      setPdpBtnAdded(false);
    }, 1600);
  };

  // Related ties (The Estate, The Meridian, The Regent)
  const relatedTies = useMemo(() => {
    const preferredIds = ['estate', 'meridian', 'regent'];
    const list = SHOP_PRODUCTS_DATA.filter(
      (p) => preferredIds.includes(p.id) && p.id !== selectedProduct.id
    );
    if (list.length < 3) {
      const extra = SHOP_PRODUCTS_DATA.filter(
        (p) => p.id !== selectedProduct.id && !list.some((x) => x.id === p.id)
      );
      return [...list, ...extra].slice(0, 3);
    }
    return list.slice(0, 3);
  }, [selectedProduct.id]);

  // JSON-LD Product structured data object
  const productJsonLd = useMemo(
    () => ({
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: selectedProduct.name,
      sku: 'MT-MID-001',
      description:
        'Deep navy silk with a matte finish. Hand-rolled edges, 8cm width. Made in Como, Italy.',
      image: galleryViews.map((g) => g.fullUri),
      brand: {
        '@type': 'Brand',
        name: 'Maison Tie'
      },
      offers: {
        '@type': 'Offer',
        url: `https://maisontie.com/ties/${selectedProduct.id}`,
        priceCurrency: 'USD',
        price: String(selectedProduct.price),
        availability: 'https://schema.org/InStock'
      }
    }),
    [selectedProduct, galleryViews]
  );

  // =========================================================================
  // PAGE 2: SHOP FILTER & MODAL HANDLERS
  // =========================================================================
  const matchingProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = SHOP_PRODUCTS_DATA.filter((item) => {
      const matchColor = filters.color.length === 0 || filters.color.includes(item.color);
      const matchPattern = filters.pattern.length === 0 || filters.pattern.includes(item.pattern);
      const matchFabric = filters.fabric.length === 0 || filters.fabric.includes(item.fabric);
      const matchPrice = matchesPriceBucket(item.price, filters.price);
      const matchQuery =
        q === '' ||
        item.name.toLowerCase().includes(q) ||
        item.color.toLowerCase().includes(q) ||
        item.pattern.toLowerCase().includes(q) ||
        item.fabric.toLowerCase().includes(q);
      return matchColor && matchPattern && matchFabric && matchPrice && matchQuery;
    });

    const sorted = [...filtered];
    if (sortBy === 'price-asc') {
      sorted.sort((a, b) => a.price - b.price);
    } else if (sortBy === 'price-desc') {
      sorted.sort((a, b) => b.price - a.price);
    } else if (sortBy === 'name-asc') {
      sorted.sort((a, b) => a.name.localeCompare(b.name));
    }
    return sorted;
  }, [filters, sortBy, searchQuery]);

  useEffect(() => {
    const nextIds = matchingProducts.map((p) => p.id);
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      setDisplayedIds(nextIds);
      setFilterPhase('idle');
      return;
    }

    setFilterPhase('fading-out');
    const timer = window.setTimeout(() => {
      window.requestAnimationFrame(() => {
        setDisplayedIds(nextIds);
        setFilterPhase('fading-in');
      });
    }, 150);

    return () => window.clearTimeout(timer);
  }, [matchingProducts]);

  const totalActiveFilters =
    filters.color.length + filters.pattern.length + filters.fabric.length + filters.price.length;

  const toggleFilterValue = (category: FilterCategory, value: string) => {
    setFilters((prev) => {
      const exists = prev[category].includes(value);
      const nextGroup = exists
        ? prev[category].filter((v) => v !== value)
        : [...prev[category], value];
      return { ...prev, [category]: nextGroup };
    });
  };

  const clearAllFilters = () => {
    setFilters({ color: [], pattern: [], fabric: [], price: [] });
    setSearchQuery('');
    setOpenDropdown(null);
  };

  useEffect(() => {
    if (!openDropdown) return;
    const handleDocClick = (e: MouseEvent) => {
      if (filterBarRef.current && !filterBarRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleDocClick);
    return () => document.removeEventListener('mousedown', handleDocClick);
  }, [openDropdown]);

  const openQuickView = (product: ShopProduct, triggerEl: HTMLButtonElement) => {
    qvTriggerBtnRef.current = triggerEl;
    setQvProduct(product);
    setQvLength('Standard');
    setModalHidden(false);
    document.documentElement.style.overflow = 'hidden';

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setModalAnimClass('is-open');
        modalCloseBtnRef.current?.focus();
      });
    });
  };

  const closeQuickView = useCallback(() => {
    if (modalHidden) return;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const finalizeClose = () => {
      setModalHidden(true);
      setModalAnimClass('');
      document.documentElement.style.overflow = '';
      qvTriggerBtnRef.current?.focus();
    };

    if (reducedMotion || !modalPanelRef.current) {
      finalizeClose();
      return;
    }

    setModalAnimClass('is-closing');
    const panelEl = modalPanelRef.current;
    const onTransitionEnd = (e: TransitionEvent) => {
      if (e.target !== panelEl) return;
      panelEl.removeEventListener('transitionend', onTransitionEnd);
      finalizeClose();
    };
    panelEl.addEventListener('transitionend', onTransitionEnd);
  }, [modalHidden]);

  const openMobileSheet = () => {
    setMobileSheetHidden(false);
    document.documentElement.style.overflow = 'hidden';
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setMobileSheetOpenClass(true);
        const firstFocusable = mobileSheetPanelRef.current?.querySelector<HTMLElement>(
          'button, input, select'
        );
        firstFocusable?.focus();
      });
    });
  };

  const closeMobileSheet = useCallback(() => {
    if (mobileSheetHidden) return;
    setMobileSheetOpenClass(false);
    document.documentElement.style.overflow = '';
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion || !mobileSheetPanelRef.current) {
      setMobileSheetHidden(true);
      mobileFilterBtnRef.current?.focus();
      return;
    }

    const panel = mobileSheetPanelRef.current;
    const onEnd = (e: TransitionEvent) => {
      if (e.target !== panel) return;
      panel.removeEventListener('transitionend', onEnd);
      setMobileSheetHidden(true);
      mobileFilterBtnRef.current?.focus();
    };
    panel.addEventListener('transitionend', onEnd);
  }, [mobileSheetHidden]);

  // Global keydown listener: Escape + Arrows + Focus Trap for Lightbox, Quick-View Modal, and Mobile Sheet
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!lightboxHidden) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closeLightbox();
          return;
        }
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          stepLightboxImage(-1);
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          stepLightboxImage(1);
          return;
        }
      }

      if (e.key === 'Escape') {
        if (!cartDrawerHidden) {
          e.preventDefault();
          closeCartDrawer();
          return;
        }
        if (!modalHidden) {
          e.preventDefault();
          closeQuickView();
          return;
        }
        if (!mobileSheetHidden) {
          e.preventDefault();
          closeMobileSheet();
          return;
        }
        if (openDropdown) {
          e.preventDefault();
          setOpenDropdown(null);
          return;
        }
        if (searchOpen) {
          closeSearch(true);
          return;
        }
        if (cookieState === 'visible') {
          handleAcceptCookies();
        }
      }

      if (e.key === 'Tab') {
        const activeTrapContainer = !cartDrawerHidden
          ? cartPanelRef.current
          : !lightboxHidden
          ? lightboxRef.current
          : !modalHidden
          ? modalPanelRef.current
          : !mobileSheetHidden
          ? mobileSheetPanelRef.current
          : null;

        if (activeTrapContainer) {
          const focusables = activeTrapContainer.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
          );
          if (focusables.length > 0) {
            const first = focusables[0];
            const last = focusables[focusables.length - 1];
            if (e.shiftKey && document.activeElement === first) {
              e.preventDefault();
              last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault();
              first.focus();
            }
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    cartDrawerHidden,
    lightboxHidden,
    modalHidden,
    mobileSheetHidden,
    openDropdown,
    searchOpen,
    cookieState,
    closeCartDrawer,
    closeLightbox,
    stepLightboxImage,
    closeQuickView,
    closeMobileSheet,
    closeSearch,
    handleAcceptCookies
  ]);

  // Card Add-to-Cart click -> calls window.addToCart(product) + flashes "Added ✓" for 1200ms
  const handleCardAddToCart = (product: ShopProduct, length: 'Standard' | 'Long' = 'Standard') => {
    window.addToCart({
      id: product.id,
      name: product.name,
      price: product.price,
      length,
      image: product.svgUri
    });
    if (activePage === 'product') {
      showToast(product.name);
    }
    setAddedCardMap((prev) => ({ ...prev, [product.id]: true }));
    window.setTimeout(() => {
      setAddedCardMap((prev) => ({ ...prev, [product.id]: false }));
    }, 1200);
  };

  const handleModalAddToCart = () => {
    closeQuickView();
    handleCardAddToCart(qvProduct, qvLength);
  };

  const handleLoadMore = () => {
    if (loadMoreState !== 'idle') return;
    setLoadMoreState('loading');
    setLoadMoreLiveText('Loading more ties...');
    window.setTimeout(() => {
      setLoadMoreState('exhausted');
      setLoadMoreLiveText("You've seen everything");
    }, 500);
  };

  // Wishlist Heart Toggle handler
  const handleToggleWishlist = (tieId: string, tieName: string) => {
    const currentlySaved = wishlistIds.includes(tieId);
    const nextAction: 'save' | 'unsave' = currentlySaved ? 'unsave' : 'save';

    setWishlistIds((prev) =>
      prev.includes(tieId) ? prev.filter((item) => item !== tieId) : [...prev, tieId]
    );

    setHeartAnimMap((prev) => ({ ...prev, [tieId]: null }));
    window.requestAnimationFrame(() => {
      setHeartAnimMap((prev) => ({ ...prev, [tieId]: nextAction }));
    });
    window.setTimeout(() => {
      setHeartAnimMap((prev) => ({ ...prev, [tieId]: null }));
    }, 450);

    setLiveAnnouncement('');
    window.setTimeout(() => {
      setLiveAnnouncement(
        currentlySaved ? `${tieName} removed from wishlist.` : `${tieName} saved to wishlist.`
      );
    }, 20);
  };

  const handleClearWishlist = () => {
    setWishlistIds([]);
    setLiveAnnouncement('Wishlist cleared.');
  };

  const handleAddAllWishlistToCart = () => {
    const itemsToAdd = SHOP_PRODUCTS_DATA.filter((tie) => wishlistIds.includes(tie.id));
    itemsToAdd.forEach((tie) => {
      window.addToCart({
        id: tie.id,
        name: tie.name,
        price: tie.price,
        length: 'Standard',
        image: tie.svgUri
      });
    });
    setLiveAnnouncement(`${itemsToAdd.length} wishlist items added to cart.`);
  };

  const handleNewsletterSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const input = newsletterInputRef.current;
    if (!input) return;

    const trimmed = emailValue.trim();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(trimmed)) {
      input.setCustomValidity('Please enter a valid email address.');
      input.reportValidity();
      setNewsletterStatusMsg('Please enter a valid email address.');
      setNewsletterErrorFlash(false);
      window.requestAnimationFrame(() => {
        setNewsletterErrorFlash(true);
      });
      window.setTimeout(() => {
        setNewsletterErrorFlash(false);
      }, 420);
      return;
    }

    input.setCustomValidity('');
    setNewsletterSubscribed(true);
    setNewsletterStatusMsg('Thank you — check your inbox.');
  };

  // =========================================================================
  // PAGE 6: CONTACT FORM VALIDATION & CHOREOGRAPHY HANDLERS
  // =========================================================================
  const validateContactField = (field: 'name' | 'email' | 'message', val: string): string => {
    const trimmed = val.trim();
    if (field === 'name') {
      if (trimmed.length < 2) return 'Please enter your name (at least 2 characters).';
      return '';
    }
    if (field === 'email') {
      const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!trimmed || !emailRe.test(trimmed)) return 'Please enter a valid email address.';
      return '';
    }
    if (field === 'message') {
      if (trimmed.length < 10) return 'Please enter a message of at least 10 characters.';
      return '';
    }
    return '';
  };

  const handleContactBlur = (field: 'name' | 'email' | 'message', val: string) => {
    const err = validateContactField(field, val);
    setContactErrors((prev) => ({ ...prev, [field]: err || undefined }));
  };

  const handleContactSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (contactSubmitState !== 'idle') return;
    if (contactHoneypot.trim() !== '') return;

    const nameErr = validateContactField('name', contactName);
    const emailErr = validateContactField('email', contactEmail);
    const messageErr = validateContactField('message', contactMessage);

    const nextErrors = {
      name: nameErr || undefined,
      email: emailErr || undefined,
      message: messageErr || undefined
    };
    setContactErrors(nextErrors);

    if (nameErr || emailErr || messageErr) {
      setContactStatusText('Please correct the highlighted fields.');
      if (nameErr) {
        contactNameRef.current?.focus();
      } else if (emailErr) {
        contactEmailRef.current?.focus();
      } else if (messageErr) {
        contactMessageRef.current?.focus();
      }
      return;
    }

    // State 1 — Loading
    setContactSubmitState('loading');
    setContactCheckDrawn(false);
    setContactShowSendAnother(false);
    setContactStatusText('Sending…');

    const t1 = window.setTimeout(() => {
      // State 2 — Success (after 1200ms simulated network)
      setContactSubmitState('success');
      window.requestAnimationFrame(() => {
        setContactCheckDrawn(true);
      });
      setContactStatusText('Message sent. We will reply within one business day.');
      contactStatusRef.current?.focus();

      // State 3 — Reveal "Send another message" link after 4s
      const t2 = window.setTimeout(() => {
        setContactShowSendAnother(true);
        window.requestAnimationFrame(() => {
          sendAnotherBtnRef.current?.focus();
        });
      }, 4000);
      contactTimersRef.current.push(t2);
    }, 1200);
    contactTimersRef.current.push(t1);
  };

  const handleResetContactForm = () => {
    contactTimersRef.current.forEach((id) => window.clearTimeout(id));
    contactTimersRef.current = [];
    setContactName('');
    setContactEmail('');
    setContactSubject('General enquiry');
    setContactMessage('');
    setContactErrors({});
    setContactSubmitState('idle');
    setContactCheckDrawn(false);
    setContactShowSendAnother(false);
    setContactStatusText('');
    window.requestAnimationFrame(() => {
      contactNameRef.current?.focus();
    });
  };

  const savedWishlistItems = SHOP_PRODUCTS_DATA.filter((tie) => wishlistIds.includes(tie.id));

  const visibleShopProducts = useMemo(() => {
    const map = new Map(SHOP_PRODUCTS_DATA.map((p) => [p.id, p]));
    return displayedIds.map((id) => map.get(id)).filter((p): p is ShopProduct => Boolean(p));
  }, [displayedIds]);

  const currentGalleryItem = galleryViews[displayedGalleryIdx] || galleryViews[0];

  // =========================================================================
  // PAGE 8: CHECKOUT STATES, VALIDATION & CHOREOGRAPHY
  // =========================================================================
  const [checkoutStep, setCheckoutStep] = useState<1 | 2 | 3>(1);
  const [chkEmail, setChkEmail] = useState<string>('');
  const [chkPhone, setChkPhone] = useState<string>('');
  const [chkMarketing, setChkMarketing] = useState<boolean>(false);
  const [chkFullName, setChkFullName] = useState<string>('');
  const [chkAddress1, setChkAddress1] = useState<string>('');
  const [chkAddress2, setChkAddress2] = useState<string>('');
  const [chkCity, setChkCity] = useState<string>('');
  const [chkPostal, setChkPostal] = useState<string>('');
  const [chkCountry, setChkCountry] = useState<string>('Italy');
  const [chkStateRegion, setChkStateRegion] = useState<string>('');
  const [chkDelivery, setChkDelivery] = useState<DeliveryMethodId>('standard');
  const [chkCardNumber, setChkCardNumber] = useState<string>('');
  const [chkExpiry, setChkExpiry] = useState<string>('');
  const [chkCvc, setChkCvc] = useState<string>('');
  const [chkCardName, setChkCardName] = useState<string>('');

  type CheckoutFieldKey =
    | 'email'
    | 'phone'
    | 'fullName'
    | 'address1'
    | 'city'
    | 'postal'
    | 'stateRegion'
    | 'cardNumber'
    | 'expiry'
    | 'cvc'
    | 'cardName';

  const [chkErrors, setChkErrors] = useState<Partial<Record<CheckoutFieldKey, string>>>({});
  const [chkAlertMsg, setChkAlertMsg] = useState<string>('');
  const [chkSubmitState, setChkSubmitState] = useState<'idle' | 'loading' | 'success' | 'error'>(
    'idle'
  );
  const [chkConfirmed, setChkConfirmed] = useState<boolean>(false);
  const [chkOrderNumber, setChkOrderNumber] = useState<string>('48291');
  const [chkShippingFading, setChkShippingFading] = useState<boolean>(false);
  const [chkTotalFading, setChkTotalFading] = useState<boolean>(false);

  const mainRef = useRef<HTMLElement | null>(null);
  const paymentFieldsetRef = useRef<HTMLFieldSetElement | null>(null);
  const chkStateSelectRef = useRef<HTMLSelectElement | null>(null);
  const chkStateInputRef = useRef<HTMLInputElement | null>(null);
  const chkEmailRef = useRef<HTMLInputElement | null>(null);
  const chkPhoneRef = useRef<HTMLInputElement | null>(null);
  const chkFullNameRef = useRef<HTMLInputElement | null>(null);
  const chkAddress1Ref = useRef<HTMLInputElement | null>(null);
  const chkCityRef = useRef<HTMLInputElement | null>(null);
  const chkPostalRef = useRef<HTMLInputElement | null>(null);
  const chkCardNumberRef = useRef<HTMLInputElement | null>(null);
  const chkExpiryRef = useRef<HTMLInputElement | null>(null);
  const chkCvcRef = useRef<HTMLInputElement | null>(null);
  const chkCardNameRef = useRef<HTMLInputElement | null>(null);
  const chkTimersRef = useRef<number[]>([]);

  const showStateRegionField = chkCountry === 'United States' || chkCountry === 'Other EU';
  const shippingCost = chkDelivery === 'express' ? 15 : 0;
  const checkoutOrderTotal = cartSubtotal + shippingCost;

  // Debounced crossfade when shipping method or cart subtotal changes
  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    setChkTotalFading(true);
    const t = window.setTimeout(() => {
      setChkTotalFading(false);
    }, 200);
    return () => window.clearTimeout(t);
  }, [checkoutOrderTotal]);

  const handleDeliveryChange = (nextMethod: DeliveryMethodId) => {
    if (nextMethod === chkDelivery) return;
    setChkDelivery(nextMethod);

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reducedMotion) {
      setChkShippingFading(true);
      setChkTotalFading(true);
      const t = window.setTimeout(() => {
        setChkShippingFading(false);
        setChkTotalFading(false);
      }, 200);
      chkTimersRef.current.push(t);
    }
  };

  const handleCountryChange = (nextCountry: string) => {
    setChkCountry(nextCountry);
    setChkStateRegion('');
    setChkErrors((prev) => ({ ...prev, stateRegion: undefined, postal: undefined }));

    if (nextCountry === 'United States') {
      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const focusDelay = reducedMotion ? 10 : 250;
      const t = window.setTimeout(() => {
        chkStateSelectRef.current?.focus();
      }, focusDelay);
      chkTimersRef.current.push(t);
    }
  };

  // Single input listener formatting for Card Number (spaces every 4 digits, max 19 digits)
  const handleCardNumberInput = (rawVal: string) => {
    const digits = rawVal.replace(/\D/g, '').slice(0, 19);
    const grouped = digits.replace(/(\d{4})(?=\d)/g, '$1 ');
    setChkCardNumber(grouped);
  };

  // Single input listener formatting for Expiry (MM / YY)
  const handleExpiryInput = (rawVal: string) => {
    const digits = rawVal.replace(/\D/g, '').slice(0, 4);
    if (digits.length >= 3) {
      setChkExpiry(`${digits.slice(0, 2)} / ${digits.slice(2)}`);
    } else {
      setChkExpiry(digits);
    }
  };

  const validateCheckoutField = useCallback(
    (field: CheckoutFieldKey, value: string, countryOverride?: string): string => {
      const trimmed = value.trim();
      const activeCountry = countryOverride ?? chkCountry;

      switch (field) {
        case 'email': {
          const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
          if (!trimmed || !emailRe.test(trimmed)) {
            return 'Please enter a valid email address.';
          }
          return '';
        }
        case 'phone': {
          const digits = trimmed.replace(/\D/g, '');
          if (digits.length < 7) {
            return 'Please enter a valid telephone number.';
          }
          return '';
        }
        case 'fullName': {
          if (trimmed.length < 2) {
            return 'Please enter the recipient’s full name.';
          }
          return '';
        }
        case 'address1': {
          if (trimmed.length < 4) {
            return 'Please enter a street address.';
          }
          return '';
        }
        case 'city': {
          if (trimmed.length < 2) {
            return 'Please enter a city.';
          }
          return '';
        }
        case 'postal': {
          if (!trimmed) return 'Please enter a postal code.';
          if (activeCountry === 'United Kingdom') {
            if (!/^[A-Z0-9 ]{5,8}$/i.test(trimmed)) {
              return 'Enter a valid UK postcode (5–8 alphanumeric characters).';
            }
          } else if (activeCountry === 'United States') {
            if (!/^\d{5}(-\d{4})?$/.test(trimmed)) {
              return 'Enter a valid 5-digit US ZIP code.';
            }
          } else if (activeCountry === 'Italy') {
            if (!/^\d{5}$/.test(trimmed)) {
              return 'Enter a valid 5-digit Italian CAP.';
            }
          } else if (trimmed.length < 3) {
            return 'Please enter a valid postal code.';
          }
          return '';
        }
        case 'stateRegion': {
          if (activeCountry === 'United States' && !trimmed) {
            return 'Please select a state.';
          }
          if (activeCountry === 'Other EU' && trimmed.length < 2) {
            return 'Please enter a region or province.';
          }
          return '';
        }
        case 'cardNumber': {
          const digits = trimmed.replace(/\s+/g, '');
          if (!passesLuhn(digits)) {
            return 'Please enter a valid card number.';
          }
          return '';
        }
        case 'expiry': {
          const match = trimmed.match(/^(\d{2})\s*\/\s*(\d{2})$/);
          if (!match) {
            return 'Enter expiry in MM / YY format.';
          }
          const month = parseInt(match[1], 10);
          const year = 2000 + parseInt(match[2], 10);
          if (month < 1 || month > 12) {
            return 'Enter a valid month (01–12).';
          }
          const now = new Date();
          const currentYear = now.getFullYear();
          const currentMonth = now.getMonth() + 1;
          if (year < currentYear || (year === currentYear && month < currentMonth)) {
            return 'Card expiry date must be in the future.';
          }
          return '';
        }
        case 'cvc': {
          if (!/^\d{3,4}$/.test(trimmed)) {
            return 'Enter a 3 or 4 digit security code.';
          }
          return '';
        }
        case 'cardName': {
          if (trimmed.length < 2) {
            return 'Please enter the name on the card.';
          }
          return '';
        }
        default:
          return '';
      }
    },
    [chkCountry]
  );

  const handleCheckoutBlur = (field: CheckoutFieldKey, val: string) => {
    const err = validateCheckoutField(field, val);
    setChkErrors((prev) => ({ ...prev, [field]: err || undefined }));
  };

  const handleCheckoutSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (chkSubmitState === 'loading' || chkSubmitState === 'success') return;

    const fieldOrder: {
      key: CheckoutFieldKey;
      val: string;
      ref: React.RefObject<HTMLElement | null>;
    }[] = [
      { key: 'email', val: chkEmail, ref: chkEmailRef },
      { key: 'phone', val: chkPhone, ref: chkPhoneRef },
      { key: 'fullName', val: chkFullName, ref: chkFullNameRef },
      { key: 'address1', val: chkAddress1, ref: chkAddress1Ref },
      { key: 'city', val: chkCity, ref: chkCityRef },
      { key: 'postal', val: chkPostal, ref: chkPostalRef },
      ...(showStateRegionField
        ? [
            {
              key: 'stateRegion' as CheckoutFieldKey,
              val: chkStateRegion,
              ref:
                chkCountry === 'United States'
                  ? (chkStateSelectRef as React.RefObject<HTMLElement | null>)
                  : (chkStateInputRef as React.RefObject<HTMLElement | null>)
            }
          ]
        : []),
      { key: 'cardNumber', val: chkCardNumber, ref: chkCardNumberRef },
      { key: 'expiry', val: chkExpiry, ref: chkExpiryRef },
      { key: 'cvc', val: chkCvc, ref: chkCvcRef },
      { key: 'cardName', val: chkCardName, ref: chkCardNameRef }
    ];

    const nextErrors: Partial<Record<CheckoutFieldKey, string>> = {};
    let firstInvalidRef: React.RefObject<HTMLElement | null> | null = null;
    let errorCount = 0;

    fieldOrder.forEach(({ key, val, ref }) => {
      const msg = validateCheckoutField(key, val);
      if (msg) {
        nextErrors[key] = msg;
        errorCount += 1;
        if (!firstInvalidRef) {
          firstInvalidRef = ref;
        }
      }
    });

    setChkErrors(nextErrors);

    if (errorCount > 0) {
      setChkAlertMsg(
        `Please correct ${errorCount} ${errorCount === 1 ? 'field' : 'fields'}.`
      );
      if (firstInvalidRef) {
        (firstInvalidRef as React.RefObject<HTMLElement | null>).current?.focus();
      }
      return;
    }

    setChkAlertMsg('');
    setChkSubmitState('loading');

    const t1 = window.setTimeout(() => {
      setChkSubmitState('success');
      const randomOrder = String(Math.floor(10000 + Math.random() * 90000));
      setChkOrderNumber(randomOrder);

      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const swapDelay = reducedMotion ? 150 : 650;
      const t2 = window.setTimeout(() => {
        setChkConfirmed(true);
        setCheckoutStep(3);
        window.scrollTo({ top: 0 });
        window.requestAnimationFrame(() => {
          mainRef.current?.focus();
        });
      }, swapDelay);
      chkTimersRef.current.push(t2);
    }, 1400);
    chkTimersRef.current.push(t1);
  };

  // Step indicator: update aria-current="step" between Step 1 (Details) and Step 2 (Payment) on scroll
  useEffect(() => {
    if (activePage !== 'checkout' || chkConfirmed) return;
    const paymentEl = paymentFieldsetRef.current;
    if (!paymentEl || !('IntersectionObserver' in window)) return;

    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setCheckoutStep(2);
          } else if (entry.boundingClientRect.top > 0) {
            setCheckoutStep(1);
          }
        });
      },
      { threshold: 0.25 }
    );

    obs.observe(paymentEl);
    return () => obs.disconnect();
  }, [activePage, chkConfirmed]);

  // Inject <meta name="robots" content="noindex"> while on Checkout page
  useEffect(() => {
    if (activePage !== 'checkout') return;
    let meta = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    const created = !meta;
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'robots';
      document.head.appendChild(meta);
    }
    const prevContent = meta.content;
    meta.content = 'noindex';

    return () => {
      if (created && meta?.parentNode) {
        meta.parentNode.removeChild(meta);
      } else if (meta) {
        meta.content = prevContent;
      }
    };
  }, [activePage]);

  // ?qa=1 structure audit log for Checkout page
  useEffect(() => {
    if (activePage !== 'checkout') return;
    if (!new URLSearchParams(window.location.search).has('qa')) return;

    const timer = window.setTimeout(() => {
      const h1Count = document.querySelectorAll('h1').length;
      const formEl = document.getElementById('checkout-form');
      let unlabelledCount = 0;
      if (formEl) {
        formEl
          .querySelectorAll<HTMLElement>('input:not([type="hidden"]), select, textarea')
          .forEach((el) => {
            const id = el.id;
            const hasExplicitLabel = Boolean(id && document.querySelector(`label[for="${id}"]`));
            const hasWrappingLabel = Boolean(el.closest('label'));
            const hasAria =
              el.hasAttribute('aria-label') || el.hasAttribute('aria-labelledby');
            if (!hasExplicitLabel && !hasWrappingLabel && !hasAria) {
              unlabelledCount += 1;
            }
          });
      }
      const radioCards = document.querySelectorAll(
        'label.delivery-card input[type="radio"]'
      ).length;
      console.info(
        `[Checkout QA] H1 count: ${h1Count} | Unlabelled inputs: ${unlabelledCount} | Semantic radio cards: ${radioCards}`
      );
    }, 60);

    return () => window.clearTimeout(timer);
  }, [activePage, chkConfirmed]);

  const confirmedFirstName = useMemo(() => {
    const first = chkFullName.trim().split(/\s+/)[0];
    return first || 'Friend';
  }, [chkFullName]);

  return (
    <div className="min-h-screen flex flex-col bg-[#f6f1e7] text-[#0f0f10]">
      {/* ====================================================================
          1. SKIP LINK (first element in <body>)
          ==================================================================== */}
      <a href="#main" className="skip-link">
        Skip to content
      </a>

      {/* ====================================================================
          2. TRUST BAR (thin strip above header)
          ==================================================================== */}
      <div className="trust-bar" role="region" aria-label="Store guarantees">
        Free insured shipping · 30-day returns · Secure SSL checkout
      </div>

      {/* ====================================================================
          3. HEADER (sticky, height 72px)
          ==================================================================== */}
      <div className="site-header-wrapper">
        <header className={`site-header ${isScrolled ? 'scrolled' : ''}`}>
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              setActivePage('home');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="brand-wordmark"
          >
            MAISON TIE
          </a>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-8">
            <a
              href="#home"
              onClick={(e) => {
                e.preventDefault();
                setActivePage('home');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`nav-link ${activePage === 'home' ? 'active' : ''}`}
            >
              Home
            </a>
            <a
              href="#shop"
              onClick={(e) => {
                e.preventDefault();
                setActivePage('shop');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`nav-link ${activePage === 'shop' ? 'active' : ''}`}
            >
              Shop
            </a>
            <a
              href="#craftsmanship"
              onClick={(e) => {
                e.preventDefault();
                setActivePage('craftsmanship');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`nav-link ${activePage === 'craftsmanship' ? 'active' : ''}`}
            >
              Craftsmanship
            </a>
            <a
              href="#about"
              onClick={(e) => {
                e.preventDefault();
                setActivePage('about');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`nav-link ${activePage === 'about' ? 'active' : ''}`}
            >
              About
            </a>
            <a
              href="#contact"
              onClick={(e) => {
                e.preventDefault();
                setActivePage('contact');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`nav-link ${activePage === 'contact' ? 'active' : ''}`}
            >
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              ref={searchBtnRef}
              type="button"
              onClick={toggleSearch}
              aria-label="Toggle search"
              aria-expanded={searchOpen}
              aria-controls="header-search-panel"
              className="cart-btn"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <line x1="20" y1="20" x2="16.35" y2="16.35" />
              </svg>
            </button>

            {/* 4. CART ICON BUTTON (ONLY opens Cart Drawer — never calls addToCart) */}
            <button
              ref={cartBtnRef}
              type="button"
              id="cart-btn"
              onClick={() => window.openCartDrawer()}
              aria-label={`Cart, ${cartCount} ${cartCount === 1 ? 'item' : 'items'}`}
              aria-haspopup="dialog"
              aria-expanded={!cartDrawerHidden}
              aria-controls="cart-drawer"
              className="cart-btn"
            >
              <svg
                className={`cart-icon-svg ${cartPopping ? 'popping' : ''}`}
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
                <line x1="3" y1="6" x2="21" y2="6" />
                <path d="M16 10a4 4 0 0 1-8 0" />
              </svg>
              <span id="cart-count" className={`cart-badge ${cartPopping ? 'popping' : ''}`}>
                {cartCount}
              </span>
            </button>

            <div className="sr-only-live" aria-live="polite" aria-atomic="true">
              {liveAnnouncement}
            </div>
          </div>
        </header>

        {/* Slide-down search input under header */}
        <div
          id="header-search-panel"
          role="search"
          aria-label="Site search"
          className={`search-bar-panel ${searchOpen ? 'open' : ''}`}
        >
          <div className="max-w-3xl mx-auto h-[79px] px-6 flex items-center gap-4">
            <label htmlFor="maison-search-input" className="sr-only">
              Search Maison Tie collection
            </label>
            <input
              ref={searchInputRef}
              id="maison-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (activePage !== 'shop') setActivePage('shop');
              }}
              placeholder="Search The Midnight, navy, paisley, herringbone, wool..."
              className="w-full bg-transparent border-0 border-b border-[#0f0f10] py-2 text-sm text-[#0f0f10] placeholder:text-[#0f0f10]/55"
            />
            <button
              type="button"
              onClick={() => closeSearch(true)}
              className="text-xs tracking-widest uppercase text-[#0f0f10] px-3 py-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Close (Esc)
            </button>
          </div>
        </div>
      </div>

      {/* ====================================================================
          5. <main id="main"> — CHECKOUT / PRIVACY POLICY / CONTACT / ABOUT / CRAFTSMANSHIP / PRODUCT / SHOP / HOME
          ==================================================================== */}
      <main ref={mainRef} id="main" tabIndex={-1}>
        {activePage === 'checkout' ? (
          <div className="checkout-page">
            {/* SECTION 1: CHECKOUT HEADER + 3-STEP PROGRESS INDICATOR */}
            <header className="checkout-header">
              <div className="checkout-header-row">
                <a
                  href="#shop"
                  className="back-link"
                  onClick={(e) => {
                    e.preventDefault();
                    setActivePage('shop');
                    window.scrollTo({ top: 0 });
                  }}
                >
                  &larr; Continue shopping
                </a>

                {!chkConfirmed ? (
                  <h1 className="checkout-h1">Checkout</h1>
                ) : (
                  <span className="checkout-h1" aria-hidden="true">
                    Checkout
                  </span>
                )}

                <div className="checkout-trust-badge">
                  <span aria-hidden="true">🔒</span> Secure SSL checkout
                </div>
              </div>

              <ol className="checkout-steps" aria-label="Checkout progress">
                <li aria-current={checkoutStep === 1 ? 'step' : undefined}>
                  <span>1. Details</span>
                  <span className="checkout-step-arrow" aria-hidden="true">
                    &rarr;
                  </span>
                </li>
                <li aria-current={checkoutStep === 2 ? 'step' : undefined}>
                  <span>2. Payment</span>
                  <span className="checkout-step-arrow" aria-hidden="true">
                    &rarr;
                  </span>
                </li>
                <li aria-current={checkoutStep === 3 ? 'step' : undefined}>
                  <span>3. Confirmation</span>
                </li>
              </ol>
            </header>

            {chkConfirmed ? (
              /* SECTION 3: ORDER CONFIRMATION STATE */
              <section className="checkout-confirmation" aria-labelledby="confirm-heading">
                <svg
                  className="checkout-confirm-icon"
                  viewBox="0 0 56 56"
                  aria-hidden="true"
                >
                  <circle className="checkout-confirm-circle" cx="28" cy="28" r="26" />
                  <path
                    className="checkout-confirm-check"
                    d="M17 28.5l7.5 7.5L39 20.5"
                  />
                </svg>

                <h1 id="confirm-heading" className="checkout-h1">
                  Thank you, {confirmedFirstName}.
                </h1>

                <p className="checkout-confirm-body">
                  Your order #MT-{chkOrderNumber} is confirmed. A receipt is on its way to{' '}
                  {chkEmail || 'your inbox'}.
                </p>

                <div className="checkout-delivery-card">
                  <p className="checkout-delivery-eta">
                    Arriving {formatArrivalRange(chkDelivery)}
                  </p>
                  <p className="checkout-delivery-address">
                    {[
                      chkFullName,
                      chkAddress1,
                      chkAddress2,
                      [chkCity, chkStateRegion, chkPostal].filter(Boolean).join(', '),
                      chkCountry
                    ]
                      .filter(Boolean)
                      .join('\n')}
                  </p>
                </div>

                <div className="checkout-confirm-actions">
                  <a
                    href="#track-order"
                    onClick={(e) => e.preventDefault()}
                    className="primary checkout-confirm-btn"
                  >
                    Track your order
                  </a>
                  <a
                    href="#shop"
                    onClick={(e) => {
                      e.preventDefault();
                      setChkConfirmed(false);
                      setChkSubmitState('idle');
                      setCheckoutStep(1);
                      setActivePage('shop');
                      window.scrollTo({ top: 0 });
                    }}
                    className="checkout-confirm-secondary"
                  >
                    Continue shopping
                  </a>
                </div>

                <p className="checkout-help-note">
                  Need help? Email{' '}
                  <a href="mailto:atelier@maisontie.com" className="contact-draw-link">
                    atelier@maisontie.com
                  </a>
                  .
                </p>
              </section>
            ) : (
              /* SECTION 2: TWO-COLUMN CHECKOUT FORM (60%) + STICKY ORDER SUMMARY (40%) */
              <>
                {/* Mobile (<900px) collapsible order summary open by default above form */}
                <details className="checkout-summary-mobile" open>
                  <summary>
                    <span>
                      Order summary &mdash;{' '}
                      <span
                        className={`checkout-value-fade ${
                          chkTotalFading ? 'is-fading' : ''
                        }`}
                      >
                        ${checkoutOrderTotal.toFixed(2)}
                      </span>
                    </span>
                    <span aria-hidden="true">⌄</span>
                  </summary>
                  <div className="checkout-summary-mobile-body">
                    <ul className="checkout-summary-items">
                      {cartItems.map((item, idx) => (
                        <li
                          key={`mob-${item.id}-${item.length}`}
                          className="checkout-summary-item"
                        >
                          <img
                            src={item.image}
                            alt={`${item.name} — ${item.length} length`}
                            width="56"
                            height="70"
                            loading={idx < 2 ? 'eager' : 'lazy'}
                          />
                          <div>
                            <p className="checkout-summary-item-name">{item.name}</p>
                            <p className="checkout-summary-item-meta">
                              Length: {item.length} &middot; Qty: {item.qty}
                            </p>
                          </div>
                          <p className="checkout-summary-item-price">
                            ${(item.price * item.qty).toFixed(2)}
                          </p>
                        </li>
                      ))}
                    </ul>
                    <hr className="checkout-summary-divider" />
                    <div className="checkout-summary-row">
                      <span>Subtotal</span>
                      <span>${cartSubtotal.toFixed(2)}</span>
                    </div>
                    <div className="checkout-summary-row">
                      <span>Shipping</span>
                      <span
                        className={`checkout-value-fade ${
                          chkShippingFading ? 'is-fading' : ''
                        }`}
                      >
                        {shippingCost === 0 ? 'Free' : `$${shippingCost.toFixed(2)}`}
                      </span>
                    </div>
                    <div className="checkout-summary-row">
                      <span>Taxes (VAT included)</span>
                      <span>$0.00</span>
                    </div>
                    <hr className="checkout-summary-divider" />
                    <div className="checkout-summary-total">
                      <span>Total</span>
                      <span
                        className={`checkout-value-fade ${
                          chkTotalFading ? 'is-fading' : ''
                        }`}
                      >
                        ${checkoutOrderTotal.toFixed(2)}
                      </span>
                    </div>
                    <div className="mt-3">
                      <button
                        type="button"
                        className="edit-cart-link"
                        onClick={() => window.openCartDrawer()}
                      >
                        Edit cart
                      </button>
                    </div>
                  </div>
                </details>

                <div className="checkout-grid">
                  {/* LEFT COLUMN: CHECKOUT FORM */}
                  <form id="checkout-form" noValidate onSubmit={handleCheckoutSubmit}>
                    <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
                      {chkAlertMsg}
                    </div>

                    {/* FIELDSET 1 — CONTACT */}
                    <fieldset className="checkout-fieldset">
                      <legend className="checkout-legend">Contact</legend>

                      <div className={`field ${chkErrors.email ? 'is-invalid' : ''}`}>
                        <label htmlFor="chk-email">
                          Email <span aria-hidden="true">*</span>
                        </label>
                        <input
                          ref={chkEmailRef}
                          id="chk-email"
                          type="email"
                          autoComplete="email"
                          required
                          value={chkEmail}
                          aria-invalid={chkErrors.email ? 'true' : 'false'}
                          aria-describedby="chk-email-err"
                          onChange={(e) => {
                            setChkEmail(e.target.value);
                            if (chkErrors.email) {
                              setChkErrors((p) => ({ ...p, email: undefined }));
                            }
                          }}
                          onBlur={(e) => handleCheckoutBlur('email', e.target.value)}
                        />
                        <p id="chk-email-err" className="field-error" role="alert">
                          {chkErrors.email || ''}
                        </p>
                      </div>

                      <div className={`field ${chkErrors.phone ? 'is-invalid' : ''}`}>
                        <label htmlFor="chk-phone">
                          Phone <span aria-hidden="true">*</span>
                        </label>
                        <input
                          ref={chkPhoneRef}
                          id="chk-phone"
                          type="tel"
                          autoComplete="tel"
                          required
                          value={chkPhone}
                          aria-invalid={chkErrors.phone ? 'true' : 'false'}
                          aria-describedby="chk-phone-err"
                          onChange={(e) => {
                            setChkPhone(e.target.value);
                            if (chkErrors.phone) {
                              setChkErrors((p) => ({ ...p, phone: undefined }));
                            }
                          }}
                          onBlur={(e) => handleCheckoutBlur('phone', e.target.value)}
                        />
                        <p id="chk-phone-err" className="field-error" role="alert">
                          {chkErrors.phone || ''}
                        </p>
                      </div>

                      <div className="checkout-checkbox-row">
                        <input
                          id="chk-marketing"
                          type="checkbox"
                          checked={chkMarketing}
                          onChange={(e) => setChkMarketing(e.target.checked)}
                        />
                        <label htmlFor="chk-marketing">Email me about new products</label>
                      </div>
                    </fieldset>

                    {/* FIELDSET 2 — SHIPPING ADDRESS */}
                    <fieldset className="checkout-fieldset">
                      <legend className="checkout-legend">Shipping address</legend>

                      <div className={`field ${chkErrors.fullName ? 'is-invalid' : ''}`}>
                        <label htmlFor="chk-fullname">
                          Full name <span aria-hidden="true">*</span>
                        </label>
                        <input
                          ref={chkFullNameRef}
                          id="chk-fullname"
                          type="text"
                          autoComplete="name"
                          required
                          value={chkFullName}
                          aria-invalid={chkErrors.fullName ? 'true' : 'false'}
                          aria-describedby="chk-fullname-err"
                          onChange={(e) => {
                            setChkFullName(e.target.value);
                            if (chkErrors.fullName) {
                              setChkErrors((p) => ({ ...p, fullName: undefined }));
                            }
                          }}
                          onBlur={(e) => handleCheckoutBlur('fullName', e.target.value)}
                        />
                        <p id="chk-fullname-err" className="field-error" role="alert">
                          {chkErrors.fullName || ''}
                        </p>
                      </div>

                      <div className={`field ${chkErrors.address1 ? 'is-invalid' : ''}`}>
                        <label htmlFor="chk-address1">
                          Address line 1 <span aria-hidden="true">*</span>
                        </label>
                        <input
                          ref={chkAddress1Ref}
                          id="chk-address1"
                          type="text"
                          autoComplete="address-line1"
                          required
                          value={chkAddress1}
                          aria-invalid={chkErrors.address1 ? 'true' : 'false'}
                          aria-describedby="chk-address1-err"
                          onChange={(e) => {
                            setChkAddress1(e.target.value);
                            if (chkErrors.address1) {
                              setChkErrors((p) => ({ ...p, address1: undefined }));
                            }
                          }}
                          onBlur={(e) => handleCheckoutBlur('address1', e.target.value)}
                        />
                        <p id="chk-address1-err" className="field-error" role="alert">
                          {chkErrors.address1 || ''}
                        </p>
                      </div>

                      <div className="field">
                        <label htmlFor="chk-address2">Address line 2</label>
                        <input
                          id="chk-address2"
                          type="text"
                          autoComplete="address-line2"
                          value={chkAddress2}
                          onChange={(e) => setChkAddress2(e.target.value)}
                        />
                      </div>

                      <div className="checkout-field-row">
                        <div className={`field ${chkErrors.city ? 'is-invalid' : ''}`}>
                          <label htmlFor="chk-city">
                            City <span aria-hidden="true">*</span>
                          </label>
                          <input
                            ref={chkCityRef}
                            id="chk-city"
                            type="text"
                            autoComplete="address-level2"
                            required
                            value={chkCity}
                            aria-invalid={chkErrors.city ? 'true' : 'false'}
                            aria-describedby="chk-city-err"
                            onChange={(e) => {
                              setChkCity(e.target.value);
                              if (chkErrors.city) {
                                setChkErrors((p) => ({ ...p, city: undefined }));
                              }
                            }}
                            onBlur={(e) => handleCheckoutBlur('city', e.target.value)}
                          />
                          <p id="chk-city-err" className="field-error" role="alert">
                            {chkErrors.city || ''}
                          </p>
                        </div>

                        <div className={`field ${chkErrors.postal ? 'is-invalid' : ''}`}>
                          <label htmlFor="chk-postal">
                            Postal code <span aria-hidden="true">*</span>
                          </label>
                          <input
                            ref={chkPostalRef}
                            id="chk-postal"
                            type="text"
                            autoComplete="postal-code"
                            required
                            value={chkPostal}
                            aria-invalid={chkErrors.postal ? 'true' : 'false'}
                            aria-describedby="chk-postal-err"
                            onChange={(e) => {
                              setChkPostal(e.target.value);
                              if (chkErrors.postal) {
                                setChkErrors((p) => ({ ...p, postal: undefined }));
                              }
                            }}
                            onBlur={(e) => handleCheckoutBlur('postal', e.target.value)}
                          />
                          <p id="chk-postal-err" className="field-error" role="alert">
                            {chkErrors.postal || ''}
                          </p>
                        </div>
                      </div>

                      <div className="field">
                        <label htmlFor="chk-country">
                          Country <span aria-hidden="true">*</span>
                        </label>
                        <select
                          id="chk-country"
                          autoComplete="country-name"
                          value={chkCountry}
                          onChange={(e) => handleCountryChange(e.target.value)}
                        >
                          <option value="Italy">Italy</option>
                          <option value="United Kingdom">United Kingdom</option>
                          <option value="United States">United States</option>
                          <option value="France">France</option>
                          <option value="Germany">Germany</option>
                          <option value="Other EU">Other EU</option>
                        </select>
                      </div>

                      {/* Country-driven State / Region field (slides open for US / Other EU) */}
                      <div
                        className={`checkout-state-collapse ${
                          showStateRegionField ? 'is-open' : ''
                        }`}
                      >
                        <div className="checkout-state-inner">
                          <div
                            className={`field ${chkErrors.stateRegion ? 'is-invalid' : ''}`}
                          >
                            <label htmlFor="chk-state">
                              {chkCountry === 'United States' ? 'State' : 'State / Region'}{' '}
                              <span aria-hidden="true">*</span>
                            </label>
                            {chkCountry === 'United States' ? (
                              <select
                                ref={chkStateSelectRef}
                                id="chk-state"
                                value={chkStateRegion}
                                disabled={!showStateRegionField}
                                aria-invalid={chkErrors.stateRegion ? 'true' : 'false'}
                                aria-describedby="chk-state-err"
                                onChange={(e) => {
                                  setChkStateRegion(e.target.value);
                                  if (chkErrors.stateRegion) {
                                    setChkErrors((p) => ({ ...p, stateRegion: undefined }));
                                  }
                                }}
                                onBlur={(e) =>
                                  handleCheckoutBlur('stateRegion', e.target.value)
                                }
                              >
                                <option value="">Select a state…</option>
                                {US_STATES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                ref={chkStateInputRef}
                                id="chk-state"
                                type="text"
                                autoComplete="address-level1"
                                value={chkStateRegion}
                                disabled={!showStateRegionField}
                                aria-invalid={chkErrors.stateRegion ? 'true' : 'false'}
                                aria-describedby="chk-state-err"
                                onChange={(e) => {
                                  setChkStateRegion(e.target.value);
                                  if (chkErrors.stateRegion) {
                                    setChkErrors((p) => ({ ...p, stateRegion: undefined }));
                                  }
                                }}
                                onBlur={(e) =>
                                  handleCheckoutBlur('stateRegion', e.target.value)
                                }
                              />
                            )}
                            <p id="chk-state-err" className="field-error" role="alert">
                              {chkErrors.stateRegion || ''}
                            </p>
                          </div>
                        </div>
                      </div>
                    </fieldset>

                    {/* FIELDSET 3 — DELIVERY METHOD */}
                    <fieldset className="checkout-fieldset">
                      <legend className="checkout-legend">Delivery</legend>

                      <div className="delivery-cards">
                        <label
                          className={`delivery-card ${
                            chkDelivery === 'standard' ? 'is-selected' : ''
                          }`}
                        >
                          <input
                            type="radio"
                            name="deliveryMethod"
                            value="standard"
                            checked={chkDelivery === 'standard'}
                            onChange={() => handleDeliveryChange('standard')}
                            className="sr-only"
                          />
                          <span className="delivery-card-main">
                            <span className="delivery-card-title">Standard</span>
                            <span className="delivery-card-eta">2–4 business days</span>
                          </span>
                          <span className="delivery-card-price">Free</span>
                        </label>

                        <label
                          className={`delivery-card ${
                            chkDelivery === 'express' ? 'is-selected' : ''
                          }`}
                        >
                          <input
                            type="radio"
                            name="deliveryMethod"
                            value="express"
                            checked={chkDelivery === 'express'}
                            onChange={() => handleDeliveryChange('express')}
                            className="sr-only"
                          />
                          <span className="delivery-card-main">
                            <span className="delivery-card-title">Express</span>
                            <span className="delivery-card-eta">1–2 business days</span>
                          </span>
                          <span className="delivery-card-price">$15</span>
                        </label>

                        <label
                          className={`delivery-card ${
                            chkDelivery === 'pickup' ? 'is-selected' : ''
                          }`}
                        >
                          <input
                            type="radio"
                            name="deliveryMethod"
                            value="pickup"
                            checked={chkDelivery === 'pickup'}
                            onChange={() => handleDeliveryChange('pickup')}
                            className="sr-only"
                          />
                          <span className="delivery-card-main">
                            <span className="delivery-card-title">In-store pickup (Como)</span>
                            <span className="delivery-card-eta">Ready in 24 hours</span>
                          </span>
                          <span className="delivery-card-price">Free</span>
                        </label>
                      </div>
                    </fieldset>

                    {/* FIELDSET 4 — PAYMENT */}
                    <fieldset
                      ref={paymentFieldsetRef}
                      id="checkout-payment-fieldset"
                      className="checkout-fieldset"
                    >
                      <legend className="checkout-legend">
                        <span>Payment</span>
                        <span className="payment-ssl-icon" aria-hidden="true">
                          🔒
                        </span>
                      </legend>

                      <div className={`field ${chkErrors.cardNumber ? 'is-invalid' : ''}`}>
                        <label htmlFor="chk-card-number">
                          Card number <span aria-hidden="true">*</span>
                        </label>
                        <input
                          ref={chkCardNumberRef}
                          id="chk-card-number"
                          type="text"
                          inputMode="numeric"
                          autoComplete="cc-number"
                          placeholder="0000 0000 0000 0000"
                          required
                          value={chkCardNumber}
                          aria-invalid={chkErrors.cardNumber ? 'true' : 'false'}
                          aria-describedby="chk-card-number-err"
                          onChange={(e) => {
                            handleCardNumberInput(e.target.value);
                            if (chkErrors.cardNumber) {
                              setChkErrors((p) => ({ ...p, cardNumber: undefined }));
                            }
                          }}
                          onBlur={(e) => handleCheckoutBlur('cardNumber', e.target.value)}
                        />
                        <p id="chk-card-number-err" className="field-error" role="alert">
                          {chkErrors.cardNumber || ''}
                        </p>
                      </div>

                      <div className="checkout-field-row">
                        <div className={`field ${chkErrors.expiry ? 'is-invalid' : ''}`}>
                          <label htmlFor="chk-expiry">
                            Expiry (MM / YY) <span aria-hidden="true">*</span>
                          </label>
                          <input
                            ref={chkExpiryRef}
                            id="chk-expiry"
                            type="text"
                            inputMode="numeric"
                            autoComplete="cc-exp"
                            placeholder="MM / YY"
                            required
                            value={chkExpiry}
                            aria-invalid={chkErrors.expiry ? 'true' : 'false'}
                            aria-describedby="chk-expiry-err"
                            onChange={(e) => {
                              handleExpiryInput(e.target.value);
                              if (chkErrors.expiry) {
                                setChkErrors((p) => ({ ...p, expiry: undefined }));
                              }
                            }}
                            onBlur={(e) => handleCheckoutBlur('expiry', e.target.value)}
                          />
                          <p id="chk-expiry-err" className="field-error" role="alert">
                            {chkErrors.expiry || ''}
                          </p>
                        </div>

                        <div className={`field ${chkErrors.cvc ? 'is-invalid' : ''}`}>
                          <label htmlFor="chk-cvc">
                            CVC <span aria-hidden="true">*</span>
                          </label>
                          <input
                            ref={chkCvcRef}
                            id="chk-cvc"
                            type="text"
                            inputMode="numeric"
                            autoComplete="cc-csc"
                            maxLength={4}
                            placeholder="123"
                            required
                            value={chkCvc}
                            aria-invalid={chkErrors.cvc ? 'true' : 'false'}
                            aria-describedby="chk-cvc-err"
                            onChange={(e) => {
                              const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                              setChkCvc(digits);
                              if (chkErrors.cvc) {
                                setChkErrors((p) => ({ ...p, cvc: undefined }));
                              }
                            }}
                            onBlur={(e) => handleCheckoutBlur('cvc', e.target.value)}
                          />
                          <p id="chk-cvc-err" className="field-error" role="alert">
                            {chkErrors.cvc || ''}
                          </p>
                        </div>
                      </div>

                      <div className={`field ${chkErrors.cardName ? 'is-invalid' : ''}`}>
                        <label htmlFor="chk-card-name">
                          Name on card <span aria-hidden="true">*</span>
                        </label>
                        <input
                          ref={chkCardNameRef}
                          id="chk-card-name"
                          type="text"
                          autoComplete="cc-name"
                          required
                          value={chkCardName}
                          aria-invalid={chkErrors.cardName ? 'true' : 'false'}
                          aria-describedby="chk-card-name-err"
                          onChange={(e) => {
                            setChkCardName(e.target.value);
                            if (chkErrors.cardName) {
                              setChkErrors((p) => ({ ...p, cardName: undefined }));
                            }
                          }}
                          onBlur={(e) => handleCheckoutBlur('cardName', e.target.value)}
                        />
                        <p id="chk-card-name-err" className="field-error" role="alert">
                          {chkErrors.cardName || ''}
                        </p>
                      </div>

                      <p className="payment-security-note">
                        All transactions encrypted end-to-end (SSL / TLS 1.3). We never store card
                        details.
                      </p>
                    </fieldset>

                    {/* FORM ACTIONS */}
                    <div className="checkout-actions">
                      <button
                        type="submit"
                        disabled={chkSubmitState === 'loading' || chkSubmitState === 'success'}
                        aria-busy={chkSubmitState === 'loading' ? 'true' : 'false'}
                        className={`primary pay-btn ${
                          chkSubmitState === 'success'
                            ? 'is-success'
                            : chkSubmitState === 'error'
                            ? 'is-error'
                            : ''
                        }`}
                      >
                        {chkSubmitState === 'loading' && (
                          <>
                            <svg
                              className="pay-btn-spinner"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              aria-hidden="true"
                            >
                              <circle cx="12" cy="12" r="9" strokeOpacity="0.25" />
                              <path d="M21 12a9 9 0 0 0-9-9" />
                            </svg>
                            <span className="pay-btn-label">
                              Processing<span className="pay-btn-dots" aria-hidden="true">…</span>
                            </span>
                          </>
                        )}
                        {chkSubmitState === 'success' && (
                          <>
                            <svg
                              className="pay-btn-check"
                              viewBox="0 0 24 24"
                              aria-hidden="true"
                            >
                              <path d="M5 13l4 4L19 7" />
                            </svg>
                            <span className="pay-btn-label">Order placed</span>
                          </>
                        )}
                        {chkSubmitState === 'error' && (
                          <span className="pay-btn-label">Payment failed — try again</span>
                        )}
                        {chkSubmitState === 'idle' && (
                          <span
                            className={`pay-btn-label ${chkTotalFading ? 'is-fading' : ''}`}
                          >
                            Pay ${checkoutOrderTotal.toFixed(2)}
                          </span>
                        )}
                      </button>

                      <p className="checkout-terms-note">
                        By placing your order you agree to our{' '}
                        <a href="#terms" className="contact-draw-link">
                          Terms
                        </a>{' '}
                        &amp;{' '}
                        <a
                          href="#privacy"
                          onClick={(e) => {
                            e.preventDefault();
                            setActivePage('privacy');
                            window.scrollTo({ top: 0 });
                          }}
                          className="contact-draw-link"
                        >
                          Privacy Policy
                        </a>
                        .
                      </p>
                    </div>
                  </form>

                  {/* RIGHT COLUMN: STICKY ORDER SUMMARY */}
                  <aside className="checkout-summary-aside" aria-label="Order summary">
                    <div className="checkout-summary-header">
                      <h2 className="checkout-summary-h2">Order summary</h2>
                      <button
                        type="button"
                        className="edit-cart-link"
                        onClick={() => window.openCartDrawer()}
                      >
                        Edit cart
                      </button>
                    </div>

                    <ul className="checkout-summary-items">
                      {cartItems.map((item, idx) => (
                        <li
                          key={`${item.id}-${item.length}`}
                          className="checkout-summary-item"
                        >
                          <img
                            src={item.image}
                            alt={`${item.name} — ${item.length} length`}
                            width="56"
                            height="70"
                            loading={idx < 2 ? 'eager' : 'lazy'}
                          />
                          <div>
                            <p className="checkout-summary-item-name">{item.name}</p>
                            <p className="checkout-summary-item-meta">
                              Length: {item.length} &middot; Qty: {item.qty}
                            </p>
                          </div>
                          <p className="checkout-summary-item-price">
                            ${(item.price * item.qty).toFixed(2)}
                          </p>
                        </li>
                      ))}
                    </ul>

                    <hr className="checkout-summary-divider" />

                    <div className="checkout-summary-row">
                      <span>Subtotal</span>
                      <span>${cartSubtotal.toFixed(2)}</span>
                    </div>

                    <div className="checkout-summary-row">
                      <span>Shipping</span>
                      <span
                        className={`checkout-value-fade ${
                          chkShippingFading ? 'is-fading' : ''
                        }`}
                      >
                        {shippingCost === 0 ? 'Free' : `$${shippingCost.toFixed(2)}`}
                      </span>
                    </div>

                    <div className="checkout-summary-row">
                      <span>Taxes (VAT included)</span>
                      <span>$0.00</span>
                    </div>

                    <hr className="checkout-summary-divider" />

                    <div className="checkout-summary-total">
                      <span>Total</span>
                      <span
                        className={`checkout-value-fade ${
                          chkTotalFading ? 'is-fading' : ''
                        }`}
                      >
                        ${checkoutOrderTotal.toFixed(2)}
                      </span>
                    </div>
                  </aside>
                </div>
              </>
            )}
          </div>
        ) : activePage === 'privacy' ? (
          <div className="legal-page">
            {/* 1. BREADCRUMB */}
            <nav className="legal-breadcrumb" aria-label="Breadcrumb">
              <ol>
                <li>
                  <a
                    href="#home"
                    onClick={(e) => {
                      e.preventDefault();
                      setActivePage('home');
                      window.scrollTo({ top: 0 });
                    }}
                  >
                    Home
                  </a>
                </li>
                <li aria-current="page">Privacy Policy</li>
              </ol>
            </nav>

            {/* 2. H1 + UPDATED */}
            <h1>Privacy Policy</h1>
            <p className="updated">Last updated: 1 November 2026</p>

            {/* 3. MOBILE TABLE OF CONTENTS (collapsible <details>) */}
            <details className="legal-toc-mobile">
              <summary>On this page</summary>
              <nav aria-label="On this page">
                <ol className="legal-toc-list">
                  <li>
                    <a href="#who-we-are">Who we are</a>
                  </li>
                  <li>
                    <a href="#what-we-collect">What we collect</a>
                  </li>
                  <li>
                    <a href="#how-we-use-it">How we use it</a>
                  </li>
                  <li>
                    <a href="#cookies">Cookies</a>
                  </li>
                  <li>
                    <a href="#sharing">Sharing</a>
                  </li>
                  <li>
                    <a href="#retention">Retention</a>
                  </li>
                  <li>
                    <a href="#your-rights">Your rights</a>
                  </li>
                  <li>
                    <a href="#security">Security</a>
                  </li>
                  <li>
                    <a href="#children">Children</a>
                  </li>
                  <li>
                    <a href="#changes-to-this-policy">Changes to this policy</a>
                  </li>
                  <li>
                    <a href="#contact">Contact</a>
                  </li>
                </ol>
              </nav>
            </details>

            <div className="legal-layout">
              {/* 3. DESKTOP TABLE OF CONTENTS (sticky left column) */}
              <aside className="legal-toc-desktop">
                <p className="legal-toc-title">On this page</p>
                <nav aria-label="On this page">
                  <ol className="legal-toc-list">
                    <li>
                      <a href="#who-we-are">Who we are</a>
                    </li>
                    <li>
                      <a href="#what-we-collect">What we collect</a>
                    </li>
                    <li>
                      <a href="#how-we-use-it">How we use it</a>
                    </li>
                    <li>
                      <a href="#cookies">Cookies</a>
                    </li>
                    <li>
                      <a href="#sharing">Sharing</a>
                    </li>
                    <li>
                      <a href="#retention">Retention</a>
                    </li>
                    <li>
                      <a href="#your-rights">Your rights</a>
                    </li>
                    <li>
                      <a href="#security">Security</a>
                    </li>
                    <li>
                      <a href="#children">Children</a>
                    </li>
                    <li>
                      <a href="#changes-to-this-policy">Changes to this policy</a>
                    </li>
                    <li>
                      <a href="#contact">Contact</a>
                    </li>
                  </ol>
                </nav>
              </aside>

              {/* 4. SECTIONS */}
              <article className="legal-article">
                <section id="who-we-are">
                  <h2>1. Who we are</h2>
                  <p>
                    Maison Tie S.r.l., registered in Italy, company number CO-419204, with its
                    registered office at Via Regina Teodolinda 18, 22100 Como (CO), Italy. We are
                    the data controller for the personal data described in this policy.
                  </p>
                </section>

                <section id="what-we-collect">
                  <h2>2. What we collect</h2>
                  <ul>
                    <li>
                      Contact details you give us (name, email, phone if you provide it).
                    </li>
                    <li>
                      Order details (items, delivery address, order history).
                    </li>
                    <li>
                      Payment data &mdash; processed by our payment provider; we do not store card
                      numbers.
                    </li>
                    <li>
                      Technical data (IP address, browser type, device) via server logs.
                    </li>
                    <li>
                      Communications you send us (contact form, email).
                    </li>
                  </ul>
                </section>

                <section id="how-we-use-it">
                  <h2>3. How we use it</h2>
                  <ul>
                    <li>To fulfil orders and provide customer service.</li>
                    <li>To send transactional emails (order confirmations, shipping).</li>
                    <li>To send marketing emails ONLY if you opted in.</li>
                    <li>To detect fraud and secure the site.</li>
                    <li>To comply with legal obligations.</li>
                  </ul>
                </section>

                <section id="cookies">
                  <h2>4. Cookies</h2>
                  <ul>
                    <li>Strictly necessary cookies (cart, session) &mdash; always on.</li>
                    <li>
                      Analytics cookies (aggregated, anonymised) &mdash; only after consent.
                    </li>
                    <li>
                      You can change your choice at any time via the cookie banner link in the
                      footer.
                    </li>
                    <li>No advertising or third-party tracking cookies are used.</li>
                  </ul>
                </section>

                <section id="sharing">
                  <h2>5. Sharing</h2>
                  <p>We share data only with:</p>
                  <ul>
                    <li>Our payment processor (to take payment).</li>
                    <li>Our shipping carrier (to deliver your order).</li>
                    <li>Our email provider (to send transactional email).</li>
                  </ul>
                  <p>
                    Each is bound by a data processing agreement. We do not sell data.
                  </p>
                </section>

                <section id="retention">
                  <h2>6. Retention</h2>
                  <ul>
                    <li>Order records: 7 years (tax law).</li>
                    <li>Marketing list: until you unsubscribe.</li>
                    <li>Contact form messages: 24 months.</li>
                    <li>Server logs: 30 days.</li>
                  </ul>
                </section>

                <section id="your-rights">
                  <h2>7. Your rights</h2>
                  <p>
                    Under GDPR, CCPA, and similar laws you have the right to: access, correct,
                    delete, restrict, port, and object to the processing of your personal data.
                  </p>
                  <p>
                    Write to{' '}
                    <a href="mailto:privacy@maisontie.com">privacy@maisontie.com</a> to exercise
                    any of these. We respond within 30 days. You may also complain to your local
                    data protection authority.
                  </p>
                </section>

                <section id="security">
                  <h2>8. Security</h2>
                  <ul>
                    <li>All traffic is encrypted via TLS 1.3 (SSL).</li>
                    <li>Payment data is handled by a PCI-DSS Level 1 processor.</li>
                    <li>Access to customer data is limited to staff who need it.</li>
                    <li>We run quarterly security reviews.</li>
                    <li>
                      No system is perfectly secure; we notify affected users of any breach without
                      undue delay.
                    </li>
                  </ul>
                </section>

                <section id="children">
                  <h2>9. Children</h2>
                  <p>
                    Our site is not directed to children under 16. We do not knowingly collect data
                    from them.
                  </p>
                </section>

                <section id="changes-to-this-policy">
                  <h2>10. Changes to this policy</h2>
                  <p>
                    We may update this policy. Material changes will be announced on this page and,
                    where required, by email.
                  </p>
                </section>

                <section id="contact">
                  <h2>11. Contact</h2>
                  <p>
                    <a href="mailto:privacy@maisontie.com">privacy@maisontie.com</a>
                    <br />
                    Maison Tie S.r.l., Via Regina Teodolinda 18, 22100 Como (CO), Italy
                  </p>
                </section>
              </article>
            </div>
          </div>
        ) : activePage === 'contact' ? (
          <>
            {/* SEO ContactPage Structured Data JSON-LD */}
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={{
                __html: JSON.stringify({
                  '@context': 'https://schema.org',
                  '@type': 'ContactPage',
                  name: 'Contact Maison Tie — We answer every message ourselves.',
                  description:
                    'Contact Maison Tie — luxury silk ties, handmade in Como. Reach us by email, phone, or the form below. We reply within one business day.',
                  mainEntity: {
                    '@type': 'Organization',
                    name: 'Maison Tie',
                    contactPoint: {
                      '@type': 'ContactPoint',
                      contactType: 'customer service',
                      email: 'atelier@maisontie.com',
                      telephone: '+39 031 000 000',
                      availableLanguage: ['English', 'Italian']
                    }
                  }
                })
              }}
            />

            {/* SECTION 1: PAGE HEADER */}
            <section className="contact-header" aria-labelledby="contact-heading">
              <p className="contact-eyebrow">GET IN TOUCH</p>
              <h1 id="contact-heading" className="contact-h1">
                We answer every message ourselves.
              </h1>
              <p className="contact-subline">
                Usually within one business day. No bots, no tickets.
              </p>
            </section>

            {/* SECTION 2: CONTACT FORM (left) + DIRECT CONTACT (right) */}
            <section className="contact-main-section" aria-label="Contact form and direct details">
              <div className="contact-grid">
                {/* LEFT: CONTACT FORM */}
                <div>
                  <form
                    id="contact-form"
                    className={`contact-form ${
                      contactSubmitState === 'success' ? 'is-submitted' : ''
                    }`}
                    noValidate
                    onSubmit={handleContactSubmit}
                  >
                    <div className={`field ${contactErrors.name ? 'field--error' : ''}`}>
                      <label htmlFor="name">Name</label>
                      <input
                        ref={contactNameRef}
                        id="name"
                        name="name"
                        type="text"
                        autoComplete="name"
                        required
                        disabled={contactSubmitState !== 'idle'}
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        onBlur={(e) => handleContactBlur('name', e.target.value)}
                        aria-invalid={Boolean(contactErrors.name)}
                        aria-describedby="name-error"
                      />
                      <span id="name-error" className="field-error" role="alert">
                        {contactErrors.name || ''}
                      </span>
                    </div>

                    <div className={`field ${contactErrors.email ? 'field--error' : ''}`}>
                      <label htmlFor="email">Email</label>
                      <input
                        ref={contactEmailRef}
                        id="email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        required
                        disabled={contactSubmitState !== 'idle'}
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        onBlur={(e) => handleContactBlur('email', e.target.value)}
                        aria-invalid={Boolean(contactErrors.email)}
                        aria-describedby="email-error"
                      />
                      <span id="email-error" className="field-error" role="alert">
                        {contactErrors.email || ''}
                      </span>
                    </div>

                    <div className="field">
                      <label htmlFor="subject">Subject</label>
                      <select
                        id="subject"
                        name="subject"
                        disabled={contactSubmitState !== 'idle'}
                        value={contactSubject}
                        onChange={(e) => setContactSubject(e.target.value)}
                      >
                        <option value="General enquiry">General enquiry</option>
                        <option value="Order support">Order support</option>
                        <option value="Returns">Returns</option>
                        <option value="Wholesale">Wholesale</option>
                      </select>
                    </div>

                    <div className={`field ${contactErrors.message ? 'field--error' : ''}`}>
                      <label htmlFor="message">Message</label>
                      <textarea
                        ref={contactMessageRef}
                        id="message"
                        name="message"
                        rows={5}
                        required
                        disabled={contactSubmitState !== 'idle'}
                        value={contactMessage}
                        onChange={(e) => setContactMessage(e.target.value)}
                        onBlur={(e) => handleContactBlur('message', e.target.value)}
                        aria-invalid={Boolean(contactErrors.message)}
                        aria-describedby="message-error"
                      />
                      <span id="message-error" className="field-error" role="alert">
                        {contactErrors.message || ''}
                      </span>
                    </div>

                    {/* Honeypot — invisible, off-screen */}
                    <div className="hp-field" aria-hidden="true">
                      <label htmlFor="website">Website</label>
                      <input
                        id="website"
                        name="website"
                        type="text"
                        tabIndex={-1}
                        autoComplete="off"
                        value={contactHoneypot}
                        onChange={(e) => setContactHoneypot(e.target.value)}
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={contactSubmitState !== 'idle'}
                      aria-busy={contactSubmitState === 'loading'}
                      className={`submit-btn ${
                        contactSubmitState === 'loading'
                          ? 'is-loading'
                          : contactSubmitState === 'success'
                          ? 'is-success'
                          : ''
                      }`}
                    >
                      <span
                        className={`btn-check ${contactCheckDrawn ? 'drawn' : ''}`}
                        aria-hidden="true"
                      >
                        <svg viewBox="0 0 24 24">
                          <path
                            d="M5 12 L10 17 L20 7"
                            fill="none"
                            stroke="#f6f1e7"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            pathLength={1}
                            strokeDasharray={1}
                            strokeDashoffset={1}
                          />
                        </svg>
                      </span>
                      <span className="btn-label">
                        {contactSubmitState === 'success' ? 'Message sent' : 'Send Message'}
                      </span>
                      <span className="btn-spinner" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <circle cx="12" cy="12" r="9" strokeOpacity="0.25" />
                          <path d="M12 3a9 9 0 0 1 9 9" strokeLinecap="round" />
                        </svg>
                        <span className="btn-spinner-dots">&hellip;</span>
                      </span>
                    </button>

                    <p className="form-note">
                      We reply within one business day. Your details are never shared.
                    </p>

                    <p
                      ref={contactStatusRef}
                      id="form-status"
                      className="form-status"
                      role="status"
                      aria-live="polite"
                      tabIndex={-1}
                    >
                      {contactStatusText}
                    </p>

                    <button
                      ref={sendAnotherBtnRef}
                      type="button"
                      id="send-another"
                      className="send-another-btn"
                      hidden={!contactShowSendAnother}
                      onClick={handleResetContactForm}
                    >
                      Send another message
                    </button>
                  </form>
                </div>

                {/* RIGHT: DIRECT CONTACT + TRUST */}
                <div className="contact-direct-col">
                  {/* Block 1 — DIRECT CONTACT */}
                  <div className="contact-cascade-1">
                    <h2 className="contact-block-h2">Reach us directly</h2>
                    <ul className="contact-direct-list">
                      <li>
                        Email &mdash;{' '}
                        <a href="mailto:atelier@maisontie.com" className="contact-draw-link">
                          atelier@maisontie.com
                        </a>
                      </li>
                      <li>
                        Phone &mdash;{' '}
                        <a href="tel:+39031000000" className="contact-draw-link">
                          +39 031 000 000
                        </a>
                      </li>
                      <li>Hours &mdash; Mon&ndash;Fri, 9:00&ndash;18:00 CET</li>
                    </ul>
                  </div>

                  {/* Block 2 — RESPONSE TIME */}
                  <div className="contact-cascade-2">
                    <p className="contact-response-note">
                      &ldquo;Every message is read by a person at the atelier. Sometimes that
                      person is in the middle of a stitch &mdash; we ask for your patience if the
                      reply is slow.&rdquo;
                    </p>
                  </div>

                  {/* Block 3 — SSL / SECURITY BADGE */}
                  <div
                    className="trust-badge contact-cascade-3"
                    role="note"
                    aria-label="Secure contact"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                    <div>
                      <strong>Secure transmission</strong>
                      <p>
                        This form is encrypted end-to-end (SSL/TLS 1.3). We never store your
                        details beyond what is needed to reply.
                      </p>
                    </div>
                  </div>

                  {/* Block 4 — OTHER LINKS */}
                  <ul className="contact-quick-links contact-cascade-4">
                    <li>
                      <a
                        href="#contact-form"
                        className="contact-draw-link"
                        onClick={(e) => {
                          e.preventDefault();
                          setContactSubject('Order support');
                          contactMessageRef.current?.focus();
                        }}
                      >
                        Order support &rarr;
                      </a>
                    </li>
                    <li>
                      <a
                        href="#contact-form"
                        className="contact-draw-link"
                        onClick={(e) => {
                          e.preventDefault();
                          setContactSubject('Returns');
                          contactMessageRef.current?.focus();
                        }}
                      >
                        Returns &rarr;
                      </a>
                    </li>
                    <li>
                      <a
                        href="#contact-form"
                        className="contact-draw-link"
                        onClick={(e) => {
                          e.preventDefault();
                          setContactSubject('Wholesale');
                          contactMessageRef.current?.focus();
                        }}
                      >
                        Wholesale enquiries &rarr;
                      </a>
                    </li>
                  </ul>
                </div>
              </div>
            </section>

            {/* SECTION 3: FAQ ACCORDION */}
            <section className="contact-faq-section" aria-labelledby="contact-faq-heading">
              <div className="contact-faq-inner">
                <header className="contact-faq-header">
                  <p className="contact-eyebrow">BEFORE YOU WRITE</p>
                  <h2 id="contact-faq-heading" className="contact-faq-h2">
                    Common questions.
                  </h2>
                </header>

                <div>
                  {[
                    {
                      q: 'How long does shipping take?',
                      a: 'Free insured shipping worldwide. Delivered in 2–4 business days. You will receive a tracking link the moment the tie ships.'
                    },
                    {
                      q: 'What is your return policy?',
                      a: 'Returns accepted within 30 days, unworn and in original packaging. We cover the return shipping.'
                    },
                    {
                      q: 'Can I order a custom length?',
                      a: "Yes. Note 'Long (156cm)' or 'Standard (148cm)' at checkout. For widths outside these two, write to us first."
                    },
                    {
                      q: 'Do you offer repairs?',
                      a: 'Lifetime repair on all stitching. Send the tie back and we restore it. No charge, no questions.'
                    }
                  ].map((item, idx) => (
                    <details
                      key={item.q}
                      className="accordion-item"
                      open={openContactFaq === idx}
                      onToggle={(e) => {
                        if ((e.currentTarget as HTMLDetailsElement).open) {
                          setOpenContactFaq(idx);
                        } else if (openContactFaq === idx) {
                          setOpenContactFaq(null);
                        }
                      }}
                    >
                      <summary>
                        <span>{item.q}</span>
                        <span className="chevron" aria-hidden="true">
                          &#9662;
                        </span>
                      </summary>
                      <div className="accordion-body">
                        <div className="accordion-body-inner">
                          <p>{item.a}</p>
                        </div>
                      </div>
                    </details>
                  ))}
                </div>
              </div>
            </section>

            {/* SECTION 4: TRUST STRIP */}
            <section className="contact-trust-strip" data-reveal aria-label="Security and policies">
              <div className="contact-trust-row">
                <span className="contact-trust-lock">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                  <span>SSL encrypted</span>
                </span>
                <span className="contact-sep" aria-hidden="true">
                  &middot;
                </span>
                <span>30-day returns</span>
                <span className="contact-sep" aria-hidden="true">
                  &middot;
                </span>
                <span>Free shipping</span>
                <span className="contact-sep" aria-hidden="true">
                  &middot;
                </span>
                <a
                  href="#privacy"
                  className="contact-draw-link"
                  onClick={(e) => {
                    e.preventDefault();
                    setActivePage('privacy');
                    window.scrollTo({ top: 0 });
                  }}
                >
                  Privacy Policy
                </a>
                <span className="contact-sep" aria-hidden="true">
                  &middot;
                </span>
                <a href="#accessibility" className="contact-draw-link">
                  Accessibility Statement
                </a>
              </div>
            </section>
          </>
        ) : activePage === 'about' ? (
          <>
            {/* SEO AboutPage Structured Data JSON-LD */}
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={{
                __html: JSON.stringify({
                  '@context': 'https://schema.org',
                  '@type': 'AboutPage',
                  name: 'About Maison Tie — Small house. Long patience.',
                  description:
                    'The story behind Maison Tie — a small house making luxury silk ties in Como, Italy.',
                  mainEntity: {
                    '@type': 'Organization',
                    name: 'Maison Tie',
                    founder: {
                      '@type': 'Person',
                      name: 'Lorenzo Bellini'
                    },
                    foundingDate: '2018',
                    foundingLocation: {
                      '@type': 'Place',
                      name: 'Como, Italy'
                    },
                    sameAs: [
                      'https://www.instagram.com/maisontie',
                      'https://www.pinterest.com/maisontie'
                    ]
                  }
                })
              }}
            />

            {/* SECTION 1: PAGE HEADER */}
            <section className="about-header" aria-labelledby="about-heading">
              <p className="about-eyebrow">ABOUT MAISON TIE</p>
              <h1 id="about-heading" className="about-h1">
                Small house. Long patience.
              </h1>
              <p className="about-subline">A tie store, and nothing else.</p>
            </section>

            {/* SECTION 2: FOUNDER STORY (45/55 split) */}
            <section
              className="about-founder"
              data-reveal
              aria-label="Founder story"
            >
              <div className="about-founder-grid">
                <figure className="about-portrait-figure">
                  <img
                    className="about-portrait-img"
                    src="data:image/svg+xml;charset=UTF-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20600%20750%22%20width%3D%22600%22%20height%3D%22750%22%3E%3Cdefs%3E%3CradialGradient%20id%3D%22vig%22%20cx%3D%2250%25%22%20cy%3D%2242%25%22%20r%3D%2265%25%22%3E%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23f6f1e7%22%2F%3E%3Cstop%20offset%3D%2258%25%22%20stop-color%3D%22%23e3d3b9%22%2F%3E%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23bfa47b%22%2F%3E%3C%2FradialGradient%3E%3C%2Fdefs%3E%3Crect%20width%3D%22600%22%20height%3D%22750%22%20fill%3D%22url(%23vig)%22%2F%3E%3Ccircle%20cx%3D%22300%22%20cy%3D%22275%22%20r%3D%2282%22%20fill%3D%22%230f0f10%22%20fill-opacity%3D%220.08%22%2F%3E%3Cpath%20d%3D%22M155%20750%20C155%20520%20445%20520%20445%20750%20Z%22%20fill%3D%22%230f0f10%22%20fill-opacity%3D%220.08%22%2F%3E%3C%2Fsvg%3E"
                    alt="Portrait of Lorenzo Bellini, founder of Maison Tie"
                    width="600"
                    height="750"
                    loading="lazy"
                  />
                  <figcaption className="about-portrait-caption">
                    Lorenzo Bellini, Como &mdash; 2025.
                  </figcaption>
                </figure>

                <div className="about-story-copy">
                  <div className="about-story-body">
                    <p>
                      Before opening Maison Tie in 2018, Lorenzo Bellini spent eleven years drafting
                      commercial contracts in Milan while collecting vintage Como silks on weekends.
                      When a family workshop in Tavernola risked closing after its master cutter
                      retired, he left the firm, moved north to the lake, and spent two winters
                      learning to cut on the bias and slip-stitch by hand alongside the four
                      seamstresses who stayed.
                    </p>
                    <p>
                      From the first bolt of silk, the house rule was simple: make one thing only,
                      and make it properly. Every season brings polite requests for pocket squares,
                      leather belts, or knitwear, and every season the answer remains no—because dividing
                      our attention would mean compromises at the cutting table.
                    </p>
                  </div>
                  <blockquote className="about-pullquote">
                    &ldquo;A man does not need twelve ties. He needs the right four.&rdquo;
                  </blockquote>
                </div>
              </div>
            </section>

            {/* SECTION 3: VALUES (3 principles) */}
            <section className="about-values" aria-labelledby="about-values-heading">
              <div className="about-values-inner">
                <header className="about-values-header">
                  <p className="about-eyebrow">WHAT WE HOLD TO</p>
                  <h2 id="about-values-heading" className="about-h2">
                    Three things we will not compromise.
                  </h2>
                </header>

                <ul className="about-values-list" data-reveal>
                  <li>
                    <span className="about-value-num">01</span>
                    <h3 className="about-value-title">Materials before margins.</h3>
                    <p className="about-value-body">
                      We buy from mills that publish their supply chain. The cost is higher. The tie
                      lasts longer. That is the trade.
                    </p>
                  </li>
                  <li>
                    <span className="about-value-num">02</span>
                    <h3 className="about-value-title">One product, done properly.</h3>
                    <p className="about-value-body">
                      We make ties. Not belts, not cufflinks, not cologne. Focus is the only moat
                      that matters.
                    </p>
                  </li>
                  <li>
                    <span className="about-value-num">03</span>
                    <h3 className="about-value-title">Service without theatre.</h3>
                    <p className="about-value-body">
                      If a stitch fails, we repair it. No forms, no questions, no shipping fee. The
                      tie is ours until it stops being yours.
                    </p>
                  </li>
                </ul>
              </div>
            </section>

            {/* SECTION 4: SIGN-OFF */}
            <section className="about-signoff" data-reveal aria-label="Founder sign-off">
              <div className="about-signoff-copy">
                <p className="about-signoff-text">
                  Thank you for reading this far. If you own one of our ties, you already know what
                  we mean. If you don&rsquo;t, we&rsquo;d be glad to make that happen.
                  <br />
                  <span className="signature">&mdash; Lorenzo Bellini, Founder</span>
                </p>
              </div>
            </section>

            {/* SECTION 5: CTA */}
            <section className="about-cta" data-reveal aria-labelledby="about-cta-heading">
              <div className="about-cta-inner">
                <h2 id="about-cta-heading" className="about-h2">
                  See what four days looks like.
                </h2>
                <a
                  href="#shop"
                  aria-label="Explore the Maison Tie Collection"
                  onClick={(e) => {
                    e.preventDefault();
                    setActivePage('shop');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="about-cta-btn"
                >
                  Explore the Collection
                </a>
                <a
                  href="#craft"
                  onClick={(e) => {
                    e.preventDefault();
                    setActivePage('craftsmanship');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="about-cta-sublink"
                >
                  Or read how a tie is made &rarr;
                </a>
              </div>
            </section>
          </>
        ) : activePage === 'craftsmanship' ? (
          <>
            {/* SEO Article Structured Data JSON-LD */}
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={{
                __html: JSON.stringify({
                  '@context': 'https://schema.org',
                  '@type': 'Article',
                  headline: 'A tie is not finished until it is finished by hand.',
                  about: {
                    '@type': 'Thing',
                    name: 'Neckties'
                  },
                  author: {
                    '@type': 'Organization',
                    name: 'Maison Tie'
                  },
                  image: CRAFT_IMAGE_DATA_URI,
                  datePublished: '2026-11-02'
                })
              }}
            />

            {/* SECTION 1: INTRO (Full-bleed solid ink #0f0f10, ivory text) */}
            <section className="craft-intro" aria-labelledby="craft-intro-heading">
              <div className="craft-intro-inner">
                <p className="craft-eyebrow-gold">THE ATELIER</p>
                <h1 id="craft-intro-heading" className="craft-intro-h1">
                  <span className="line line-1">A tie is not finished</span>
                  <span className="line line-2">until it is finished by hand.</span>
                </h1>
                <p className="craft-intro-subline">
                  Four days of work. Eleven pairs of hands. One tie you will knot for decades.
                </p>
              </div>
            </section>

            {/* SECTION 2: ORIGIN (50/50 split, silk sourcing) */}
            <section className="craft-origin js-reveal" aria-labelledby="craft-origin-heading">
              <div className="craft-origin-grid">
                <div className="craft-origin-media">
                  <img
                    src={CRAFT_IMAGE_DATA_URI}
                    alt="Silk being cut in the Maison Tie atelier, Como"
                    width="600"
                    height="800"
                    loading="lazy"
                    className="craft-origin-img"
                  />
                </div>

                <div className="craft-origin-content">
                  <p className="craft-eyebrow-ivory-bg">01 &mdash; THE SILK</p>
                  <h2 id="craft-origin-heading" className="craft-h2">
                    From Como, not from a catalogue.
                  </h2>
                  <p className="craft-origin-body">
                    We weave exclusively with long-staple Grade 6A mulberry silk at the historic
                    Taroni mill in Como. Heavy eighteen-momme twill gives the blade natural gravity,
                    allowing it to fall straight from the collar without stiffness.
                  </p>
                  <p className="craft-origin-body">
                    Before a bolt is accepted, our master cutter tests its hand-feel and recovery by
                    drawing the silk across the wrist—rejecting any weave that fails to spring back
                    in silence.
                  </p>
                  <p className="craft-origin-spec">
                    18 momme. Grade 6A. Mill: Taroni, since 1880.
                  </p>
                </div>
              </div>
            </section>

            {/* SECTION 3: PROCESS (THE SIGNATURE — 4-step timeline with stitch-line SVG draw) */}
            <section
              ref={craftProcessRef}
              className="craft-process"
              aria-labelledby="craft-process-heading"
            >
              <div className="craft-process-inner">
                <header className="craft-process-header">
                  <p className="craft-eyebrow-ivory-bg">02 &mdash; THE PROCESS</p>
                  <h2 id="craft-process-heading" className="craft-h2">
                    Four days, in four steps.
                  </h2>
                </header>

                <div className="craft-process-timeline">
                  <ol className="craft-steps-list">
                    {/* Step 1: Cutting */}
                    <li className={`craft-step-card ${litSteps[0] ? 'is-lit' : ''}`}>
                      <div className="craft-step-top">
                        <span className="craft-step-num">01</span>
                        {/* Scissors SVG */}
                        <svg
                          className="craft-step-icon"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <circle cx="6" cy="6" r="3" />
                          <circle cx="6" cy="18" r="3" />
                          <line x1="20" y1="4" x2="8.12" y2="15.88" />
                          <line x1="14.47" y1="14.48" x2="20" y2="20" />
                          <line x1="8.12" y1="8.12" x2="12" y2="12" />
                        </svg>
                      </div>
                      <h3 className="craft-step-title">Cutting</h3>
                      <p className="craft-step-body">
                        The silk is cut on the bias so the tie rolls, not folds. One blade, one
                        direction.
                      </p>
                    </li>

                    {/* Step 2: Interlining */}
                    <li className={`craft-step-card ${litSteps[1] ? 'is-lit' : ''}`}>
                      <div className="craft-step-top">
                        <span className="craft-step-num">02</span>
                        {/* Needle SVG */}
                        <svg
                          className="craft-step-icon"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M19 5L5 19" />
                          <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                        </svg>
                      </div>
                      <h3 className="craft-step-title">Interlining</h3>
                      <p className="craft-step-body">
                        A pure wool interlining gives the tie its memory. Cheap ties skip this.
                      </p>
                    </li>

                    {/* Step 3: Hand-rolling */}
                    <li className={`craft-step-card ${litSteps[2] ? 'is-lit' : ''}`}>
                      <div className="craft-step-top">
                        <span className="craft-step-num">03</span>
                        {/* Thread Spool SVG */}
                        <svg
                          className="craft-step-icon"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <rect x="6" y="3" width="12" height="3" rx="1" />
                          <rect x="6" y="18" width="12" height="3" rx="1" />
                          <line x1="8" y1="6" x2="8" y2="18" />
                          <line x1="16" y1="6" x2="16" y2="18" />
                          <line x1="8" y1="10" x2="16" y2="10" />
                          <line x1="8" y1="14" x2="16" y2="14" />
                        </svg>
                      </div>
                      <h3 className="craft-step-title">Hand-rolling</h3>
                      <p className="craft-step-body">
                        The edges are folded and stitched by hand. A machine edge is flat. A hand
                        edge breathes.
                      </p>
                    </li>

                    {/* Step 4: Finishing */}
                    <li className={`craft-step-card ${litSteps[3] ? 'is-lit' : ''}`}>
                      <div className="craft-step-top">
                        <span className="craft-step-num">04</span>
                        {/* Tie SVG */}
                        <svg
                          className="craft-step-icon"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M9 3h6l-1 4 2 11-4 3-4-3 2-11-1-4z" />
                        </svg>
                      </div>
                      <h3 className="craft-step-title">Finishing</h3>
                      <p className="craft-step-body">
                        The keeper, the label, the press. Twenty-four hours of resting before it
                        ships.
                      </p>
                    </li>
                  </ol>

                  {/* Signature Stitch-Line SVG */}
                  <div className="stitch-line-wrap" aria-hidden="true">
                    <svg
                      className={`stitch-line ${stitchDrawn ? 'is-drawn' : ''}`}
                      viewBox={isMobileStitch ? '0 0 40 1200' : '0 0 1200 40'}
                      preserveAspectRatio="none"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <path
                        d={isMobileStitch ? 'M 20 40 L 20 1160' : 'M 40 20 L 1160 20'}
                        fill="none"
                        stroke="#b8965a"
                        strokeWidth="1.5"
                        strokeDasharray="6 8"
                        pathLength={1}
                      />
                      {!isMobileStitch && (
                        <circle
                          className="stitch-needle"
                          r="3"
                          cx="40"
                          cy="20"
                          fill="#b8965a"
                        />
                      )}
                    </svg>
                  </div>
                </div>
              </div>
            </section>

            {/* SECTION 4: ATELIER (Full-bleed image/video band, 70vh desktop / 50vh mobile) */}
            <section className="craft-atelier js-reveal" aria-labelledby="craft-atelier-heading">
              <div className="craft-atelier-stage">
                <video
                  ref={craftVideoRef}
                  className="craft-atelier-video"
                  poster={CRAFT_IMAGE_DATA_URI}
                  muted
                  loop
                  playsInline
                />
              </div>
              <div className="craft-atelier-overlay">
                <div className="craft-atelier-caption">
                  <p className="craft-atelier-time">The atelier, Como &mdash; 6:40 AM.</p>
                  <h2 id="craft-atelier-heading" className="craft-atelier-h2">
                    Where the day begins with a knot.
                  </h2>
                </div>
                <button
                  type="button"
                  hidden={!craftVideoHasSrc}
                  className="craft-video-pause-btn"
                  aria-label={craftVideoPaused ? 'Play atelier background video' : 'Pause atelier background video'}
                  onClick={() => {
                    const vid = craftVideoRef.current;
                    if (!vid) return;
                    if (vid.paused) {
                      vid.play().catch(() => {});
                      setCraftVideoPaused(false);
                    } else {
                      vid.pause();
                      setCraftVideoPaused(true);
                    }
                  }}
                >
                  {craftVideoPaused ? 'Play' : 'Pause'}
                </button>
              </div>
            </section>

            {/* SECTION 5: FINISHING DETAIL (Narrow counterpoint) */}
            <section
              className="craft-finishing js-reveal"
              aria-labelledby="craft-finishing-heading"
            >
              <div className="craft-finishing-inner">
                <p className="craft-eyebrow-ivory-bg">THE LAST STITCH</p>
                <h2 id="craft-finishing-heading" className="craft-h2">
                  What we do not photograph.
                </h2>
                <p className="craft-finishing-body">
                  Before any tie is laid into its cedar box, our head seamstress ties and unties it
                  by hand on a wooden collar form to verify the dimple and recovery. Nearly one in
                  fourteen blades is set aside for a tension variance of less than a millimeter.
                  Only the ties that pass without a whisper ever receive the gold bar-tack.
                </p>
              </div>
            </section>

            {/* SECTION 6: CTA (Full-width ink band) */}
            <section className="craft-cta js-reveal" aria-labelledby="craft-cta-heading">
              <div className="craft-cta-inner">
                <h2 id="craft-cta-heading" className="craft-cta-h2">
                  The collection is ready when you are.
                </h2>
                <a
                  href="#shop"
                  aria-label="Explore the Maison Tie Collection"
                  onClick={(e) => {
                    e.preventDefault();
                    setActivePage('shop');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="craft-cta-btn"
                >
                  Explore the Collection
                </a>
              </div>
            </section>
          </>
        ) : activePage === 'product' ? (
          <>
            {/* Belt + Suspenders JSON-LD Product Structured Data */}
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
            />

            {/* SECTION 1: BREADCRUMB */}
            <div className="pdp-breadcrumb-wrap">
              <nav aria-label="Breadcrumb" className="breadcrumb-nav">
                <ol className="breadcrumb-list">
                  <li>
                    <a
                      href="#home"
                      onClick={(e) => {
                        e.preventDefault();
                        setActivePage('home');
                      }}
                    >
                      Home
                    </a>
                  </li>
                  <li aria-hidden="true">/</li>
                  <li>
                    <a
                      href="#shop"
                      onClick={(e) => {
                        e.preventDefault();
                        setActivePage('shop');
                      }}
                    >
                      Shop
                    </a>
                  </li>
                  <li aria-hidden="true">/</li>
                  <li aria-current="page">{selectedProduct.name}</li>
                </ol>
              </nav>
            </div>

            {/* SECTION 2: PRODUCT LAYOUT (55/45 desktop, gap 64px, vertical padding 64px) */}
            <section
              className="pdp-layout"
              aria-label="Product details"
              itemScope
              itemType="https://schema.org/Product"
            >
              <meta itemProp="sku" content="MT-MID-001" />
              <div itemProp="brand" itemScope itemType="https://schema.org/Brand">
                <meta itemProp="name" content="Maison Tie" />
              </div>

              {/* GALLERY (left) */}
              <div className="gallery">
                <div
                  ref={galleryMainRef}
                  onMouseMove={handleGalleryMouseMove}
                  onMouseLeave={handleGalleryMouseLeave}
                  onClick={(e) => {
                    if (window.matchMedia('(hover: none)').matches) {
                      openLightbox(e.currentTarget);
                    }
                  }}
                  className="gallery-main"
                >
                  <img
                    id="gallery-image"
                    itemProp="image"
                    src={currentGalleryItem.fullUri}
                    alt={`${selectedProduct.name} — ${selectedProduct.color} ${selectedProduct.fabric} tie, ${currentGalleryItem.altSuffix}`}
                    width="800"
                    height="1000"
                    loading="eager"
                    fetchPriority="high"
                    className={`gallery-main-img ${gallerySwappingOut ? 'is-swapping-out' : ''}`}
                  />
                  <button
                    type="button"
                    aria-label="Zoom image (open fullscreen view)"
                    onClick={(e) => {
                      e.stopPropagation();
                      openLightbox(e.currentTarget);
                    }}
                    className="gallery-zoom-hint"
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <circle cx="11" cy="11" r="7" />
                      <line x1="21" y1="21" x2="16.65" y2="16.65" />
                      <line x1="11" y1="8" x2="11" y2="14" />
                      <line x1="8" y1="11" x2="14" y2="11" />
                    </svg>
                  </button>
                </div>

                <ul className="gallery-thumbs" role="list">
                  {galleryViews.map((view, idx) => {
                    const isCurrent = activeGalleryIdx === idx;
                    return (
                      <li key={view.id} style={{ animationDelay: `${300 + idx * 60}ms` }}>
                        <button
                          type="button"
                          aria-label={`View image ${idx + 1}`}
                          aria-current={isCurrent ? 'true' : undefined}
                          onClick={() => handleSelectThumbnail(idx)}
                          className="gallery-thumb-btn"
                        >
                          <img
                            itemProp="image"
                            src={view.thumbUri}
                            alt={`${selectedProduct.name} thumbnail ${idx + 1}`}
                            width="72"
                            height="72"
                            loading="lazy"
                            className="gallery-thumb-img"
                          />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {/* INFO BLOCK (right) */}
              <div className="pdp-info">
                {/* 1. Eyebrow */}
                <p className="pdp-eyebrow">
                  {selectedProduct.fabric.toUpperCase()} · HAND-ROLLED EDGES
                </p>

                {/* 2. H1 (page's only H1) */}
                <h1 itemProp="name" className="pdp-h1">
                  {selectedProduct.name}
                </h1>

                {/* 3. Price (serif, 28px) */}
                <p
                  className="pdp-price"
                  itemProp="offers"
                  itemScope
                  itemType="https://schema.org/Offer"
                >
                  <meta itemProp="priceCurrency" content="USD" />
                  <link itemProp="availability" href="https://schema.org/InStock" />
                  <link
                    itemProp="url"
                    href={`https://maisontie.com/ties/${selectedProduct.id}`}
                  />
                  $<span itemProp="price">{selectedProduct.price}</span>
                </p>

                {/* 4. Short description (2 lines) */}
                <p itemProp="description" className="pdp-description">
                  Deep {selectedProduct.color} {selectedProduct.fabric} with a matte finish.
                  Hand-rolled edges, 8cm width. Made in Como, Italy.
                </p>

                {/* 5. Length selector */}
                <fieldset className="pdp-fieldset">
                  <legend className="pdp-legend">Length</legend>
                  <div className="pdp-length-pills">
                    <label
                      className={`pdp-length-option ${
                        pdpLength === 'standard' ? 'is-selected' : ''
                      }`}
                    >
                      <input
                        type="radio"
                        name="tie-length"
                        value="standard"
                        checked={pdpLength === 'standard'}
                        onChange={() => setPdpLength('standard')}
                        className="sr-only"
                      />
                      <span className="pdp-length-check" aria-hidden="true">
                        ✓
                      </span>
                      <span>Standard (148cm)</span>
                    </label>

                    <label
                      className={`pdp-length-option ${
                        pdpLength === 'long' ? 'is-selected' : ''
                      }`}
                    >
                      <input
                        type="radio"
                        name="tie-length"
                        value="long"
                        checked={pdpLength === 'long'}
                        onChange={() => setPdpLength('long')}
                        className="sr-only"
                      />
                      <span className="pdp-length-check" aria-hidden="true">
                        ✓
                      </span>
                      <span>Long (156cm)</span>
                    </label>
                  </div>
                </fieldset>

                {/* 6. Add to cart row */}
                <div className="pdp-cta-block">
                  <div className="pdp-add-row">
                    <button
                      type="button"
                      data-product={selectedProduct.id}
                      aria-label={`Add ${selectedProduct.name} to Cart, ${selectedProduct.priceFormatted}`}
                      onClick={() => handlePdpAddToCart(selectedProduct)}
                      className="primary add-to-cart pdp-add-btn"
                    >
                      {pdpBtnAdded
                        ? 'Added \u2713'
                        : `Add to Cart — ${selectedProduct.priceFormatted}`}
                    </button>

                    {/* Heart Wishlist Button alongside Add to Cart */}
                    <button
                      type="button"
                      aria-pressed={wishlistIds.includes(selectedProduct.id)}
                      aria-label={
                        wishlistIds.includes(selectedProduct.id)
                          ? `Remove ${selectedProduct.name} from wishlist`
                          : `Save ${selectedProduct.name} to wishlist`
                      }
                      onClick={() =>
                        handleToggleWishlist(selectedProduct.id, selectedProduct.name)
                      }
                      className={`px-4 border cursor-pointer flex items-center justify-center ${
                        wishlistIds.includes(selectedProduct.id)
                          ? 'border-[#b8965a] text-[#b8965a] bg-[#0f0f10]'
                          : 'border-[#0f0f10]/30 text-[#0f0f10] bg-transparent'
                      }`}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                        className={`wishlist-heart-svg ${
                          heartAnimMap[selectedProduct.id] === 'save'
                            ? 'animating-save'
                            : heartAnimMap[selectedProduct.id] === 'unsave'
                            ? 'animating-unsave'
                            : ''
                        }`}
                        style={{
                          fill: wishlistIds.includes(selectedProduct.id)
                            ? '#b8965a'
                            : 'transparent'
                        }}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"
                        />
                      </svg>
                    </button>
                  </div>
                  <p className="pdp-shipping-note">Free insured shipping · 30-day returns</p>
                </div>

                {/* 7. Micro trust row (4 items inline, stagger 40ms) */}
                <ul className="pdp-micro-trust" aria-label="Purchase guarantees">
                  <li style={{ animationDelay: '700ms' }}>
                    <span className="pdp-micro-dot" aria-hidden="true">
                      ·
                    </span>
                    <span>SSL badge</span>
                  </li>
                  <li style={{ animationDelay: '740ms' }}>
                    <span className="pdp-micro-dot" aria-hidden="true">
                      ·
                    </span>
                    <span>Free shipping</span>
                  </li>
                  <li style={{ animationDelay: '780ms' }}>
                    <span className="pdp-micro-dot" aria-hidden="true">
                      ·
                    </span>
                    <span>30-day returns</span>
                  </li>
                  <li style={{ animationDelay: '820ms' }}>
                    <span className="pdp-micro-dot" aria-hidden="true">
                      ·
                    </span>
                    <span>Gift box included</span>
                  </li>
                </ul>

                {/* 8. Small expandable "Why silk?" link -> programmatic scroll + open Materials accordion */}
                <a
                  href="#accordion-materials"
                  onClick={(e) => {
                    e.preventDefault();
                    setOpenAccordion('materials');
                    materialsDetailsRef.current?.scrollIntoView({
                      behavior: 'smooth',
                      block: 'center'
                    });
                  }}
                  className="pdp-why-silk-link"
                >
                  Why silk?
                </a>
              </div>
            </section>

            {/* LIGHTBOX (hidden until triggered) */}
            <div
              ref={lightboxRef}
              className={`lightbox ${lightboxAnimClass}`}
              role="dialog"
              aria-modal="true"
              aria-label={`${selectedProduct.name} image gallery`}
              hidden={lightboxHidden}
              onTouchStart={(e) => {
                touchStartXRef.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                if (touchStartXRef.current === null) return;
                const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
                const diff = endX - touchStartXRef.current;
                if (Math.abs(diff) > 40) {
                  stepLightboxImage(diff < 0 ? 1 : -1);
                }
                touchStartXRef.current = null;
              }}
            >
              <div className="lightbox-backdrop" onClick={closeLightbox} />
              <button
                ref={lightboxCloseBtnRef}
                type="button"
                aria-label="Close"
                onClick={closeLightbox}
                className="lightbox-close"
              >
                ×
              </button>
              <div className="lightbox-stage">
                <img
                  src={currentGalleryItem.fullUri}
                  alt={`${selectedProduct.name} — ${currentGalleryItem.altSuffix}`}
                  width="800"
                  height="1000"
                  className="lightbox-img"
                />
              </div>
              <button
                type="button"
                aria-label="Previous"
                onClick={() => stepLightboxImage(-1)}
                className="lightbox-prev"
              >
                ‹
              </button>
              <button
                type="button"
                aria-label="Next"
                onClick={() => stepLightboxImage(1)}
                className="lightbox-next"
              >
                ›
              </button>
            </div>

            {/* SECTION 3: TRUST ROW (full-width band, 4 items, 80ms stagger) */}
            <section className="pdp-trust-band" aria-label="Store commitments">
              <div className="pdp-trust-grid">
                <div
                  className="pdp-trust-item reveal-on-scroll js-reveal"
                  data-delay="0"
                  style={{ transitionDelay: '0ms' }}
                >
                  <div className="pdp-trust-icon" aria-hidden="true">
                    <svg
                      width="30"
                      height="30"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                  </div>
                  <span className="pdp-trust-label">SSL secure checkout</span>
                </div>

                <div
                  className="pdp-trust-item reveal-on-scroll js-reveal"
                  data-delay="80"
                  style={{ transitionDelay: '80ms' }}
                >
                  <div className="pdp-trust-icon" aria-hidden="true">
                    <svg
                      width="30"
                      height="30"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="1" y="3" width="15" height="13" />
                      <polygon points="16 8 20 8 23 11 23 16 16 16 16 8" />
                      <circle cx="5.5" cy="18.5" r="2.5" />
                      <circle cx="18.5" cy="18.5" r="2.5" />
                    </svg>
                  </div>
                  <span className="pdp-trust-label">Free insured shipping</span>
                </div>

                <div
                  className="pdp-trust-item reveal-on-scroll js-reveal"
                  data-delay="160"
                  style={{ transitionDelay: '160ms' }}
                >
                  <div className="pdp-trust-icon" aria-hidden="true">
                    <svg
                      width="30"
                      height="30"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polyline points="1 4 1 10 7 10" />
                      <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
                    </svg>
                  </div>
                  <span className="pdp-trust-label">30-day easy returns</span>
                </div>

                <div
                  className="pdp-trust-item reveal-on-scroll js-reveal"
                  data-delay="240"
                  style={{ transitionDelay: '240ms' }}
                >
                  <div className="pdp-trust-icon" aria-hidden="true">
                    <svg
                      width="30"
                      height="30"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polyline points="20 12 20 22 4 22 4 12" />
                      <rect x="2" y="7" width="20" height="5" />
                      <line x1="12" y1="22" x2="12" y2="7" />
                      <path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z" />
                      <path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z" />
                    </svg>
                  </div>
                  <span className="pdp-trust-label">Signature gift box</span>
                </div>
              </div>
            </section>

            {/* SECTION 4: DETAILS ACCORDION (Native <details> + <summary>, single-open behavior) */}
            <section className="pdp-accordion-section" aria-label="Product specifications">
              <details
                ref={materialsDetailsRef}
                id="accordion-materials"
                className="accordion-item"
                open={openAccordion === 'materials'}
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest('summary')) {
                    e.preventDefault();
                    setOpenAccordion((prev) => (prev === 'materials' ? null : 'materials'));
                  }
                }}
              >
                <summary>
                  <span>Materials</span>
                  <span className="chevron" aria-hidden="true">
                    ⌄
                  </span>
                </summary>
                <div className="accordion-body">
                  <div>
                    <p className="accordion-body-inner">
                      100% Grade 6A mulberry silk from Como. 8cm wide. Hand-rolled edges. 3-fold
                      construction for structure that holds its knot all day.
                    </p>
                  </div>
                </div>
              </details>

              <details
                className="accordion-item"
                open={openAccordion === 'care'}
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest('summary')) {
                    e.preventDefault();
                    setOpenAccordion((prev) => (prev === 'care' ? null : 'care'));
                  }
                }}
              >
                <summary>
                  <span>Care</span>
                  <span className="chevron" aria-hidden="true">
                    ⌄
                  </span>
                </summary>
                <div className="accordion-body">
                  <div>
                    <p className="accordion-body-inner">
                      Dry clean only. Store rolled, not folded. Keep away from prolonged direct
                      sunlight.
                    </p>
                  </div>
                </div>
              </details>

              <details
                className="accordion-item"
                open={openAccordion === 'shipping'}
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest('summary')) {
                    e.preventDefault();
                    setOpenAccordion((prev) => (prev === 'shipping' ? null : 'shipping'));
                  }
                }}
              >
                <summary>
                  <span>Shipping &amp; Returns</span>
                  <span className="chevron" aria-hidden="true">
                    ⌄
                  </span>
                </summary>
                <div className="accordion-body">
                  <div>
                    <p className="accordion-body-inner">
                      Free insured shipping worldwide. Delivered in 2–4 business days. Returns
                      accepted within 30 days, unworn, in original packaging.
                    </p>
                  </div>
                </div>
              </details>
            </section>

            {/* SECTION 5: RELATED TIES (3 cards) */}
            <section className="pdp-related-section" aria-labelledby="related-heading">
              <h2
                id="related-heading"
                className="section-h2 reveal-on-scroll reveal-fast js-reveal"
                data-delay="0"
              >
                You may also like
              </h2>

              <div className="pdp-related-grid">
                {relatedTies.map((tie, idx) => {
                  const isAdded = Boolean(addedCardMap[tie.id]);
                  const isSaved = wishlistIds.includes(tie.id);
                  const animState = heartAnimMap[tie.id];

                  return (
                    <article
                      key={tie.id}
                      className="tie-card reveal-on-scroll js-reveal"
                      data-delay={idx * 100}
                      style={{ transitionDelay: `${idx * 100}ms` }}
                    >
                      <div className="tie-card-media-wrap">
                        <a
                          href={`#${tie.id}`}
                          onClick={(e) => {
                            e.preventDefault();
                            openProductDetail(tie);
                          }}
                          className="tie-card-link"
                        >
                          <img
                            src={tie.svgUri}
                            alt={tie.alt}
                            width="600"
                            height="750"
                            loading="lazy"
                            className="tie-card-img"
                          />
                        </a>

                        {/* Heart Wishlist Toggle */}
                        <button
                          type="button"
                          aria-pressed={isSaved}
                          aria-label={
                            isSaved
                              ? `Remove ${tie.name} from wishlist`
                              : `Save ${tie.name} to wishlist`
                          }
                          onClick={() => handleToggleWishlist(tie.id, tie.name)}
                          className={`wishlist-heart-btn ${isSaved ? 'is-saved' : ''}`}
                        >
                          <span
                            aria-hidden="true"
                            className={`wishlist-burst-ring ${
                              animState === 'save' ? 'animating-save' : ''
                            }`}
                          />
                          <svg
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                            className={`wishlist-heart-svg ${
                              animState === 'save'
                                ? 'animating-save'
                                : animState === 'unsave'
                                ? 'animating-unsave'
                                : ''
                            }`}
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"
                            />
                          </svg>
                        </button>
                      </div>

                      <div className="tie-card-meta">
                        <h3 className="tie-card-title">{tie.name}</h3>
                        <span className="tie-card-price">{tie.priceFormatted}</span>
                      </div>
                      <button
                        type="button"
                        aria-label={tie.btnAria}
                        onClick={() => handleCardAddToCart(tie, 'Standard')}
                        className="tie-add-btn"
                      >
                        {isAdded ? 'Added \u2713' : 'Add to cart'}
                      </button>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* SECTION 6: TOAST (fixed bottom-right, rendered once, hidden until triggered) */}
            <div
              className={`toast ${toastAnimClass}`}
              role="status"
              aria-live="polite"
              aria-atomic="true"
              hidden={toastHidden}
              onMouseEnter={() => setToastHovered(true)}
              onMouseLeave={() => setToastHovered(false)}
            >
              <span className="toast-icon" aria-hidden="true">
                ✓
              </span>
              <span className="toast-text">{toastMessage}</span>
              <a
                href="#cart-drawer"
                onClick={(e) => {
                  e.preventDefault();
                  hideToast();
                  window.openCartDrawer();
                }}
                className="toast-link"
              >
                View cart
              </a>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={hideToast}
                className="toast-close"
              >
                ×
              </button>
            </div>
          </>
        ) : activePage === 'shop' ? (
          /* ==================================================================
             PAGE 2: SHOP / COLLECTION
             ================================================================== */
          <>
            <header className="shop-header-section">
              <nav aria-label="Breadcrumb" className="breadcrumb-nav">
                <ol className="breadcrumb-list">
                  <li>
                    <a
                      href="#home"
                      onClick={(e) => {
                        e.preventDefault();
                        setActivePage('home');
                      }}
                    >
                      Home
                    </a>
                  </li>
                  <li aria-hidden="true">/</li>
                  <li aria-current="page">Shop</li>
                </ol>
              </nav>

              <div className="shop-title-row">
                <div>
                  <h1 className="shop-h1">The Collection</h1>
                  <p className="shop-subline">
                    Hand-finished silk ties, made in small runs in Como.
                  </p>
                </div>

                <div className="shop-product-count" aria-live="polite" aria-atomic="true">
                  {totalActiveFilters === 0 && searchQuery.trim() === ''
                    ? `${SHOP_PRODUCTS_DATA.length} ties`
                    : `Showing ${matchingProducts.length} of ${SHOP_PRODUCTS_DATA.length} ties`}
                </div>
              </div>
            </header>

            <div ref={filterBarRef} className="filter-bar-sticky">
              <div className="filter-bar-inner">
                <div className="sort-wrap">
                  <button
                    ref={mobileFilterBtnRef}
                    type="button"
                    onClick={openMobileSheet}
                    className="mobile-filters-trigger"
                  >
                    Filters {totalActiveFilters > 0 ? `(${totalActiveFilters})` : ''}
                  </button>

                  <label htmlFor="shop-sort-select" className="sr-only">
                    Sort ties
                  </label>
                  <select
                    id="shop-sort-select"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                    className="sort-select"
                  >
                    <option value="featured">Sort: Featured</option>
                    <option value="price-asc">Sort: Price (Low to High)</option>
                    <option value="price-desc">Sort: Price (High to Low)</option>
                    <option value="name-asc">Sort: Name (A–Z)</option>
                  </select>
                </div>

                <div className="filter-groups-desktop" role="group" aria-label="Product filters">
                  {(
                    [
                      { key: 'color', label: 'Color' },
                      { key: 'pattern', label: 'Pattern' },
                      { key: 'fabric', label: 'Fabric' },
                      { key: 'price', label: 'Price' }
                    ] as const
                  ).map((group) => {
                    const count = filters[group.key].length;
                    const isOpen = openDropdown === group.key;
                    return (
                      <button
                        key={group.key}
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={`panel-${group.key}`}
                        onClick={() =>
                          setOpenDropdown((prev) => (prev === group.key ? null : group.key))
                        }
                        className="filter-toggle-btn"
                      >
                        <span>
                          {group.label}
                          {count > 0 ? ` (${count})` : ''}
                        </span>
                        <span aria-hidden="true">{isOpen ? '−' : '+'}</span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={totalActiveFilters === 0 && searchQuery.trim() === ''}
                  onClick={clearAllFilters}
                  className="clear-all-btn"
                >
                  Clear all
                </button>
              </div>

              {(['color', 'pattern', 'fabric', 'price'] as const).map((groupKey) => {
                const isOpen = openDropdown === groupKey;
                return (
                  <div
                    key={groupKey}
                    id={`panel-${groupKey}`}
                    data-open={isOpen ? 'true' : 'false'}
                    className="filter-dropdown-panel"
                  >
                    <div className="inner">
                      <div className="filter-panel-content">
                        {FILTER_OPTIONS[groupKey].map((opt) => {
                          const checked = filters[groupKey].includes(opt.value);
                          const inputId = `desktop-filter-${groupKey}-${opt.value}`;
                          return (
                            <label
                              key={opt.value}
                              htmlFor={inputId}
                              className={`filter-pill-label ${checked ? 'selected' : ''}`}
                            >
                              <input
                                id={inputId}
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleFilterValue(groupKey, opt.value)}
                                className="sr-only filter-pill-input"
                              />
                              <span className="filter-pill-text">{opt.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div
              hidden={mobileSheetHidden}
              className={`mobile-sheet-wrapper ${mobileSheetOpenClass ? 'is-open' : ''}`}
              role="dialog"
              aria-modal="true"
              aria-label="Filter collection"
            >
              <div className="mobile-sheet-backdrop" onClick={closeMobileSheet} />
              <div ref={mobileSheetPanelRef} className="mobile-sheet-panel">
                <div className="flex items-center justify-between pb-4 mb-4 border-b border-black/10">
                  <h2
                    style={{ fontFamily: 'var(--font-serif)' }}
                    className="text-2xl font-semibold text-[#0f0f10]"
                  >
                    Filters
                  </h2>
                  <button
                    type="button"
                    onClick={closeMobileSheet}
                    aria-label="Close filters"
                    className="px-2.5 py-1 text-sm border border-black/20 cursor-pointer"
                  >
                    ×
                  </button>
                </div>

                <div className="space-y-5">
                  {(
                    [
                      { key: 'color', label: 'Color' },
                      { key: 'pattern', label: 'Pattern' },
                      { key: 'fabric', label: 'Fabric' },
                      { key: 'price', label: 'Price' }
                    ] as const
                  ).map((group) => (
                    <div key={group.key}>
                      <div className="text-xs font-semibold uppercase tracking-wider mb-2.5">
                        {group.label}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {FILTER_OPTIONS[group.key].map((opt) => {
                          const checked = filters[group.key].includes(opt.value);
                          const inputId = `mobile-filter-${group.key}-${opt.value}`;
                          return (
                            <label
                              key={opt.value}
                              htmlFor={inputId}
                              className={`filter-pill-label ${checked ? 'selected' : ''}`}
                            >
                              <input
                                id={inputId}
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleFilterValue(group.key, opt.value)}
                                className="sr-only filter-pill-input"
                              />
                              <span className="filter-pill-text">{opt.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-6 pt-4 border-t border-black/10 flex items-center justify-between gap-4">
                  <button
                    type="button"
                    disabled={totalActiveFilters === 0}
                    onClick={clearAllFilters}
                    className="clear-all-btn"
                  >
                    Clear all
                  </button>
                  <button type="button" onClick={closeMobileSheet} className="btn-primary-luxury">
                    Apply ({matchingProducts.length})
                  </button>
                </div>
              </div>
            </div>

            <section aria-label="Products" className="shop-grid-section">
              {visibleShopProducts.length === 0 ? (
                <div className="py-16 text-center border border-black/10">
                  <p className="text-base text-[#0f0f10] mb-4">
                    No ties match your active filters.
                  </p>
                  <button type="button" onClick={clearAllFilters} className="btn-primary-luxury">
                    Reset all filters
                  </button>
                </div>
              ) : (
                <ul className="shop-grid">
                  {visibleShopProducts.map((tie, index) => {
                    const isAdded = Boolean(addedCardMap[tie.id]);
                    const isSaved = wishlistIds.includes(tie.id);
                    const animState = heartAnimMap[tie.id];
                    const staggerDelay =
                      filterPhase === 'fading-in' ? index * 40 : index * 60;

                    return (
                      <li
                        key={tie.id}
                        data-color={tie.color}
                        data-pattern={tie.pattern}
                        data-fabric={tie.fabric}
                        data-price={tie.price}
                        style={{ transitionDelay: `${staggerDelay}ms` }}
                        className={`shop-grid-item reveal-on-scroll js-reveal is-visible ${
                          filterPhase === 'fading-out'
                            ? 'is-filtering-out'
                            : filterPhase === 'fading-in'
                            ? 'is-filtering-in'
                            : ''
                        }`}
                      >
                        <article
                          className="tie-card"
                          itemScope
                          itemType="https://schema.org/Product"
                        >
                          <meta itemProp="brand" content="Maison Tie" />
                          <div className="tie-card-media-wrap">
                            <a
                              href={`#${tie.id}`}
                              onClick={(e) => {
                                e.preventDefault();
                                openProductDetail(tie);
                              }}
                              className="tie-card-link"
                            >
                              <img
                                itemProp="image"
                                src={tie.svgUri}
                                alt={tie.alt}
                                width="600"
                                height="750"
                                loading="lazy"
                                className="tie-card-img"
                              />
                            </a>

                            <button
                              type="button"
                              aria-pressed={isSaved}
                              aria-label={
                                isSaved
                                  ? `Remove ${tie.name} from wishlist`
                                  : `Save ${tie.name} to wishlist`
                              }
                              onClick={() => handleToggleWishlist(tie.id, tie.name)}
                              className={`wishlist-heart-btn ${isSaved ? 'is-saved' : ''}`}
                            >
                              <span
                                aria-hidden="true"
                                className={`wishlist-burst-ring ${
                                  animState === 'save' ? 'animating-save' : ''
                                }`}
                              />
                              <svg
                                viewBox="0 0 24 24"
                                aria-hidden="true"
                                className={`wishlist-heart-svg ${
                                  animState === 'save'
                                    ? 'animating-save'
                                    : animState === 'unsave'
                                    ? 'animating-unsave'
                                    : ''
                                }`}
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"
                                />
                              </svg>
                            </button>

                            <button
                              type="button"
                              aria-label={`Quick view: ${tie.name}`}
                              onClick={(e) => openQuickView(tie, e.currentTarget)}
                              className="quick-view-btn"
                            >
                              Quick view
                            </button>
                          </div>

                          <div className="tie-card-meta">
                            <h2 itemProp="name" className="tie-card-title">
                              {tie.name}
                            </h2>
                            <span
                              itemProp="offers"
                              itemScope
                              itemType="https://schema.org/Offer"
                              className="tie-card-price"
                            >
                              <meta itemProp="priceCurrency" content="USD" />
                              $<span itemProp="price">{tie.price}</span>
                            </span>
                          </div>

                          <div className="text-xs text-[#0f0f10]/70 capitalize mb-2">
                            {tie.color} · {tie.pattern} · {tie.fabric}
                          </div>

                          <button
                            type="button"
                            aria-label={tie.btnAria}
                            onClick={() => handleCardAddToCart(tie, 'Standard')}
                            className="tie-add-btn"
                          >
                            {isAdded ? 'Added \u2713' : 'Add to cart'}
                          </button>
                        </article>
                      </li>
                    );
                  })}
                </ul>
              )}

              <div
                id="wishlist-panel"
                role="region"
                aria-label="Saved Wishlist"
                className="wishlist-drawer-panel"
              >
                <div className="wishlist-panel-header">
                  <div className="flex items-baseline gap-3">
                    <h2 className="wishlist-panel-title">Saved Wishlist</h2>
                    <span className="wishlist-count-label">
                      · {savedWishlistItems.length}{' '}
                      {savedWishlistItems.length === 1 ? 'Piece' : 'Pieces'}
                    </span>
                  </div>

                  {savedWishlistItems.length > 0 && (
                    <div className="flex items-center gap-5">
                      <button
                        type="button"
                        onClick={handleAddAllWishlistToCart}
                        className="wishlist-mini-action"
                      >
                        Add all to cart
                      </button>
                      <button
                        type="button"
                        onClick={handleClearWishlist}
                        className="wishlist-mini-action"
                      >
                        Clear list
                      </button>
                    </div>
                  )}
                </div>

                {savedWishlistItems.length === 0 ? (
                  <p className="text-sm text-[#0f0f10]/75 mt-4">
                    Your wishlist is currently empty. Select the heart icon on any tie to save
                    pieces to your list.
                  </p>
                ) : (
                  <ul className="wishlist-items-list">
                    {savedWishlistItems.map((item) => (
                      <li key={item.id} className="wishlist-saved-item">
                        <img
                          src={item.svgUri}
                          alt={item.alt}
                          width="40"
                          height="50"
                          loading="lazy"
                          className="wishlist-saved-thumb"
                        />
                        <div className="wishlist-saved-info">
                          <div className="wishlist-saved-name">{item.name}</div>
                          <div className="wishlist-saved-price">{item.priceFormatted}</div>
                        </div>
                        <div className="wishlist-saved-actions">
                          <button
                            type="button"
                            onClick={() => handleCardAddToCart(item, 'Standard')}
                            aria-label={`Add ${item.name} from wishlist to cart`}
                            className="wishlist-mini-action"
                          >
                            {addedCardMap[item.id] ? 'Added \u2713' : 'Add to cart'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleWishlist(item.id, item.name)}
                            aria-label={`Remove ${item.name} from wishlist`}
                            className="wishlist-remove-btn"
                          >
                            ✕
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>

            <div className="load-more-wrap">
              <button
                type="button"
                disabled={loadMoreState !== 'idle'}
                onClick={handleLoadMore}
                className={`load-more-btn ${loadMoreState === 'exhausted' ? 'exhausted' : ''}`}
              >
                {loadMoreState === 'loading' && (
                  <>
                    <svg
                      className="load-more-spinner"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <circle cx="12" cy="12" r="9" strokeOpacity="0.25" />
                      <path d="M21 12a9 9 0 0 0-9-9" />
                    </svg>
                    <span>
                      Loading<span className="load-more-dots" aria-hidden="true">…</span>
                    </span>
                  </>
                )}
                {loadMoreState === 'idle' && <span>Load more</span>}
                {loadMoreState === 'exhausted' && <span>You&apos;ve seen everything</span>}
              </button>
              <div className="sr-only" aria-live="polite" aria-atomic="true">
                {loadMoreLiveText}
              </div>
            </div>

            <div
              className={`modal ${modalAnimClass}`}
              role="dialog"
              aria-modal="true"
              aria-labelledby="qv-title"
              hidden={modalHidden}
            >
              <div className="modal-backdrop" onClick={closeQuickView} />
              <div ref={modalPanelRef} className="modal-panel">
                <button
                  ref={modalCloseBtnRef}
                  type="button"
                  onClick={closeQuickView}
                  aria-label="Close quick view"
                  className="modal-close"
                >
                  ×
                </button>
                <div className="modal-grid">
                  <img
                    src={qvProduct.svgUri}
                    alt={qvProduct.alt}
                    width="600"
                    height="750"
                    className="modal-img"
                  />
                  <div>
                    <h2 id="qv-title" className="modal-title">
                      {qvProduct.name}
                    </h2>
                    <p className="modal-price">{qvProduct.priceFormatted}</p>
                    <p className="modal-desc">{qvProduct.description}</p>
                    <label className="modal-field-label">
                      Length
                      <select
                        value={qvLength}
                        onChange={(e) => setQvLength(e.target.value as 'Standard' | 'Long')}
                        className="modal-select"
                      >
                        <option value="Standard">Standard (150 cm)</option>
                        <option value="Long">Long (160 cm)</option>
                      </select>
                    </label>
                    <button
                      type="button"
                      onClick={handleModalAddToCart}
                      className="btn-primary-luxury primary w-full"
                    >
                      Add to cart
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : (
          /* ==================================================================
             PAGE 1: HOME
             ================================================================== */
          <>
            <section className="hero-section" aria-label="Introduction">
              <div className="hero-inner">
                <div className="hero-text-block">
                  <p className="hero-eyebrow">HAND-FINISHED IN ITALY</p>
                  <h1 className="hero-h1">
                    <span className="line line-1">Ties that finish the man</span>
                    <span className="line line-2">before he speaks.</span>
                  </h1>
                  <p className="hero-subline">
                    Italian silk. Hand-rolled edges. Delivered in a signature box.
                  </p>
                  <div className="hero-cta-row">
                    <a
                      href="#shop"
                      onClick={(e) => {
                        e.preventDefault();
                        setActivePage('shop');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="btn-primary-luxury"
                    >
                      Shop the Collection
                    </a>
                    <a href="#craft" className="text-arrow-link">
                      Read our craft &rarr;
                    </a>
                  </div>
                </div>

                <div className="hero-media-frame">
                  <div className="hero-media-entrance">
                    <img
                      src={HERO_TIE_DATA_URI}
                      alt="Navy silk tie in a signature gift box."
                      width="800"
                      height="1000"
                      loading="eager"
                      fetchPriority="high"
                      className="hero-img"
                    />
                  </div>
                </div>
              </div>
            </section>

            <section id="shop" className="home-container" aria-labelledby="collection-heading">
              <div className="collection-header">
                <h2 id="collection-heading" className="section-h2">
                  The Collection
                </h2>
                <a
                  href="#all-ties"
                  onClick={(e) => {
                    e.preventDefault();
                    setActivePage('shop');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="text-arrow-link"
                >
                  View all &rarr;
                </a>
              </div>

              <div className="ties-grid">
                {TIE_CARDS_DATA.map((tie, index) => {
                  const isAdded = Boolean(addedCardMap[tie.id]);
                  const isSaved = wishlistIds.includes(tie.id);
                  const animState = heartAnimMap[tie.id];

                  return (
                    <article
                      key={tie.id}
                      className="tie-card reveal-on-scroll js-reveal"
                      data-delay={index * 100}
                      style={{ transitionDelay: `${index * 100}ms` }}
                    >
                      <div className="tie-card-media-wrap">
                        <a
                          href="#product"
                          onClick={(e) => {
                            e.preventDefault();
                            openProductDetail(tie);
                          }}
                          className="tie-card-link"
                        >
                          <img
                            src={tie.svgUri}
                            alt={tie.alt}
                            width="600"
                            height="750"
                            loading="lazy"
                            className="tie-card-img"
                          />
                        </a>

                        <button
                          type="button"
                          aria-pressed={isSaved}
                          aria-label={
                            isSaved
                              ? `Remove ${tie.name} from wishlist`
                              : `Save ${tie.name} to wishlist`
                          }
                          onClick={() => handleToggleWishlist(tie.id, tie.name)}
                          className={`wishlist-heart-btn ${isSaved ? 'is-saved' : ''}`}
                        >
                          <span
                            aria-hidden="true"
                            className={`wishlist-burst-ring ${
                              animState === 'save' ? 'animating-save' : ''
                            }`}
                          />
                          <svg
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                            className={`wishlist-heart-svg ${
                              animState === 'save'
                                ? 'animating-save'
                                : animState === 'unsave'
                                ? 'animating-unsave'
                                : ''
                            }`}
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"
                            />
                          </svg>
                        </button>
                      </div>

                      <div className="tie-card-meta">
                        <h3 className="tie-card-title">{tie.name}</h3>
                        <span className="tie-card-price">{tie.priceFormatted}</span>
                      </div>
                      <button
                        type="button"
                        aria-label={tie.btnAria}
                        onClick={() => handleCardAddToCart(tie, 'Standard')}
                        className="tie-add-btn"
                      >
                        {isAdded ? 'Added \u2713' : 'Add to cart'}
                      </button>
                    </article>
                  );
                })}
              </div>
            </section>

            <section id="why-us" className="why-us-band" aria-labelledby="why-us-heading">
              <div className="why-us-inner">
                <h2
                  id="why-us-heading"
                  className="section-h2 reveal-on-scroll reveal-fast js-reveal"
                  data-delay="0"
                >
                  The details you can feel.
                </h2>

                <div className="pillars-grid">
                  <div className="pillar-item reveal-on-scroll js-reveal" data-delay="0">
                    <div className="pillar-icon" aria-hidden="true">
                      <svg
                        width="36"
                        height="36"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M12 2L4 7l8 5 8-5-8-5z" />
                        <path d="M4 12l8 5 8-5" />
                        <path d="M4 17l8 5 8-5" />
                      </svg>
                    </div>
                    <h3 className="pillar-title">Mulberry Silk</h3>
                    <p className="pillar-body">
                      Only Grade 6A silk from Como, Italy.
                      <br />
                      Woven for natural weight and a clean dimple.
                    </p>
                  </div>

                  <div className="pillar-item reveal-on-scroll js-reveal" data-delay="100">
                    <div className="pillar-icon" aria-hidden="true">
                      <svg
                        width="36"
                        height="36"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M20 7h-9" />
                        <path d="M14 17H5" />
                        <circle cx="17" cy="17" r="3" />
                        <circle cx="7" cy="7" r="3" />
                      </svg>
                    </div>
                    <h3 className="pillar-title">Hand-Rolled Edges</h3>
                    <p className="pillar-body">
                      Finished by hand, never machine-stitched.
                      <br />
                      Secured with a single silk slip-stitch thread.
                    </p>
                  </div>

                  <div className="pillar-item reveal-on-scroll js-reveal" data-delay="200">
                    <div className="pillar-icon" aria-hidden="true">
                      <svg
                        width="36"
                        height="36"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                        <path d="M9 12l2 2 4-4" />
                      </svg>
                    </div>
                    <h3 className="pillar-title">Lifetime Stitching</h3>
                    <p className="pillar-body">
                      Every tie backed by a lifetime repair promise.
                      <br />
                      Returned to our atelier, restored free of charge.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            <section id="craft" className="home-container" aria-labelledby="craft-heading">
              <div className="craft-grid">
                <div className="craft-image-wrap craft-image-reveal js-reveal" data-delay="0">
                  <img
                    src={CRAFT_IMAGE_DATA_URI}
                    alt="Master tailor hand-rolling the edges of a luxury silk tie in Como, Italy."
                    width="600"
                    height="800"
                    loading="lazy"
                    className="craft-img"
                  />
                </div>

                <div className="craft-copy reveal-on-scroll js-reveal" data-delay="200">
                  <h2 id="craft-heading" className="section-h2">
                    Four days to make. A lifetime to keep.
                  </h2>
                  <p className="craft-body">
                    Our luxury silk ties are hand-finished in Italy on a true 45-degree bias so they
                    hang straight and recover their form after every knot. Each blade receives
                    hand-rolled edges and a hidden bullion bar tack before resting forty-eight hours
                    in cedar presses.
                  </p>
                  <a
                    href="#craftsmanship"
                    onClick={(e) => {
                      e.preventDefault();
                      setActivePage('craftsmanship');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="text-arrow-link"
                  >
                    See how a tie is made &rarr;
                  </a>
                </div>
              </div>
            </section>

            <section
              className="home-container testimonials-section"
              aria-labelledby="testimonials-heading"
            >
              <h2
                id="testimonials-heading"
                className="section-h2 reveal-on-scroll reveal-fast js-reveal"
                data-delay="0"
              >
                Quiet confidence, worn daily.
              </h2>

              <div className="testimonials-grid">
                <blockquote className="testimonial-card reveal-on-scroll js-reveal" data-delay="0">
                  <p className="testimonial-quote">
                    &ldquo;The knot holds its architecture from chambers at eight until dinner at
                    ten, and unties without a single crease in the silk.&rdquo;
                  </p>
                  <footer className="testimonial-author">
                    Julian Vance &mdash; Barrister, London
                  </footer>
                </blockquote>

                <blockquote
                  className="testimonial-card reveal-on-scroll js-reveal"
                  data-delay="120"
                >
                  <p className="testimonial-quote">
                    &ldquo;You notice the weight the moment you lift it from the cedar box. Nothing
                    machine-made comes close to these hand-rolled edges.&rdquo;
                  </p>
                  <footer className="testimonial-author">
                    Matteo Conti &mdash; Architect, Milan
                  </footer>
                </blockquote>
              </div>
            </section>

            <section
              id="newsletter"
              className="newsletter-section"
              aria-labelledby="newsletter-heading"
            >
              <div className="newsletter-band reveal-on-scroll js-reveal" data-delay="0">
                <h2 id="newsletter-heading" className="section-h2">
                  Join the list.
                </h2>
                <p className="newsletter-sub">
                  Private invitations and early access to small-batch Como silk releases.
                </p>

                <form className="newsletter-form" noValidate onSubmit={handleNewsletterSubmit}>
                  <label htmlFor="newsletter-email" className="sr-only">
                    Email address
                  </label>
                  <input
                    ref={newsletterInputRef}
                    id="newsletter-email"
                    type="email"
                    value={emailValue}
                    disabled={newsletterSubscribed}
                    onChange={(e) => {
                      setEmailValue(e.target.value);
                      e.target.setCustomValidity('');
                    }}
                    aria-describedby="newsletter-microcopy"
                    placeholder="Your email address"
                    required
                    className={`newsletter-input ${newsletterErrorFlash ? 'is-error' : ''}`}
                  />
                  <button type="submit" disabled={newsletterSubscribed} className="newsletter-btn">
                    <span className="newsletter-btn-label">
                      {newsletterSubscribed ? 'Subscribed \u2713' : 'Subscribe'}
                    </span>
                  </button>
                </form>

                <p id="newsletter-microcopy" className="newsletter-micro">
                  No more than one email a month. Unsubscribe anytime.
                </p>

                <div
                  role="status"
                  aria-live="polite"
                  className={`newsletter-status ${newsletterStatusMsg ? 'is-shown' : ''}`}
                >
                  {newsletterStatusMsg}
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      {/* ====================================================================
          6. FOOTER (ivory background, dark text #0f0f10)
          ==================================================================== */}
      <footer className="bg-[#f6f1e7] text-[#0f0f10] border-t border-black/10 pt-16 pb-10 px-6 md:px-10">
        <div className="max-w-[1200px] mx-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 pb-12 border-b border-black/10">
            <div>
              <div
                style={{ fontFamily: 'var(--font-serif)' }}
                className="text-xl font-semibold tracking-[0.16em] text-[#0f0f10] mb-3"
              >
                MAISON TIE
              </div>
              <p className="text-sm text-[#0f0f10]/85 leading-relaxed">
                Hand-cut, seven-fold silk neckwear woven in Como.
                <br />
                Crafted for quiet permanence and unhurried elegance.
              </p>
            </div>

            <div>
              <h2
                style={{ fontFamily: 'var(--font-serif)' }}
                className="text-lg font-semibold tracking-wide text-[#0f0f10] mb-4"
              >
                Shop
              </h2>
              <ul className="space-y-2.5">
                <li>
                  <a
                    href="#all-ties"
                    onClick={(e) => {
                      e.preventDefault();
                      setActivePage('shop');
                      clearAllFilters();
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="nav-link"
                  >
                    All Ties
                  </a>
                </li>
                <li>
                  <a
                    href="#new-arrivals"
                    onClick={(e) => {
                      e.preventDefault();
                      setActivePage('shop');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="nav-link"
                  >
                    New Arrivals
                  </a>
                </li>
                <li>
                  <a
                    href="#gift-cards"
                    onClick={(e) => {
                      e.preventDefault();
                      setActivePage('shop');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="nav-link"
                  >
                    Gift Cards
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h2
                style={{ fontFamily: 'var(--font-serif)' }}
                className="text-lg font-semibold tracking-wide text-[#0f0f10] mb-4"
              >
                Help
              </h2>
              <ul className="space-y-2.5">
                <li>
                  <a href="#shipping" className="nav-link">
                    Shipping
                  </a>
                </li>
                <li>
                  <a href="#returns" className="nav-link">
                    Returns
                  </a>
                </li>
                <li>
                  <a href="#contact" className="nav-link">
                    Contact
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h2
                style={{ fontFamily: 'var(--font-serif)' }}
                className="text-lg font-semibold tracking-wide text-[#0f0f10] mb-4"
              >
                Legal
              </h2>
              <ul className="space-y-2.5">
                <li>
                  <a
                    href="#privacy"
                    id="privacy"
                    onClick={(e) => {
                      e.preventDefault();
                      setActivePage('privacy');
                      window.scrollTo({ top: 0 });
                    }}
                    className="nav-link"
                  >
                    Privacy Policy
                  </a>
                </li>
                <li>
                  <a href="#terms" className="nav-link">
                    Terms
                  </a>
                </li>
                <li>
                  <a href="#accessibility" className="nav-link">
                    Accessibility Statement
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#0f0f10]">
            <div className="font-medium tracking-wide">🔒 Secure checkout — SSL encrypted</div>
            <div className="text-[#0f0f10]/80">© 2025 Maison Tie. All rights reserved.</div>
            <div className="flex items-center gap-6">
              <a
                href="https://instagram.com"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                className="nav-link inline-flex items-center gap-1.5"
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                  <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                  <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                </svg>
                <span>Instagram</span>
              </a>

              <a
                href="https://pinterest.com"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Pinterest"
                className="nav-link inline-flex items-center gap-1.5"
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="10" />
                  <path d="M8 20l4-9" />
                  <path d="M10.7 14c.437 1.263 1.43 2 2.55 2 2.071 0 3.75-1.554 3.75-4a5 5 0 1 0-9.7 1.7" />
                </svg>
                <span>Pinterest</span>
              </a>
            </div>
          </div>
        </div>
      </footer>

      {/* ====================================================================
          7. COOKIE BANNER (fixed bottom, appears once)
          ==================================================================== */}
      {cookieState !== 'unmounted' && (
        <div
          role="region"
          aria-label="Cookie notice"
          className={`cookie-banner ${
            cookieState === 'visible' ? 'visible' : cookieState === 'hiding' ? 'hiding' : ''
          }`}
        >
          <div className="max-w-[1200px] mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <p className="text-sm text-[#f6f1e7]">We use cookies to improve your experience.</p>
            <div className="flex items-center gap-5 shrink-0">
              <button
                type="button"
                onClick={handleAcceptCookies}
                className="px-5 py-2 bg-[#b8965a] text-white text-xs font-semibold tracking-wider uppercase cursor-pointer"
              >
                Accept
              </button>
              <a
                href="#privacy"
                onClick={(e) => {
                  e.preventDefault();
                  setActivePage('privacy');
                  window.scrollTo({ top: 0 });
                }}
                className="text-xs text-[#f6f1e7] underline underline-offset-4"
              >
                Learn more
              </a>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          8. CART DRAWER (slide-in from right, rendered once before </body>)
          ==================================================================== */}
      <div
        className={`cart-drawer ${cartDrawerAnimClass}`}
        id="cart-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-title"
        hidden={cartDrawerHidden}
      >
        <div
          className="cart-backdrop"
          data-cart-close
          onClick={() => window.closeCartDrawer()}
        />
        <aside ref={cartPanelRef} className="cart-panel">
          <header className="cart-panel-header">
            <h2 id="cart-title">
              Your Cart{' '}
              <span className="cart-count-inline">
                {cartCount > 0 ? `(${cartCount})` : ''}
              </span>
            </h2>
            <button
              ref={cartCloseBtnRef}
              type="button"
              className="cart-close"
              aria-label="Close cart"
              data-cart-close
              onClick={() => window.closeCartDrawer()}
            >
              ×
            </button>
          </header>

          <div className="cart-body" id="cart-items" aria-live="polite">
            <span className="sr-only">{cartLiveMsg}</span>
            {cartItems.length === 0 ? (
              <div className="cart-empty">
                <p>Your cart is empty.</p>
                <a
                  href="#shop"
                  data-cart-close
                  onClick={(e) => {
                    e.preventDefault();
                    window.closeCartDrawer();
                    setActivePage('shop');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="cart-empty-link"
                >
                  Browse the Collection
                </a>
              </div>
            ) : (
              cartItems.map((item) => {
                const itemKey = `${item.id}::${item.length}`;
                const isRemoving = Boolean(removingItemKeys[itemKey]);
                const isQtyFading = fadingQtyKey === itemKey;

                return (
                  <div
                    key={itemKey}
                    data-key={itemKey}
                    className={`cart-item-collapse ${isRemoving ? 'is-removing' : ''}`}
                    onTransitionEnd={(e) => {
                      if (e.target !== e.currentTarget || !isRemoving) return;
                      finalizeRemoveFromCart(item.id, item.length);
                    }}
                  >
                    <div className="cart-item-inner">
                      <article
                        className="cart-item"
                        data-id={item.id}
                        data-length={item.length}
                      >
                        <img
                          src={item.image}
                          alt={`${item.name} — ${item.length} length`}
                          width="80"
                          height="100"
                        />
                        <div className="cart-item-info">
                          <p className="cart-item-name">{item.name}</p>
                          <p className="cart-item-meta">Length: {item.length}</p>
                          <div className="cart-item-qty">
                            <button
                              type="button"
                              aria-label={`Decrease quantity for ${item.name}`}
                              data-qty="-1"
                              onClick={() =>
                                window.updateQty(item.id, item.length, item.qty - 1)
                              }
                            >
                              −
                            </button>
                            <span
                              aria-live="polite"
                              className={isQtyFading ? 'is-fading' : ''}
                            >
                              {item.qty}
                            </span>
                            <button
                              type="button"
                              aria-label={`Increase quantity for ${item.name}`}
                              data-qty="+1"
                              onClick={() =>
                                window.updateQty(item.id, item.length, item.qty + 1)
                              }
                            >
                              +
                            </button>
                          </div>
                        </div>
                        <div className="cart-item-right">
                          <p className="cart-item-price">${item.price * item.qty}</p>
                          <button
                            type="button"
                            className="cart-item-remove"
                            aria-label={`Remove ${item.name}`}
                            onClick={() => window.removeFromCart(item.id, item.length)}
                          >
                            Remove
                          </button>
                        </div>
                      </article>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <footer
            className="cart-footer"
            id="cart-footer"
            hidden={cartItems.length === 0}
          >
            <div className="cart-subtotal">
              <span>Subtotal</span>
              <span
                id="cart-subtotal"
                className={subtotalFading ? 'is-fading' : ''}
              >
                ${cartSubtotal}
              </span>
            </div>
            <p className="cart-shipping-note">
              Shipping &amp; taxes calculated at checkout.
            </p>
            <a
              href="#checkout"
              onClick={(e) => {
                e.preventDefault();
                window.closeCartDrawer();
                setChkConfirmed(false);
                setChkSubmitState('idle');
                setCheckoutStep(1);
                setActivePage('checkout');
                window.scrollTo({ top: 0 });
              }}
              className="primary cart-checkout-btn"
            >
              Checkout
            </a>
            <button
              type="button"
              className="cart-continue"
              data-cart-close
              onClick={() => window.closeCartDrawer()}
            >
              Continue shopping
            </button>
          </footer>
        </aside>
      </div>
    </div>
  );
}
