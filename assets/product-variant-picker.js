class ProductVariants extends HTMLElement {
  constructor() {
    super();
    this.addEventListener('change', this.onVariantChange);
  }

  get variantRequestScope() {
    return this.closest('quick-add-modal') || this.closest('[id^=MainProduct-]') || this.closest('product-info') || this;
  }

  disconnectedCallback() {
    this._variantRequestController?.abort();
  }

  onVariantChange() {
    this.updateOptions();
    this.updateMasterId();
    this._variantRequestController?.abort();
    this.variantRequestScope?._variantRequestController?.abort();
    this.toggleAddButton(true, '', false);
    this.updatePickupAvailability();
    this.removeMessages();
    this.updateVariantStatuses();

    if (!this.currentVariant) {
      this.toggleAddButton(true, '', true);
      this.setUnavailable();
    } else {
      this.updateMedia();
      this.updateURL();
      this.updateVariantInput();
      this.renderProductInfo();
      this.updateShareUrl();
    }

    this.updateOthers();
  }

  updateOptions() {
    if (this.dataset.groupedVariants === 'true') {
      this.options = [this.querySelector('input[data-variant-id]:checked')?.dataset.variantId ?? ''];
      return;
    }
    this.options = [...this.querySelectorAll('fieldset')].map((fieldset) => {
      const val = fieldset.querySelector('select')?.value ?? fieldset.querySelector('input:checked')?.value ??  '';
      return val
    }).filter(Boolean);
  }

  updateMasterId() {
    if (this.dataset.groupedVariants === 'true') {
      this.currentVariant = this.getVariantData().find((variant) => String(variant.id) === this.options[0]);
      return;
    }
    this.currentVariant = this.getVariantData().find((variant) => {
      return !variant.options.map((option, index) => {
        return this.options[index] === option;
      }).includes(false);
    });
  }

  getOptionValue(option) {
    return (
      option.querySelector('input:checked')?.value ??
      option.querySelector('select')?.value ??
      ''
    );
  }

  setOptionValue(option, value, triggerChange = false) {
    if(triggerChange) {
      const input = option.querySelector(`input[value="${CSS.escape(value)}"]`);
      if (input) {
        input.checked = true;
      } else {
        const select = option.querySelector('select');
        if (select) select.value = value;
      }
    }
    let selectedOption = option.querySelector('[data-selected-value-option]');
    if(selectedOption) selectedOption.textContent = value;
  }

  updateOthers() {
    if (!this.currentVariant || this.dataset.updateUrl === 'false') return;
    this.other = Array.from(this.closest('[id^=MainProduct-]')?.querySelectorAll('product-variants') || []).filter((selector) => {
      return selector != this;
    });

    this.other.forEach((selector) => selector._variantRequestController?.abort());
    if (this.dataset.groupedVariants === 'true') {
      this.other.forEach((selector) => {
        const input = selector.querySelector(`input[data-variant-id="${this.currentVariant.id}"]`);
        if (!input) return;
        input.checked = true;
        selector.updateOptions();
        selector.updateMasterId();
      });
      return;
    }

    if (this.other.length) {
      const options = Array.from(this.querySelectorAll('.product-form__input'));
      const alterOptions = Array.from(this.other[0].querySelectorAll('.product-form__input'));

      if (options && alterOptions) {
        let selectedOption1;
        let selectedOption2;
        let selectedOption3;

        if (options[0]) {
          selectedOption1 = this.getOptionValue(options[0]);
          this.setOptionValue(alterOptions[0], selectedOption1, true);
        }

        if (options[1]) {
          selectedOption2 = this.getOptionValue(options[1]);
          this.setOptionValue(alterOptions[1], selectedOption2, true);
        }

        if (options[2]) {
          selectedOption3 = this.getOptionValue(options[2]);
          this.setOptionValue(alterOptions[2], selectedOption3, true);
        }
      }
    }
  }

  updateMedia() {
    if (!this.currentVariant) return;
    const productMedia = document.getElementById(`MediaGallery-${this.dataset.section}`)?.closest('product-media');
    if (!this.closest('quick-add-modal')) productMedia?.filterVariantMedia(this.currentVariant);
    if (!this.currentVariant.featured_image) return;
    const mediaGalleries = document.querySelectorAll(`[id^="GalleryViewerSticky-${this.dataset.section}"], [id^="GalleryViewerQuickAdd-${this.dataset.section}"]`);
    mediaGalleries.forEach((mediaGallery) => {
      const image = mediaGallery.querySelector('img');
      if (!image) return;
      image.setAttribute('src', this.currentVariant.featured_image.src);
      image.setAttribute('srcset', this.currentVariant.featured_image.src);
      image.setAttribute('alt', this.currentVariant.featured_image.alt || '');
    });
  }

  updateURL() {
    if (!this.currentVariant || this.dataset.updateUrl === 'false') return;
    const target = window.HogueHunting ? window.HogueHunting.url(window.location.href) : new URL(window.location.href);
    target.searchParams.set('variant', this.currentVariant.id);
    window.history.replaceState(window.history.state, '', target.pathname + target.search + target.hash);
  }

  updateShareUrl() {
    const shareButton = document.getElementById(`Share-${this.dataset.section}`);
    if (!shareButton || !shareButton.updateUrl) return;
    const target = window.HogueHunting ? window.HogueHunting.url(this.dataset.url) : new URL(this.dataset.url, window.location.origin);
    target.searchParams.set('variant', this.currentVariant.id);
    shareButton.updateUrl(target.href);
  }

  updateVariantInput() {
    const productForms = document.querySelectorAll(`[id^="product-form-${this.dataset.section}"], #product-form-installment-${this.dataset.section}`);
    [...productForms].forEach((productForm) => {
      const input = productForm.querySelector('input[name="id"]');
      input.value = this.currentVariant.id;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  updateVariantStatuses() {
    if (this.dataset.groupedVariants === 'true') return;
    const inputWrappers = [...this.querySelectorAll('.product-form__input')];
    if (!inputWrappers.length) return;

    const optionOneSelected = this.getOptionValue(inputWrappers[0]);
    if (!optionOneSelected) return;

    const selectedOptionOneVariants = this.variantData.filter((variant) => optionOneSelected === variant.option1);
    inputWrappers.forEach((option, index) => {
      if (index === 0) return;
      const optionInputs = [...option.querySelectorAll('input[type="radio"], option')];
      const previousOptionSelected = this.getOptionValue(inputWrappers[index - 1]);
      const availableOptionInputsValue = selectedOptionOneVariants
        .filter((variant) => variant.available && variant[`option${index}`] === previousOptionSelected)
        .map((variantOption) => variantOption[`option${index + 1}`]);
      this.setInputAvailability(optionInputs, availableOptionInputsValue);
    });
  }

  setInputAvailability(listOfOptions, listOfAvailableOptions) {
    listOfOptions.forEach((element) => {
      const value = element.value ?? element.getAttribute('value');
      const isAvailable = listOfAvailableOptions.includes(value);
      element.classList.toggle('disabled', !isAvailable);
      // if ('disabled' in element) element.disabled = !isAvailable;
      if ('disabled' in element) element.removeAttribute('disabled');
    });
  }

  updatePickupAvailability() {
    const pickUpAvailability = document.querySelector('pickup-availability');
    if (!pickUpAvailability) return;

    if (this.currentVariant && this.currentVariant.available) {
      pickUpAvailability.fetchAvailability(this.currentVariant.id);
    } else {
      pickUpAvailability.removeAttribute('available');
      pickUpAvailability.innerHTML = '';
    }
  }

  removeMessages() {
    const section = this.closest('section');
    if (!section) return;
    const productForm = section.querySelector('product-form');
    if (!productForm) return
    productForm.handleErrorMessage();
    productForm.handleSuccessMessage();
  }

  async renderProductInfo() {
    const requestScope = this.variantRequestScope || this;
    requestScope._variantRequestController?.abort();
    this._variantRequestController?.abort();
    const controller = new AbortController();
    this._variantRequestController = controller;
    requestScope._variantRequestController = controller;
    const requestedVariantId = this.currentVariant.id;
    const sectionId = this.dataset.originalSection || this.dataset.section;
    const productId = this.dataset.originalProduct || this.dataset.product;
    const productInfo = this.closest('product-info');
    if (productInfo) productInfo.setAttribute('data-current-variant-id', requestedVariantId);
    const quickAddModal = this.closest('quick-add-modal');
    const requestUrl = window.HogueHunting ? window.HogueHunting.url(this.dataset.url) : new URL(this.dataset.url, window.location.origin);
    if (quickAddModal) {
      const originalView = new URL(this.dataset.url, window.location.origin).searchParams.get('view');
      const huntingQuickAdd = window.HogueHunting?.active() || originalView === 'quick-add-hunting';
      requestUrl.searchParams.set('view', huntingQuickAdd ? 'quick-add-hunting' : 'quick-add');
      if (huntingQuickAdd) requestUrl.searchParams.set('seg', 'hunt');
    }
    requestUrl.searchParams.set('variant', requestedVariantId);
    requestUrl.searchParams.delete('section_id');
    requestUrl.searchParams.delete('sections');
    // Modal changes update only the modal; the PDP keeps its own selected variant.
    const detailsDestinations = quickAddModal ? [] : [...document.querySelectorAll('[data-product-details]')].filter(element => element.dataset.section);
    const sectionIds = [...new Set([sectionId, ...detailsDestinations.map(element => element.dataset.section)])];
    const chunks = [];
    for (let index = 0; index < sectionIds.length; index += 5) chunks.push(sectionIds.slice(index, index + 5));

    try {
      const responses = await Promise.all(chunks.map(async (ids) => {
        const target = new URL(requestUrl);
        target.searchParams.set(ids.length === 1 ? 'section_id' : 'sections', ids.join(','));
        const response = await fetch(target.href, { signal: controller.signal });
        if (!response.ok) throw new Error(`Variant section request failed: ${response.status}`);
        return ids.length === 1 ? { [ids[0]]: await response.text() } : response.json();
      }));
      if (controller.signal.aborted || this._variantRequestController !== controller || this.currentVariant?.id !== requestedVariantId) return;
      const fragments = Object.assign({}, ...responses);
      if (typeof fragments[sectionId] !== 'string') throw new Error('Product section was not returned');
      const html = new DOMParser().parseFromString(fragments[sectionId], 'text/html');
      const sectionDocuments = new Map([[sectionId, html]]);
      const stickyMediaSource = html.getElementById(`GalleryViewerSticky-${sectionId}`);
      const stickyMediaDestination = document.getElementById(`GalleryViewerSticky-${this.dataset.section}`);
      if (stickyMediaSource && stickyMediaDestination) {
        stickyMediaDestination.setAttribute('title', stickyMediaSource.getAttribute('title') || '');
      }
      const sourceSelectors = [
        `Price-${sectionId}`,
        `ProductTitle-${sectionId}`,
        `SubName-${sectionId}`,
        `Price-${sectionId}-duplicate`,
        `Price-Per-Item-${sectionId}`,
        `Volume-${sectionId}`,
        `Volume-Note-${sectionId}`,
        `Quantity-Message-${sectionId}`,
        `Quantity-Message-${sectionId}-duplicate`,
        `Sku-${sectionId}`,
        `Inventory-${sectionId}`,
        `Variant-${sectionId}`
      ];
      const destinationSelectors = [
        `Price-${this.dataset.section}`,
        `ProductTitle-${this.dataset.section}`,
        `SubName-${this.dataset.section}`,
        `Price-${this.dataset.section}-duplicate`,
        `Price-Per-Item-${this.dataset.section}`,
        `Volume-${this.dataset.section}`,
        `Volume-Note-${this.dataset.section}`,
        `Quantity-Message-${this.dataset.section}`,
        `Quantity-Message-${this.dataset.section}-duplicate`,
        `Sku-${this.dataset.section}`,
        `Inventory-${this.dataset.section}`,
        `Variant-${this.dataset.section}`
      ];

      sourceSelectors.forEach((selector, index) => {
        const destination = document.getElementById(destinationSelectors[index]);
        const source = html.getElementById(selector);
        if (!destination || !source) return;
        destination.innerHTML = source.innerHTML;
        destination.classList.toggle('hidden', source.classList.contains('hidden'));
        destination.toggleAttribute('hidden', source.hasAttribute('hidden'));
        destination.classList.toggle('invisible', source.innerText === '');
      });

      const complementaryId = "ComplementaryProducts-" + this.dataset.section;
      const complementarySource = html.getElementById(complementaryId);
      const complementaryDestination = document.getElementById(complementaryId);
      if (complementarySource && complementaryDestination) {
        const sourceChanged = complementarySource.dataset.complementarySource !== complementaryDestination.dataset.complementarySource;
        const usesVariantSource = complementarySource.dataset.complementarySource === "variant" || complementaryDestination.dataset.complementarySource === "variant";
        if (sourceChanged || usesVariantSource) {
          complementaryDestination.replaceWith(complementarySource.cloneNode(true));
        }
      }

      const propertySources = html.querySelectorAll(`[id^="Property-${sectionId}-"]`);
      const propertyDestinations = productInfo?.querySelectorAll(`[id^="Property-${this.dataset.section}-"]`) || [];
      propertyDestinations.forEach((destination, index) => {
        const source = propertySources[index];
        if (!source) return;
        destination.innerHTML = source.innerHTML;
        destination.classList.toggle("hidden", source.classList.contains("hidden"));
        destination.toggleAttribute("hidden", source.hasAttribute("hidden"));
      });

      detailsDestinations.forEach((destination) => {
        const detailsSectionId = destination.dataset.section;
        const markup = fragments[detailsSectionId];
        if (typeof markup !== 'string' || !destination.isConnected) return;
        let detailsDocument = sectionDocuments.get(detailsSectionId);
        if (!detailsDocument) {
          detailsDocument = new DOMParser().parseFromString(markup, 'text/html');
          sectionDocuments.set(detailsSectionId, detailsDocument);
        }
        const source = detailsDocument.querySelector('[data-product-details]');
        if (!source) return;
        const preservedReviewWidgets = [...destination.querySelectorAll('#judgeme_product_reviews, .jdgm-widget')];
        destination.innerHTML = source.innerHTML;
        preservedReviewWidgets.forEach((widget) => {
          const updatedWidget = widget.id ? destination.querySelector(`#${widget.id}`) : null;
          if (updatedWidget) updatedWidget.replaceWith(widget);
        });
      });

      const options = Array.from(this.querySelectorAll('.product-form__input'));
      if (options) {
        let selectedOption1;
        let selectedOption2;
        let selectedOption3;

        if (options[0]) {
          selectedOption1 = this.getOptionValue(options[0]);
          this.setOptionValue(options[0], selectedOption1, false);
        }

        if (options[1]) {
          selectedOption2 = this.getOptionValue(options[1]);
          this.setOptionValue(options[1], selectedOption2, false);
        }

        if (options[2]) {
          selectedOption3 = this.getOptionValue(options[2]);
          this.setOptionValue(options[2], selectedOption3, false);
        }
      }

      this.syncLinkedVariant(html, sectionId);

      const addButtonUpdated = html.getElementById(`ProductSubmitButton-${sectionId}`);
      const isComingSoon = addButtonUpdated?.dataset.comingSoon === 'true';
      this.toggleAddButton(addButtonUpdated ? addButtonUpdated.hasAttribute('disabled') : true, isComingSoon ? window.variantStrings.comingSoon : window.variantStrings.soldOut, true, isComingSoon);

      publish(PUB_SUB_EVENTS.variantChange, {
        data: {
          sectionId,
          productId,
          html,
          variant: this.currentVariant,
        },
      });
      window.__lastVariantChange = {
        data: {
          sectionId,
          productId,
          html,
          variant: this.currentVariant,
        }
      }
    } catch (error) {
      if (error.name !== 'AbortError' && !controller.signal.aborted) console.error('[product-variants]', error);
    } finally {
      if (this._variantRequestController === controller) this._variantRequestController = null;
      if (requestScope._variantRequestController === controller) requestScope._variantRequestController = null;
    }
  }

  // Duplicate SKU: Liquid renders the master variant id (custom.link_product) and the cart note; copy both.
  syncLinkedVariant(html, sectionId) {
    const prefix = `product-form-${this.dataset.section}`;
    document.querySelectorAll(`[id^="${prefix}"]`).forEach((productForm) => {
      // getAttribute: form.id is shadowed by the input named "id".
      const source = html.getElementById(productForm.getAttribute('id').replace(prefix, `product-form-${sectionId}`));
      if (!source) return;
      const sourceInput = source.querySelector('input[name="id"]');
      const input = productForm.querySelector('input[name="id"]');
      if (sourceInput && input) input.value = sourceInput.value;
      const sourceFields = source.querySelector('.linked-variant-fields');
      const fields = productForm.querySelector('.linked-variant-fields');
      if (sourceFields && fields) fields.innerHTML = sourceFields.innerHTML;
    });
  }

  toggleAddButton(disable = true, text, modifyClass = true, comingSoon) {
    const productForms = document.querySelectorAll(`[id^="product-form-${this.dataset.section}"]`);
    [...productForms].forEach((productForm) => {
      let addButton = productForm.querySelector('[name="add"]');
      if (!addButton) return;
      let addButtonText = addButton.querySelector('span');
      if (comingSoon !== undefined) addButton.toggleAttribute('data-coming-soon', comingSoon);
      // Icon-only buttons (sticky bar on mobile) carry their label in aria-label.
      if (comingSoon !== undefined && addButton.hasAttribute('aria-label') && addButton.hasAttribute('data-keep-text')) {
        addButton.setAttribute('aria-label', comingSoon ? window.variantStrings.comingSoon : (disable ? window.variantStrings.soldOut : window.variantStrings.addToCart));
      }
      if (disable) {
        addButton.setAttribute('disabled', 'disabled');
        if (text) addButtonText.textContent = text;
      } else {
        addButton.removeAttribute('disabled');
        if(addButton.hasAttribute('data-subtotal')) {
          let quantity = parseInt(productForm.querySelector('[name="quantity"]')?.value, 10);
          quantity = Number.isNaN(quantity) ? 1: quantity;
          let unitPrice = window.getSitewideDiscountPrice(this.currentVariant.price);
          let subtotal = quantity * unitPrice;
          let subtotal_format = Shopify.formatMoney(subtotal / 100 , window.shopMoney.money_format);
          addButtonText.textContent = window.variantStrings.addToCartWithSubtotal.replace('[subtotal]', subtotal_format);
          addButton.setAttribute('data-price', this.currentVariant.price);
          addButton.setAttribute('data-subtotal', subtotal);
          addButton.setAttribute('data-subtotal-format', subtotal_format);
        } else {
          addButtonText.textContent = window.variantStrings.addToCart;
        }
      }
    });

    if (!modifyClass) return;
  }

  setUnavailable() {
    const productProperties = document.querySelectorAll(`[id^="price-${this.dataset.section}"], [id^="Inventory-${this.dataset.section}"], [id^="Sku-${this.dataset.section}"]`);
    const productForms = document.querySelectorAll(`[id^="product-form-${this.dataset.section}"]`);
    const productFieldsets = this.querySelectorAll('fieldset');

    [...productFieldsets].forEach((fieldset) => {
      const val = fieldset.querySelector('select')?.value ?? fieldset.querySelector('input:checked')?.value ??  '';
      const selectedOption = fieldset.querySelector('[data-selected-value-option]');
      if (selectedOption) selectedOption.textContent = val;
    });
    
    [...productForms].forEach((productForm) => {
      let addButton = productForm.querySelector('[name="add"]');
      if (!addButton) return;
      addButton.querySelector('span').textContent = window.variantStrings.unavailable;
    });

    [...productProperties].forEach((property) => {
      property.classList.add('invisible');
    });
  }

  getVariantData() {
    this.variantData = this.variantData || JSON.parse(this.querySelector('[type="application/json"]').textContent);
    return this.variantData;
  }
}

customElements.define('product-variants', ProductVariants);
