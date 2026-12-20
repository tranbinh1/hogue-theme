class CartCounter extends HTMLElement {
  cartUpdateUnsubscriber = undefined;
  updateController = undefined;
  browserNavigationHandler = () => this.updateCounter();
  pageShowHandler = (event) => {
    if (event.persisted) this.updateCounter();
  };

  connectedCallback() {
    this.cartUpdateUnsubscriber = subscribe(PUB_SUB_EVENTS.cartUpdate, (data) => {
      if (data.source === this) return;
      if (typeof data.cartData?.item_count !== 'undefined') {
        this.renderCounter(data.cartData);
      } else {
        this.updateCounter();
      }
    });
    window.addEventListener('popstate', this.browserNavigationHandler);
    window.addEventListener('pageshow', this.pageShowHandler);
  }

  disconnectedCallback() {
    if (this.cartUpdateUnsubscriber) this.cartUpdateUnsubscriber();
    this.updateController?.abort();
    window.removeEventListener('popstate', this.browserNavigationHandler);
    window.removeEventListener('pageshow', this.pageShowHandler);
  }

  async updateCounter() {
    this.updateController?.abort();
    this.updateController = new AbortController();
    try {
      const response = await fetch(`${routes.cart_url}.json`, { signal: this.updateController.signal });
      if (!response.ok) throw new Error(`Cart request failed: ${response.status}`);
      this.renderCounter(await response.json());
    } catch (error) {
      if (error.name !== 'AbortError') console.error(error);
    }
  }

  renderCounter(cart) {
    const counter = this.firstElementChild;
    if (!counter || typeof cart?.item_count === 'undefined') return;
    const cartCountFormat = this.dataset.format;
    counter.textContent = cartCountFormat
      ? cartCountFormat.replace('[count]', cart.item_count)
      : cart.item_count;
    this.updateCurrentItems(cart);
  }

  updateCurrentItems(cart){
    let currentItems = window.cartCurrentItems || [];
    if (cart.items?.length) {
      currentItems = [...new Set(cart.items.map(item => item.id))];
    } else if (cart.id) {
      currentItems = currentItems.includes(cart.id)
        ? currentItems
        : [...currentItems, cart.id];
    } else {
      currentItems = [];
    }
    window.cartCurrentItems = currentItems;
  }
}

if (!customElements.get('cart-counter')) {
  customElements.define('cart-counter', CartCounter);
}

class CartItems extends HTMLElement {
  constructor() {
    super();
    const debouncedOnChange = debounce((event) => this.onChange(event), ON_CHANGE_DEBOUNCE_TIMER);
    this.addEventListener('change', debouncedOnChange.bind(this));
  }

  cartUpdateUnsubscriber = undefined;
  refreshController = undefined;
  updateRequestId = 0;
  browserNavigationHandler = () => this.onCartUpdate();
  pageShowHandler = (event) => {
    if (event.persisted) this.onCartUpdate();
  };

  connectedCallback() {
    this.cartUpdateUnsubscriber = subscribe(PUB_SUB_EVENTS.cartUpdate, (data) => {
      if (data.source === this) return;
      const sectionHTML = data.cartData?.sections?.[this.dataset.section];
      if (sectionHTML) {
        this.enableLoading();
        this.renderSection(sectionHTML);
        document.body.dispatchEvent(new CustomEvent('cartRendered'));
        this.disableLoading();
      } else {
        this.onCartUpdate();
      }
    });
    window.addEventListener('popstate', this.browserNavigationHandler);
    window.addEventListener('pageshow', this.pageShowHandler);
  }

  disconnectedCallback() {
    if (this.cartUpdateUnsubscriber) this.cartUpdateUnsubscriber();
    this.refreshController?.abort();
    window.removeEventListener('popstate', this.browserNavigationHandler);
    window.removeEventListener('pageshow', this.pageShowHandler);
  }

  onChange(event) {
    this.updateQuantity(event.target.dataset.index, event.target.value, event.target.dataset.quantityVariantId);
  }

  async onCartUpdate() {
    this.refreshController?.abort();
    const controller = new AbortController();
    this.refreshController = controller;
    this.enableLoading();
    try {
      const response = await fetch(`${routes.cart_url}?section_id=${this.dataset.section}`, {
        signal: controller.signal,
        cache: 'no-store'
      });
      if (!response.ok) throw new Error(`Cart section request failed: ${response.status}`);
      this.renderSection(await response.text());
      document.body.dispatchEvent(new CustomEvent('cartRendered'));
    } catch (error) {
      if (error.name !== 'AbortError') this.updateErrors(error);
    } finally {
      if (this.refreshController === controller) {
        this.disableLoading();
        this.refreshController = undefined;
      }
    }
  }

  renderSection(responseText) {
    const html = new DOMParser().parseFromString(responseText, 'text/html');
    for (const selector of this.getSelectorsToRender(this.dataset.section)) {
      const destination = document.getElementById(selector);
      const section = html.getElementById(selector);
      if (destination && section) destination.replaceWith(section);
    }
    this.renderAttributes(html);
  }

  getSelectorsToRender(sectionId) {
    return [
      `CartItems-${sectionId}`,
      `CartTotals-${sectionId}`,
      `CartMessage-${sectionId}`,
      `CartLineItemStatus-${sectionId}`,
      `CartLiveRegionText-${sectionId}`,
      `CartCrossSell-${sectionId}`,
      `CartCrossSellSideDrawer-${sectionId}`
    ];
  }

  async updateQuantity(line, quantity, variantId) {
    const quantityElement = this.querySelector(`input[name="updates[]"][data-index="${line}"]`);
    const previousValue = quantityElement?.getAttribute('value');
    const requestId = ++this.updateRequestId;
    const body = {
      line,
      quantity,
      sections: [this.dataset.section],
      sections_url: window.location.pathname
    };

    this.enableLoading();
    try {
      const response = await fetch(routes.cart_change_url, {
        ...fetchConfig(),
        body: JSON.stringify(body)
      });
      const cartData = await response.json();
      if (!response.ok || cartData.errors) throw cartData.errors || new Error(`Cart update failed: ${response.status}`);
      if (requestId !== this.updateRequestId) return;

      const sectionHTML = cartData.sections?.[this.dataset.section];
      if (sectionHTML) {
        this.renderSection(sectionHTML);
        document.body.dispatchEvent(new CustomEvent('cartRendered'));
      } else {
        await this.onCartUpdate();
      }
      publish(PUB_SUB_EVENTS.cartUpdate, { source: this, cartData, variantId, type: 'update' });
    } catch (error) {
      if (requestId !== this.updateRequestId) return;
      if (quantityElement && previousValue !== undefined) quantityElement.value = previousValue;
      this.updateErrors(error);
    } finally {
      if (requestId === this.updateRequestId) this.disableLoading();
    }
  }

  updateErrors(errorMessage = window.cartStrings.error) {
    this.errorAlert = this.errorAlert || this.querySelector(`[id^="Alert-Error-"]`) || document.querySelector(`[id="Alert-Error"]`);
    if (!this.errorAlert) return;
    const message = typeof errorMessage === 'string' ? errorMessage : errorMessage?.message || window.cartStrings.error;
    this.errorAlert.show(message, { type: 'error', duration: ON_VISIBLE_DEBOUNCE_TIMER });
  }

  renderAttributes(html) {
    const selectors = [`Cart-${this.dataset.section}`];
    for (let selector of selectors) {
      const destination = document.getElementById(selector);
      const source = html.getElementById(selector);
      if (!destination || !source) continue;
      destination.classList.toggle('is-empty', source.classList.contains('is-empty'));
      destination.classList.toggle('has-more-items', source.classList.contains('has-more-items'));
      destination.setAttribute('data-cart-items', source.dataset.cartItems);
    }
  }

  enableLoading() {
    this.classList.add('is-loading');
    document.querySelectorAll(this.dataset.loadingOverlay).forEach((overlay) => overlay.enableLoading());
    document.activeElement?.blur();
  }

  disableLoading() {
    this.classList.remove('is-loading');
    document.querySelectorAll(this.dataset.loadingOverlay).forEach((overlay) => overlay.disableLoading());
  }
}

if (!customElements.get('cart-items')) {
  customElements.define('cart-items', CartItems);
}

class CartRemoveButton extends HTMLElement {
  constructor() {
    super();

    this.addEventListener('click', (event) => {
      event.preventDefault();
      const cartItems = this.closest('cart-items');
      cartItems?.updateQuantity(this.dataset.index, 0);
    });
  }
}

if (!customElements.get('cart-remove-button')) {
  customElements.define('cart-remove-button', CartRemoveButton);
}

if (!customElements.get('cart-note')) {
  customElements.define(
    'cart-note',
    class CartNote extends HTMLElement {
      constructor() {
        super();

        this.lastSavedValue = this.querySelector('[name="note"]')?.value;
        this.addEventListener('change', debounce((event) => this.updateNote(event), ON_CHANGE_DEBOUNCE_TIMER));
      }

      async updateNote(event) {
        const value = event.target.value;
        if (value === this.lastSavedValue) return;
        try {
          const response = await fetch(routes.cart_update_url, {
            ...fetchConfig(),
            body: JSON.stringify({ note: value })
          });
          if (!response.ok) throw new Error(`Cart note update failed: ${response.status}`);
          this.lastSavedValue = value;
        } catch (error) {
          console.error(error);
        }
      }
    }
  );
}

if (!customElements.get('cart-attribute')) {
  customElements.define(
    'cart-attribute',
    class CartAttribute extends HTMLElement {
      constructor() {
        super();

        this.addEventListener('change', debounce((event) => this.updateAttribute(event), ON_CHANGE_DEBOUNCE_TIMER));
      }

      async updateAttribute(event) {
        const attribute = this.dataset.attribute;
        if (!attribute) return;
        try {
          const response = await fetch(routes.cart_update_url, {
            ...fetchConfig(),
            body: JSON.stringify({ attributes: { [attribute]: event.target.value } })
          });
          if (!response.ok) throw new Error(`Cart attribute update failed: ${response.status}`);
        } catch (error) {
          console.error(error);
        }
      }
    }
  );
}

if (!customElements.get('cart-message')) {
  customElements.define(
    'cart-message',
    class CartMessage extends HTMLElement {
      constructor() {
        super();
      }

      connectedCallback() {
        this.calculator();
      }

      calculator() {
        let rate = Shopify.currency.rate || 1;
        this.price = parseFloat(this.dataset.price) * rate;
        this.total = parseFloat(this.dataset.total);
        this.symbol = this.dataset.symbol;
        this.firstText = this.dataset.firstText;
        this.secondText = this.dataset.secondText;
        this.thirdText = this.dataset.thirdText;
        let freeshipText, freeshipTextHTML, percent, freeshipClass = 'none';
        percent = ((this.total/this.price) * 100).toFixed(2);

        if(this.total == 0) {
          this.price = Shopify.formatMoney(this.price, window.shopMoney.money_format);
          freeshipText = this.firstText.replace('{{ price }}', this.price);
          freeshipTextHTML = this.firstText.replace('{{ price }}', `<strong>${this.price}</strong>`);
        } else if (this.price <= this.total) {
          freeshipText = this.secondText;
          freeshipTextHTML = this.secondText;
          freeshipClass = 'progress-free';
          percent = 100;
        } else {
          let extraPrice = Math.abs(this.total - this.price);
          extraPrice = Shopify.formatMoney(extraPrice, window.shopMoney.money_format);
          freeshipText = this.thirdText.replace('{{ price }}', extraPrice);
          freeshipTextHTML = this.thirdText.replace('{{ price }}', `<strong>${extraPrice}</strong>`);

          if(percent <= 30) {
            freeshipClass = 'progress-30';
          } else if(percent <= 60) {
            freeshipClass = 'progress-60';
          } else if(percent < 100) {
            freeshipClass = 'progress-99';
          }
        }
        
        this.querySelector('.message').innerHTML = freeshipTextHTML;
        this.querySelector('.progress')?.classList.add(freeshipClass);
        this.querySelector('.progress__bar')?.setAttribute('aria-label', freeshipText);
        this.querySelector('.progress__meter')?.style.setProperty('--percent', `${percent}%`);
      }
    }
  );
}

if (!customElements.get('cart-discount')) {
  customElements.define(
    'cart-discount',
    class CartDiscount extends HTMLElement {
      constructor() {
        super();
        this.form = this.querySelector('form');
        this.submitButton = this.querySelector('[type="submit"]');
        this.input = this.querySelector('input[name="discount"]');
        this.errorWrap = this.querySelector('.cart-discount__error');
        this.errorDiscountCode = this.querySelector('[ref="cartDiscountErrorDiscountCode"]');
        this.errorShipping = this.querySelector('[ref="cartDiscountErrorShipping"]');
        this.sectionId = this.dataset.sectionId || '';
        this.applyMode = (this.dataset.applyMode || 'redirect').toLowerCase();
        this._onSubmit = this._onSubmit.bind(this);
      }

      connectedCallback() {
        if (this.form) this.form.addEventListener('submit', this._onSubmit);
      }

      disconnectedCallback() {
        if (this.form) this.form.removeEventListener('submit', this._onSubmit);
      }

      hideErrors() {
        if (this.errorWrap) this.errorWrap.classList.add('hidden');
        if (this.errorDiscountCode) this.errorDiscountCode.classList.add('hidden');
        if (this.errorShipping) this.errorShipping.classList.add('hidden');
      }

      showErrors(type = 'discount') {
        if (this.errorWrap) this.errorWrap.classList.remove('hidden');
        if (type === 'shipping') {
          if (this.errorShipping) this.errorShipping.classList.remove('hidden');
          if (this.errorDiscountCode) this.errorDiscountCode.classList.add('hidden');
        } else {
          if (this.errorDiscountCode) this.errorDiscountCode.classList.remove('hidden');
          if (this.errorShipping) this.errorShipping.classList.add('hidden');
        }
      }

      handleButton(disabled = false) {
        if (!this.submitButton) return;
        this.submitButton.toggleAttribute('disabled', disabled);
        this.submitButton.setAttribute('aria-busy', String(disabled));
      }

      getExistingDiscounts() {
        const section = document.getElementById(`shopify-section-${this.sectionId}`);
        if (!section) return [];
        return [...section.querySelectorAll('[data-discount-code]')]
          .map((element) => (element.dataset.discountCode || '').trim())
          .filter(Boolean);
      }

      async saveDiscountToAttributes(code) {
        const existing = this.getExistingDiscounts();
        const next = [...new Set([...existing, code])];
        const body = {
          attributes: {
            discount: next.join(',') 
          },
        };
        
        if (this.sectionId) body.sections = [this.sectionId];
        const response = await fetch(`${routes.cart_update_url}.js`, {
          ...fetchConfig('json'),
          body: JSON.stringify(body)
        });
        if (!response.ok) throw new Error('cart_update_failed');
        return response.json();
      }

      renderSectionFromResult(data) {
        if (!data?.sections || !this.sectionId) return;
        const html = data.sections[this.sectionId];
        if (!html) return;
        const destination = new DOMParser().parseFromString(html, 'text/html').getElementById(`Cart-${this.sectionId}`);
        const source = document.getElementById(`Cart-${this.sectionId}`);
        if (destination && source) source.replaceWith(destination);
      }

      async _onSubmit(event) {
        event.preventDefault();
        this.hideErrors();

        const code = (this.input?.value || '').trim();
        if (!code) {
          this.showErrors('discount');
          return;
        }

        try {
          this.handleButton(true);
          const data = await this.saveDiscountToAttributes(code);
          this.renderSectionFromResult(data);
          if (this.applyMode === 'redirect') {
            const redirectTo = '/cart';
            window.location.href = `/discount/${encodeURIComponent(code)}?redirect=${encodeURIComponent(redirectTo)}`;
            return;
          }
          if (this.input) this.input.value = '';
          this.handleButton(false);
        } catch (err) {
          this.handleButton(false);
          this.showErrors('discount');
        }
      }
    }
  );
}

if (!customElements.get('cart-drawer')) {
  customElements.define(
    'cart-drawer',
    class CartDrawer extends SideDrawer {
      constructor() {
        super();
        this.moved = true;
      }

      get summaries() {
        return this._summaries = this._summaries || this.querySelectorAll('[id^="Details-"] summary')
      }
    
      open(triggeredBy) {
        super.open(triggeredBy);
        [...this.summaries].forEach((summary) => this.setSummaryAccessibility(summary));
      }
    
      close() {
        super.close();
        [...this.summaries].forEach((summary) => this.resetSummaryAccessibility(summary));
      }
    
      setSummaryAccessibility(summary) {
        if (summary.hasAttribute('role')) return;
        summary.setAttribute('role', 'button');
        summary.setAttribute('aria-expanded', 'false');
        if (summary.nextElementSibling?.id) summary.setAttribute('aria-controls', summary.nextElementSibling.id);
        summary.addEventListener('click', (event) => event.currentTarget.setAttribute('aria-expanded', !event.currentTarget.closest('details').hasAttribute('open')));
        summary.parentElement.addEventListener('keyup', onKeyUpEscape);
      }

      resetSummaryAccessibility(summary) {
        summary.parentElement.removeAttribute('open');
        summary.setAttribute('aria-expanded', false);
      }
    }
  );
}
