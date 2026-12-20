class CarouselAnalyticsTracker {
  constructor() {
    this.seenLists = new Set();
    this.observer = null;
    this.mutationObserver = null;
  }

  getListPayload(listId) {
    const script = [...document.querySelectorAll('script[data-tracking-list-id]')]
      .find(element => element.dataset.trackingListId === listId);
    if (!script) return null;

    try {
      const data = JSON.parse(script.textContent);
      if (!Array.isArray(data.items)) return null;

      if (window.HogueHunting?.active()) {
        const container = [...document.querySelectorAll('[data-tracking-list-id]')].find(element => element.tagName !== 'SCRIPT' && element.dataset.trackingListId === listId);
        const cards = new Map([...(container?.querySelectorAll('[data-hunting-product-id]') || [])].map(card => [card.dataset.huntingProductId, card.dataset]));
        data.items = data.items.filter(item => cards.has(String(item.id))).map(item => {
          const card = cards.get(String(item.id));
          return { ...item, sku: card.huntingSku, variant: card.huntingVariantTitle, price: Number(card.huntingPrice) };
        });
      }

      return {
        item_list_id: listId,
        item_list_name: data.list_name || listId,
        items: data.items
      };
    } catch (e) {
      console.warn(`Invalid JSON in carousel script for "${listId}"`, e);
      return null;
    }
  }

  publishViewItemList(payload) {
    if (window.Shopify && typeof window.Shopify?.analytics?.publish === 'function') {
      window.Shopify.analytics.publish('forix:item_list', payload);
    } else {
      console.warn('Shopify analytics not ready.');
    }
  }

  publishViewSearch(payload, { includeLegacySearch = false } = {}) {
    // console.log('Publishing view_search_results event with payload:', payload);
    if (window.Shopify && typeof window.Shopify?.analytics?.publish === 'function') {
      window.Shopify.analytics.publish('view_search_results', payload);
      if (includeLegacySearch) {
        window.Shopify.analytics.publish('search', payload);
      }
    } else {
      console.warn('Shopify analytics not ready.');
    }
  }

  observeCarousels() {
    this.observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        const listId = entry.target.dataset.trackingListId;
        if (!listId || this.seenLists.has(listId)) return;
        const payload = this.getListPayload(listId);
        if (payload) {
          this.publishViewItemList(payload);
          this.seenLists.add(listId);
        }
      });
    }, { threshold: 0 });

    this.observeExistingElements();
    this.startMutationObserver();
  }

  observeSearch() {
    const searchQuery = this.getQueryParam('_psq') || this.getQueryParam('q');
    const isSearchPage = window.location.pathname.includes('/search');
    if (isSearchPage) {
      const payload = { search_term: searchQuery || '' };
      this.publishViewSearch(payload);
    } else if (searchQuery) {
      const payload = { search_term: searchQuery };
      this.publishViewSearch(payload, { includeLegacySearch: true });
    }
  }

  observeExistingElements() {
    document.querySelectorAll('div[data-tracking-list-id]').forEach(element => this.observer.observe(element));
  }

  startMutationObserver() {
    this.mutationObserver = new MutationObserver((mutations) => {
      mutations.forEach(mutation => {
        mutation.addedNodes.forEach(node => {
          if (node.nodeType === Node.ELEMENT_NODE) {
            if (node.matches && node.matches('div[data-tracking-list-id]')) this.observeElement(node);
            const childrenWithTracking = node.querySelectorAll && node.querySelectorAll('div[data-tracking-list-id]');
            if (childrenWithTracking) childrenWithTracking.forEach(child => this.observeElement(child));
          }
        });
      });
    });

    this.mutationObserver.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  observeElement(element) {
    const listId = element.dataset.trackingListId;
    if (listId && !this.seenLists.has(listId)) this.observer.observe(element);
  }

  getQueryParam(param) {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get(param);
  }

  init() {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        this.observeSearch();
        this.observeCarousels();
      });
    } else {
      this.observeSearch();
      this.observeCarousels();
    }
  }

  destroy() {
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
    if (this.mutationObserver) {
      this.mutationObserver.disconnect();
      this.mutationObserver = null;
    }
    this.seenLists.clear();
  }
}

const carouselTracker = new CarouselAnalyticsTracker();
carouselTracker.init();