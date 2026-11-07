// Google Analytics 4 (GA4) Integration for LoveTee
// Handles SPA Page View tracking, user behavior analytics, and GA4 Enhanced Ecommerce events.

export const GA_MEASUREMENT_ID =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GA_MEASUREMENT_ID) || 'G-LOVETEE2026';

/** Initialize Google Analytics (gtag.js) script dynamically if not already present */
export function initGA(measurementId = GA_MEASUREMENT_ID) {
  if (typeof window === 'undefined') return;

  // Initialize dataLayer
  window.dataLayer = window.dataLayer || [];
  if (!window.gtag) {
    window.gtag = function gtag() {
      window.dataLayer.push(arguments);
    };
  }

  // Check if script already loaded
  const existingScript = document.getElementById('ga-gtag-script');
  if (!existingScript && measurementId) {
    const script = document.createElement('script');
    script.id = 'ga-gtag-script';
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`;
    document.head.appendChild(script);

    window.gtag('js', new Date());
    window.gtag('config', measurementId, {
      send_page_view: false, // Handled manually by SPA router
      cookie_flags: 'SameSite=None;Secure',
    });
  }
}

/** Track SPA Page View */
export function trackPageView(path, title) {
  if (typeof window === 'undefined' || !window.gtag) return;

  const pagePath = path || window.location.pathname + window.location.search;
  const pageTitle = title || document.title || 'LoveTee';

  window.gtag('event', 'page_view', {
    page_title: pageTitle,
    page_location: window.location.href,
    page_path: pagePath,
    send_to: GA_MEASUREMENT_ID,
  });

  if (import.meta.env?.DEV) {
    // Helpful log during local development
    console.debug('[GA4] Page View:', pagePath, `(${pageTitle})`);
  }
}

/** Track Custom Event */
export function trackEvent(action, params = {}) {
  if (typeof window === 'undefined' || !window.gtag) return;

  window.gtag('event', action, {
    ...params,
    send_to: GA_MEASUREMENT_ID,
  });

  if (import.meta.env?.DEV) {
    console.debug('[GA4] Event:', action, params);
  }
}

// ---------------------------------------------------------------------------
// Standard GA4 E-commerce & User Behavior Events
// ---------------------------------------------------------------------------

/** Track Product View */
export function trackViewItem(product) {
  if (!product) return;
  trackEvent('view_item', {
    currency: 'VND',
    value: Number(product.price) || 0,
    items: [
      {
        item_id: String(product.productId || product.id),
        item_name: product.name || product.title,
        item_category: product.categoryName || 'Áo đôi',
        price: Number(product.price) || 0,
        quantity: 1,
      },
    ],
  });
}

/** Track Add To Cart */
export function trackAddToCart(product, quantity = 1, options = {}) {
  if (!product) return;
  trackEvent('add_to_cart', {
    currency: 'VND',
    value: (Number(product.price) || 0) * quantity,
    items: [
      {
        item_id: String(product.productId || product.id),
        item_name: product.name || product.title,
        item_category: product.categoryName || 'Áo đôi',
        item_variant: [options.color, options.size].filter(Boolean).join(' / ') || undefined,
        price: Number(product.price) || 0,
        quantity,
      },
    ],
  });
}

/** Track Remove From Cart */
export function trackRemoveFromCart(product, quantity = 1) {
  if (!product) return;
  trackEvent('remove_from_cart', {
    currency: 'VND',
    value: (Number(product.price) || 0) * quantity,
    items: [
      {
        item_id: String(product.productId || product.id),
        item_name: product.name || product.title,
        quantity,
      },
    ],
  });
}

/** Track Voucher / Promotion Applied */
export function trackApplyVoucher(voucherCode, discountAmount) {
  trackEvent('apply_promotion', {
    coupon: voucherCode,
    discount: Number(discountAmount) || 0,
    currency: 'VND',
  });
}

/** Track Begin Checkout */
export function trackBeginCheckout(cartItems = [], totalPrice = 0, coupon = null) {
  trackEvent('begin_checkout', {
    currency: 'VND',
    value: Number(totalPrice) || 0,
    coupon: coupon || undefined,
    items: cartItems.map((item) => ({
      item_id: String(item.productId || item.id),
      item_name: item.name || item.productName,
      price: Number(item.price) || 0,
      quantity: Number(item.quantity) || 1,
    })),
  });
}

/** Track Completed Purchase */
export function trackPurchase(orderId, totalPrice = 0, items = [], coupon = null) {
  trackEvent('purchase', {
    transaction_id: String(orderId),
    value: Number(totalPrice) || 0,
    currency: 'VND',
    coupon: coupon || undefined,
    items: items.map((item) => ({
      item_id: String(item.productId || item.id),
      item_name: item.name || item.productName,
      price: Number(item.price) || 0,
      quantity: Number(item.quantity) || 1,
    })),
  });
}

/** Track Authentication (Login / Sign Up) */
export function trackAuth(method = 'email', isSignUp = false) {
  trackEvent(isSignUp ? 'sign_up' : 'login', { method });
}

/** Track Love Day / Couple Milestone Achieved */
export function trackLoveMilestone(milestoneName, days) {
  trackEvent('love_milestone_claim', {
    milestone_name: milestoneName,
    love_days: days,
  });
}

export default {
  initGA,
  trackPageView,
  trackEvent,
  trackViewItem,
  trackAddToCart,
  trackRemoveFromCart,
  trackApplyVoucher,
  trackBeginCheckout,
  trackPurchase,
  trackAuth,
  trackLoveMilestone,
};
