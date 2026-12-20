(() => {
  if (window.__productRatingReviewsScrollInitialized) return;
  window.__productRatingReviewsScrollInitialized = true;

  const ratingSelector = '.product-rating-spr';
  const reviewsSelector = '#judgeme_product_reviews';

  function getScrollOffset() {
    const productSticky = document.querySelector('.product-sticky.product-sticky--top');
    const header = document.querySelector('.section-header.shopify-section-header-sticky:not(.shopify-section-header-hidden)');
    const rootStyles = getComputedStyle(document.documentElement);
    const bodyStyles = getComputedStyle(document.body);
    const headerHeight = parseFloat(rootStyles.getPropertyValue('--header-height')) || header?.offsetHeight || 0;
    const productStickyHeight = parseFloat(bodyStyles.getPropertyValue('--product-sticky-height')) || productSticky?.offsetHeight || 0;
    const spacing = 16;

    return headerHeight + productStickyHeight + spacing;
  }

  function setSummaryExpanded(details) {
    details?.querySelector('summary')?.setAttribute('aria-expanded', 'true');
  }

  function openDisclosure(disclosure) {
    if (!disclosure || typeof disclosure.openDetails !== 'function') return false;

    disclosure.openDetails();
    setSummaryExpanded(disclosure.querySelector('details'));
    return true;
  }

  function openDetails(details) {
    if (!details) return;

    if (openDisclosure(details.closest('details-disclosure'))) return;

    details.setAttribute('open', '');
    setSummaryExpanded(details);
  }

  function openContainingDetails(target) {
    const detailsElements = [];
    let current = target.parentElement;

    while (current) {
      const details = current.closest('details');
      if (!details) break;

      detailsElements.push(details);
      current = details.parentElement;
    }

    detailsElements.reverse().forEach(openDetails);
    openDisclosure(target.closest('details-disclosure'));
  }

  function getScrollTarget(target) {
    let details = target.closest('details');
    let outermostDetails = details;

    while (details) {
      const parentDetails = details.parentElement?.closest('details');
      if (!parentDetails) break;

      outermostDetails = parentDetails;
      details = parentDetails;
    }

    return outermostDetails?.querySelector(':scope > summary') || target;
  }

  function scrollToReviews() {
    const target = document.querySelector(reviewsSelector);
    if (!target) return;

    openContainingDetails(target);
    const scrollTarget = getScrollTarget(target);

    requestAnimationFrame(() => {
      window.scrollTo({
        top: scrollTarget.getBoundingClientRect().top + window.scrollY - getScrollOffset(),
        behavior: 'smooth',
      });
    });
  }

  function getRatingTrigger(event) {
    return event.target instanceof Element ? event.target.closest(ratingSelector) : null;
  }

  document.addEventListener('click', (event) => {
    if (!getRatingTrigger(event)) return;
    scrollToReviews();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    if (!getRatingTrigger(event)) return;

    event.preventDefault();
    scrollToReviews();
  });
})();

if (!customElements.get('product-info')) {
  customElements.define(
    'product-info',
    class ProductInfo extends HTMLElement {
      constructor() {
        super();
        this.input = this.querySelector('.quantity__input');
        this.currentVariant = this.querySelector('.product-variant-id');
      }

      cartUpdateUnsubscriber = undefined;
      variantChangeUnsubscriber = undefined;

      connectedCallback() {
        if (!this.input) return;
        this.quantityForm = this.querySelector('.product-form__quantity');
        if (!this.quantityForm) return;
        this.setQuantityBoundries();
        if (!this.dataset.originalSection) this.cartUpdateUnsubscriber = subscribe(PUB_SUB_EVENTS.cartUpdate, this.fetchQuantityRules.bind(this));
        this.variantChangeUnsubscriber = subscribe(PUB_SUB_EVENTS.variantChange, (event) => {
          const sectionId = this.dataset.originalSection ? this.dataset.originalSection : this.dataset.section;
          if (event.data.sectionId !== sectionId) return;
          this.updateQuantityRules(event.data.sectionId, event.data.html);
          this.setQuantityBoundries();
        });
      }

      disconnectedCallback() {
        if (this.cartUpdateUnsubscriber) this.cartUpdateUnsubscriber();
        if (this.variantChangeUnsubscriber) this.variantChangeUnsubscriber();
      }

      setQuantityBoundries() {
        const data = {
          cartQuantity: this.input.dataset.cartQuantity ? parseInt(this.input.dataset.cartQuantity) : 0,
          min: this.input.dataset.min ? parseInt(this.input.dataset.min) : 1,
          max: this.input.dataset.max ? parseInt(this.input.dataset.max) : null,
          step: this.input.step ? parseInt(this.input.step) : 1,
        };

        let min = data.min;
        const max = data.max === null ? data.max : data.max - data.cartQuantity;
        if (max !== null) min = Math.min(min, max);
        if (data.cartQuantity >= data.min) min = Math.min(min, data.step);

        this.input.min = min;
        this.input.max = max;
        this.input.value = min;
        publish(PUB_SUB_EVENTS.quantityUpdate, undefined);
      }

      fetchQuantityRules() {
        if (!this.currentVariant || !this.currentVariant.value) return;
        fetch(`${this.dataset.url}?variant=${this.currentVariant.value}&section_id=${this.dataset.section}`)
          .then((response) => {
            return response.text();
          })
          .then((responseText) => {
            const html = new DOMParser().parseFromString(responseText, 'text/html');
            this.updateQuantityRules(this.dataset.section, html);
            this.setQuantityBoundries();
          })
          .catch((e) => {
            console.error(e);
          })
          .finally(() => {});
      }

      updateQuantityRules(sectionId, html) {
        const quantityFormUpdated = html.getElementById(`Quantity-Form-${sectionId}`);
        const selectors = ['.quantity__input', '.quantity__label'];
        const messageSelectors = [
          `Quantity-Message-${sectionId}`,
          `Quantity-Message-${sectionId}-duplicate`
        ]

        for (let selector of selectors) {
          const current = this.quantityForm.querySelector(selector);
          const updated = quantityFormUpdated.querySelector(selector);
          if (!current || !updated) continue;
          if (selector === '.quantity__input') {
            const attributes = ['data-cart-quantity', 'data-min', 'data-max', 'step'];
            for (let attribute of attributes) {
              const valueUpdated = updated.getAttribute(attribute);
              if (valueUpdated !== null) current.setAttribute(attribute, valueUpdated);
            }
          } else {
            current.innerHTML = updated.innerHTML;
          }
        }

        for (let selector of messageSelectors) {
          const current = document.getElementById(selector);
          const updated = html.getElementById(selector);
          if (!current || !updated) continue;
          current.innerHTML = updated.innerHTML;
          current.toggleAttribute('hidden', updated.hasAttribute('hidden'));
        }
      }
    }
  );
}

if (!customElements.get('product-media')) {
  customElements.define(
    'product-media',
    class ProductMedia extends HTMLElement {
      constructor() {
        super();
        this.mainLayout = this.querySelector('[id^="GalleryViewer-"]');
        this.isShowMore = this.dataset.visibleCount ? true : false;
        this.loadMoreButton = this.querySelector('button.more-media');
        this.loadLessButton = this.querySelector('button.less-media');
      }

      get mediaItems() {
        return this._mediaItems = this._mediaItems || this.querySelectorAll('.product-main-image .product__media-item')
      }

      get itemToShow() {
        return this._itemToShow = this._itemToShow || parseInt(this.dataset.visibleCount)
      }

      get visibleCount() {
        return this._visibleCount = this._visibleCount || parseInt(this.dataset.visibleCount)
      }

      get breakpoint() {
        return this.dataset.breakpoint
      }

      get galleryLayout() {
        return this.dataset.galleryLayout
      }

      get thumbnailLayout() {
        return this.dataset.thumbnailLayout
      }

      connectedCallback() {
        queueMicrotask(() => {
          const gallery = this.querySelector('[data-variant-sku]');
          if (gallery) this.filterVariantMedia({
            sku: gallery.dataset.variantSku,
            featured_media: { id: gallery.dataset.variantMediaId }
          });
        });
        const debouncedOnChange = debounce(() => this.setMediaMaxHeight(), ON_CHANGE_DEBOUNCE_TIMER);
        debouncedOnChange();
        window.addEventListener('resize', debouncedOnChange.bind(this));
        if (this.isShowMore) {
          this._visibleCount = parseInt(this.dataset.visibleCount);
          if (window.matchMedia(convertBreakpoint(this.breakpoint)).matches) {
            this.updateMediaVisibility(this.visibleCount);
          }
          this.loadMoreButton?.addEventListener('click', this.loadMoreMedia.bind(this));
          this.loadLessButton?.addEventListener('click', this.loadLessMedia.bind(this));
        }
      }

      setMediaMaxHeight() {
        if (this.thumbnailLayout == 'none' || this.thumbnailLayout == 'bottom') return;
        if (window.matchMedia(convertBreakpoint(this.breakpoint)).matches && this.mainLayout) this.style.setProperty('--media-max-height', `${this.mainLayout.offsetHeight}px`);
      }

      loadMoreMedia(event) {
        event.preventDefault();
        event.stopPropagation();
        this._visibleCount = Math.min(this.visibleCount + this.itemToShow, this.mediaItems.length);
        this.updateMediaVisibility(this._visibleCount);
        const targetScrollItem = this.mediaItems[this._visibleCount];
        if (targetScrollItem) targetScrollItem.scrollIntoView({ block: 'start' });
      }

      loadLessMedia(event) {
        event.preventDefault();
        event.stopPropagation();
        let itemToShow = this.itemToShow;
        const remainder = this.visibleCount % itemToShow;
        if (remainder === 1 || remainder === 2) {
          const reduceBy = (itemToShow === 3 && remainder === 1) || (itemToShow === 4 && remainder === 2) ? 2 : 1;
          itemToShow -= reduceBy;
        }
        this._visibleCount = Math.max(this.visibleCount - itemToShow, itemToShow);
        this.updateMediaVisibility(this._visibleCount);
        const targetScrollItem = this.mediaItems[this._visibleCount - 1];
        if (targetScrollItem) targetScrollItem.scrollIntoView({ block: 'start' });
      }

      updateMediaVisibility(visibleCount) {
        [...this.mediaItems].forEach((item, index) => {
          item.style.display = index < visibleCount ? 'block' : 'none';
        });
        this.loadMoreButton.classList.toggle('hidden', visibleCount >= this.mediaItems.length);
        this.loadLessButton.classList.toggle('hidden', visibleCount <= this.itemToShow);
      }

      filterVariantMedia(variant) {
        if (this.closest('quick-add-modal')) return;
        const gallery = this.querySelector('[id^="MediaGallery-"]');
        const main = this.querySelector('[id^="GalleryViewer-"]');
        if (!gallery || !main || gallery.dataset.variantMediaFilterEnabled === 'false') return;
        this.mainLayout = main;
        const thumbnails = this.querySelector('[id^="GalleryThumbnails-"]');
        if (!this._galleryMedia) {
          this._mediaStorage = gallery.querySelector('[data-media-storage]');
          if (!this._mediaStorage) {
            this._mediaStorage = document.createElement('div');
            this._mediaStorage.hidden = true;
            this._mediaStorage.setAttribute('data-media-storage', '');
            gallery.append(this._mediaStorage);
          }
          this._galleryMedia = [main, thumbnails].filter(Boolean).map((slider) => {
            const origin = slider === main ? 'main' : 'thumbnail';
            const items = [
              ...slider.querySelectorAll('.product__media-item'),
              ...this._mediaStorage.querySelectorAll(`[data-media-gallery="${origin}"]`)
            ];
            items.sort((a, b) => Number(a.dataset.mediaOrder || 0) - Number(b.dataset.mediaOrder || 0));
            return { slider, wrapper: slider.querySelector('.swiper-wrapper'), items };
          });
          this._mediaSignature = [...main.querySelectorAll('.product__media-item')].map((item) => item.dataset.mediaKey).join(',');
        }
        const sku = (variant.sku || '').trim().toLowerCase();
        const featuredId = String(variant.featured_media?.id || '');
        const items = this._galleryMedia[0].items;
        const hasGroup = Boolean(sku) && items.some((item) => item.dataset.type === 'image' && item.dataset.filter?.toLowerCase() === sku);
        const variantImageIds = new Set(JSON.parse(gallery.dataset.variantImageIds || '[]').map(String));
        const visibleItems = items.filter((item) => {
          // Only images belong to SKU groups; all other media are shared.
          if (item.dataset.type !== 'image') return true;
          if (hasGroup) return item.dataset.filter?.toLowerCase() === sku;
          return gallery.dataset.hideVariants !== 'true' || !featuredId ||
            item.dataset.mediaKey === featuredId || !variantImageIds.has(item.dataset.mediaKey);
        });
        const cover = visibleItems.find((item) => item.dataset.mediaKey === featuredId) ||
          (hasGroup ? visibleItems.find((item) => item.dataset.type === 'image') : visibleItems[0]);
        const orderedItems = cover ? [cover, ...visibleItems.filter((item) => item !== cover)] : visibleItems;
        const visibleIds = orderedItems.map((item) => item.dataset.mediaKey);
        const visibleIdSet = new Set(visibleIds);
        const signature = visibleIds.join(',');
        gallery.dataset.groupedVariantMedia = String(hasGroup);
        gallery.dataset.variantSku = variant.sku || '';
        gallery.dataset.variantMediaId = featuredId;
        if (this._mediaSignature === signature) return;
        this._mediaSignature = signature;
        window.pauseAllMedia?.(main);
        main.teardownControllerSync?.();
        this._galleryMedia.forEach(({ slider, wrapper, items: slides }) => {
          const byId = new Map(slides.map((item) => [item.dataset.mediaKey, item]));
          slides.forEach((item) => {
            item.style.removeProperty('display');
            if (!visibleIdSet.has(item.dataset.mediaKey)) this._mediaStorage.append(item);
            item.classList.remove('swiper-slide-active', 'swiper-slide-prev', 'swiper-slide-next', 'swiper-slide-thumb-active');
          });
          let nextItem = wrapper.firstElementChild;
          visibleIds.forEach((id, index) => {
            const item = byId.get(id);
            if (!item) return;
            item.dataset.index = index;
            item.classList.toggle('product__media-item--active', slider === main && index === 0);
            if (item === nextItem) nextItem = nextItem.nextElementSibling;
            else wrapper.insertBefore(item, nextItem);
          });
          slider._items = null;
          slider.lastOutIndex = null;
        });
        // Refresh thumbnails first so both sliders share the same indexes.
        [...this._galleryMedia].reverse().forEach(({ slider }) => {
          if (!slider.swiper) return;
          slider.swiper.update();
          slider.swiper.slideTo(0, 0, false);
          slider.swiper.pagination?.render();
          slider.swiper.pagination?.update();
          slider.swiper.navigation?.update();
          slider.swiper.updateAutoHeight?.(0);
          slider.classList.toggle('has-navigation', visibleIds.length > 1 && slider.classList.contains('has-navigation'));
          slider.classList.toggle('has-pagination', visibleIds.length > 1 && slider.classList.contains('has-pagination'));
        });
        main.swiper?.thumbs?.update(true);
        main.setupControllerSync?.();
        this.updateMediaLayout(visibleIds.length);
        this._mediaItems = null;
        if (this.isShowMore && window.matchMedia(convertBreakpoint(this.breakpoint)).matches) {
          this._visibleCount = this.itemToShow;
          this.updateMediaVisibility(this._visibleCount);
        }
        this.setMediaMaxHeight();
      }

      updateMediaLayout(count) {
        const images = this.querySelector('.product-images');
        if (!images) return;
        const stackedClasses = ['auto-stacked--first-last', 'auto-stacked--tertiary', 'auto-stacked--tertiary-1-last', 'auto-stacked--tertiary-2-last', 'auto-stacked--first'];
        images.classList.remove(...stackedClasses, 'large--last');
        if (this.galleryLayout === 'auto-stacked') {
          const remainder = count % 3;
          images.classList.add(count === 2 ? stackedClasses[0] : stackedClasses[remainder + 1]);
        } else if (this.galleryLayout === 'grid-2') {
          images.classList.toggle('large--last', count % 2 === 1);
        }
      }

      updateMediaAferChange(image) {
        let featuredImage = this.mediaItems[0].querySelector('img');
        const anchor = this.mediaItems[0].querySelector('a');
        if (!featuredImage) return;
        if (anchor) {
          anchor.setAttribute('href', image.src);
        }
        featuredImage.setAttribute('src', image.src);
        featuredImage.setAttribute('srcset', image.src);
        featuredImage.setAttribute('alt', image.alt);
      }
    }
  );
}

if (!customElements.get('recipient-form')) {
  customElements.define(
    'recipient-form',
    class RecipientForm extends HTMLElement {
      constructor() {
        super();
        this.checkboxInput = this.querySelector(`#Recipient-checkbox-${this.dataset.sectionId}`);
        this.checkboxInput.disabled = false;
        this.hiddenControlField = this.querySelector(`#Recipient-control-${this.dataset.sectionId}`);
        this.hiddenControlField.disabled = true;
        this.emailInput = this.querySelector(`#Recipient-email-${this.dataset.sectionId}`);
        this.nameInput = this.querySelector(`#Recipient-name-${this.dataset.sectionId}`);
        this.messageInput = this.querySelector(`#Recipient-message-${this.dataset.sectionId}`);
        this.sendonInput = this.querySelector(`#Recipient-send-on-${this.dataset.sectionId}`);
        this.offsetProperty = this.querySelector(`#Recipient-timezone-offset-${this.dataset.sectionId}`);
        if (this.offsetProperty) this.offsetProperty.value = new Date().getTimezoneOffset().toString();
        this.currentProductVariantId = this.dataset.productVariantId;
        this.addEventListener('change', this.onChange.bind(this));
        this.onChange();
      }

      cartUpdateUnsubscriber = undefined;
      variantChangeUnsubscriber = undefined;
      cartErrorUnsubscriber = undefined;

      get productForm() {
        return this._productForm = this._productForm || this.closest('product-form')
      }

      connectedCallback() {
        this.cartUpdateUnsubscriber = subscribe(PUB_SUB_EVENTS.cartUpdate, (event) => {
          if (event.source === this.productForm && event.productVariantId.toString() === this.currentProductVariantId) this.resetRecipientForm();
        });

        this.variantChangeUnsubscriber = subscribe(PUB_SUB_EVENTS.variantChange, (event) => {
          if (event.data.sectionId === this.dataset.sectionId) this.currentProductVariantId = event.data.variant.id.toString();
        });

        this.cartUpdateUnsubscriber = subscribe(PUB_SUB_EVENTS.cartError, (event) => {
          if (event.source === this.productForm && event.productVariantId.toString() === this.currentProductVariantId) this.displayErrorMessage(event.errors);
        });
      }

      disconnectedCallback() {
        if (this.cartUpdateUnsubscriber) this.cartUpdateUnsubscriber();
        if (this.variantChangeUnsubscriber) this.variantChangeUnsubscriber();
        if (this.cartErrorUnsubscriber) this.cartErrorUnsubscriber();
      }

      onChange() {
        if (this.checkboxInput.checked) {
          this.enableInputFields();
        } else {
          this.clearInputFields();
          this.disableInputFields();
          this.clearErrorMessage();
        }
      }

      inputFields() {
        return [this.emailInput, this.nameInput, this.messageInput, this.sendonInput];
      }

      disableableFields() {
        return [...this.inputFields(), this.offsetProperty];
      }

      clearInputFields() {
        this.inputFields().forEach((field) => (field.value = ''));
      }

      enableInputFields() {
        this.disableableFields().forEach((field) => (field.disabled = false));
        this.setAttribute('open', true);
      }

      disableInputFields() {
        this.disableableFields().forEach((field) => (field.disabled = true));
        this.removeAttribute('open');
      }

      displayErrorMessage(body) {
        this.clearErrorMessage();
        if (typeof body === 'object') {
          return Object.entries(body).forEach(([key, value]) => {
            const field = this.querySelector(`#RecipientForm-${key}-error-${this.dataset.sectionId}`);
            const textField = field?.querySelector('.error-message');
            if (!textField) return;
            textField.innerText = `${value.join(', ')}.`;
            field.classList.remove('hidden');
            field.closest('.form__field')?.classList.add('form__field--error');
            const inputElement = this[`${key}Input`];
            if (!inputElement) return;
            inputElement.setAttribute('aria-invalid', true);
            inputElement.setAttribute('aria-describedby', `RecipientForm-${key}-error-${this.dataset.sectionId}`);
          });
        }
      }

      clearErrorMessage() {
        this.querySelectorAll('.recipient-fields .form__message').forEach((field) => {
          field.classList.add('hidden');
          field.closest('.form__field')?.classList.remove('form__field--error');
          const textField = field.querySelector('.error-message');
          if (textField) textField.innerText = '';
        });

        [this.emailInput, this.messageInput, this.nameInput, this.sendonInput].forEach((inputElement) => {
          inputElement.setAttribute('aria-invalid', false);
          inputElement.removeAttribute('aria-describedby');
        });
      }

      resetRecipientForm() {
        if (this.checkboxInput.checked) {
          this.checkboxInput.checked = false;
          this.clearInputFields();
          this.clearErrorMessage();
        }
      }
    }
  );
}

if (!customElements.get('pickup-availability')) {
  customElements.define(
    'pickup-availability',
    class PickupAvailability extends HTMLElement {
      constructor() {
        super();

        if (!this.hasAttribute('available')) return;
        this.errorHtml = this.querySelector('template').content.firstElementChild.cloneNode(true);
        this.onClickRefreshList = this.onClickRefreshList.bind(this);
        this.fetchAvailability(this.dataset.variantId);
      }

      fetchAvailability(variantId) {
        if (!variantId) return;

        let rootUrl = this.dataset.rootUrl;
        if (!rootUrl.endsWith('/')) rootUrl = rootUrl + '/';
        const url = `${rootUrl}variants/${variantId}/?section_id=pickup-availability`;
        fetch(url)
          .then((response) => response.text())
          .then((text) => {
            const parsedHTML = new DOMParser().parseFromString(text, 'text/html').querySelector('.shopify-section');
            this.renderPreview(parsedHTML);
          })
          .catch((error) => {
            const button = this.querySelector('button');
            if (button) button.removeEventListener('click', this.onClickRefreshList);
            this.renderError();
          });
      }

      onClickRefreshList() {
        this.fetchAvailability(this.dataset.variantId);
      }

      update(variant) {
        if (variant?.available) {
          this.fetchAvailability(variant.id);
        } else {
          this.removeAttribute('available');
          this.innerHTML = '';
        }
      }

      renderError() {
        this.innerHTML = '';
        this.appendChild(this.errorHtml);
        this.querySelector('button').addEventListener('click', this.onClickRefreshList);
      }

      renderPreview(parsedHTML) {
        if (!parsedHTML.querySelector('pickup-availability-preview')) {
          this.innerHTML = '';
          this.removeAttribute('available');
          return;
        }
        this.innerHTML = parsedHTML.innerHTML;
        this.setAttribute('available', '');
      }
    }
  );
}
