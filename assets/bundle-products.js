if (!customElements.get('bundle-product')) {
  customElements.define(
    'bundle-product',
    class BundleProduct extends HTMLElement {
      constructor() {
        super();
        this.attr = { expanded: 'aria-expanded' };
        this.input = this.querySelector('[name="id"]');
        this.optionMessage = this.querySelector('[data-bundle-option-message]');
        this.selectButton = this.querySelector('[id^="SELECT-BUNDLE-"]');
        this.bundles = document.getElementById(this.dataset.bundleId);
        this.onInputChange = this.onInputChange.bind(this);
        this.toggleExpanded = this.toggleExpanded.bind(this);
        this._onInputChange = this._onInputChange.bind(this);
        this._onPageShow = (event) => {
          const fromBF = event.persisted || performance.getEntriesByType('navigation')[0]?.type === 'back_forward';
          if (!fromBF || this.dataset.resetOnBack === undefined || !this.input) return;
          this.input.checked = this.input.defaultChecked;
          this.onInputChange();
        };
      }

      get modal() {
        return this._modal = this._modal || document.querySelector(this.getAttribute('data-modal'))
      }

      connectedCallback() {
        if (!this.input) return;
        this.input.addEventListener('change', this.onInputChange);
        if (this.hasAttribute(this.attr.expanded)) this.input.addEventListener('click', this.toggleExpanded);
        document.body.addEventListener('product:inputChange', this._onInputChange);
        window.addEventListener('pageshow', this._onPageShow);
      }
      
      disconnectedCallback() {
        this.input?.removeEventListener('change', this.onInputChange);
        this.input?.removeEventListener('click', this.toggleExpanded);
        document.body.removeEventListener('product:inputChange', this._onInputChange);
        window.removeEventListener('pageshow', this._onPageShow);
      }
      
      _onInputChange(event) {
        const { productId, productActive, source } = event.detail;
        if (productId === this.dataset.id && source !== this) {
          this.input.checked = productActive;
          this.onInputChange({ suppressDispatch: true });
        }
      }

      onInputChange({ suppressDispatch = false } = {}) {
        this.classList.toggle('active', this.input.checked);
        if(this.modal) this.modal.loadContent();
        this.bundles?.requestUpdate({ suppressDispatch });
        if (!suppressDispatch) {
          document.body.dispatchEvent(new CustomEvent('product:inputChange', {
            bubbles: true,
            detail: {
              productId: this.dataset.id,
              productActive: this.input.checked,
              source: this
            }
          }));
        }
      }

      onVariantChange(currentVariant, update = false) {
        this.currentVariant = currentVariant;
        this.updateOptionMessage();
        if (!this.currentVariant) return;
        this.updateMedia();
        this.updatePrice();
        this.updateAvailable();
        this.selectedOptions(update);
        this.toggleAddButton(update);
        this.updateProductSwatches(update);
      }

      updateMedia() {
        if (!this.currentVariant || !this.currentVariant.featured_media) return;
        const mediaFeatured = this._mediaFeatured ||= this.querySelector('img');
        const featuredImage = this.currentVariant.featured_image;
        if (!mediaFeatured || !featuredImage?.src) return;
        if (mediaFeatured.getAttribute('src') !== featuredImage.src) {
          mediaFeatured.setAttribute('src', featuredImage.src);
          mediaFeatured.setAttribute('srcset', featuredImage.src);
        }
        if (mediaFeatured.getAttribute('alt') !== (featuredImage.alt || '')) {
          mediaFeatured.setAttribute('alt', featuredImage.alt || '');
        }
      }

      updatePrice() {
        if (!this.currentVariant) return;
        const priceWrapper = this._priceWrapper ||= this.querySelector('.price');
        if (!priceWrapper) return;
        let priceTemplate,
          price = this.currentVariant.price /100,
          compare_at_price = this.currentVariant.compare_at_price ? this.currentVariant.compare_at_price/100 : null;
        const priceKey = `${price}:${compare_at_price ?? ''}`;
        if (priceKey === this._priceKey) return;
        this._priceKey = priceKey;
        if(compare_at_price != null && compare_at_price > price) {
          priceTemplate = `<div class="price__container inline-flex flex-wrap align-center">
            <span class="price-item price-item--sale">
              <span class="visually-hidden">Sale price</span>
              ${Shopify.formatMoney(price, window.shopMoney.money_format)}
            </span>
            <span class="price-item price-item--compare price-item--last line-through">
              <span class="visually-hidden">Regular price</span>
              ${Shopify.formatMoney(compare_at_price, window.shopMoney.money_format)}
            </span>
          </div>`
        } else {
          priceTemplate = `<div class="price__container inline-flex flex-wrap align-center">
            <span class="price-item price-item--regular price-item--last">
              <span class="visually-hidden">Regular price</span>
              ${Shopify.formatMoney(price, window.shopMoney.money_format)}
            </span>
          </div>`
        }
        if(priceWrapper) {
          priceWrapper.innerHTML = priceTemplate;
          priceWrapper.classList.toggle('price--on-sale', compare_at_price != null && compare_at_price > price);
        }
      }

      updateOptionMessage() {
        if (!this.optionMessage) return;
        this.optionMessage.hidden = Boolean(this.currentVariant?.available);
      }

      updateAvailable() {
        if (!this.currentVariant) return;
        this.input.value = this.currentVariant.id;
        this.input.setAttribute('data-price', (this.currentVariant.price / 100).toFixed(2));
        if (!this.currentVariant.available) {
          this.input.checked = false;
          this.input.setAttribute('disabled', '');
          this.classList.remove('available');
        } else {
          this.input.checked = true;
          this.input.removeAttribute('disabled');
          this.classList.add('available');
        }
        this.input.dispatchEvent(new Event('change', { bubbles: true }));
      }

      toggleExpanded() {
        this.setAttribute(this.attr.expanded, (this.getAttribute(this.attr.expanded) === 'false').toString());
      }

      selectedOptions(update = false) {
        if (!this.currentVariant) return;
        if (update) {
          Array.from(this.querySelectorAll('[data-selected-value]')).forEach((selectedValue, index) => {
            selectedValue.textContent = this.currentVariant.options[index];
          });
        }
      }

      toggleAddButton(update = false) {
        if(!this.selectButton) return;
        let selectButtonText = this.selectButton.querySelector('span');
        if (update) selectButtonText.textContent = this.selectButton.dataset.changeOptionsText;
      }

      updateProductSwatches(update = false) {
        if (!this.currentVariant) return;
        if (update) {
          const fieldsets = Array.from(this.querySelectorAll('fieldset'));
          fieldsets.forEach((fieldset, index) => {
            const variantOption = `option${index + 1}`;
            const oldInput = fieldset.querySelector('input:checked');
            const newInput = fieldset.querySelector(`input[value="${this.currentVariant[variantOption]}"]`);
            if (oldInput !== newInput) {
              if (oldInput) oldInput.checked = false;
              if (newInput) newInput.checked = true;
            }
          });
        }
      }

    }
  );
}

if (!customElements.get('bundle-products')) {
  customElements.define(
    'bundle-products',
    class BundleProducts extends HTMLElement {
      constructor() {
        super();
        this.subTotal = this.querySelector('[id^="BundleSubTotal-"]');
        this.gallery = this.querySelector('[id^="BundleMedia-"]');
        this.submitButton = this.querySelector('button[id^="BundleSubmitButton-"]');
        this.buttons = this.querySelectorAll('button[id^="BundleSubmitButton-"], button[id^="BundleOpenButton-"]');
        this.mainProduct = this.querySelector('[data-main-product]');
        this.itemSelectedElements = this.querySelectorAll('[data-item-selected]');
        this.cart = document.querySelector('cart-drawer');
        this.addController = null;
        this.buttonResetTimer = null;
        this.cartOpenTimer = null;
        this.cartRenderedHandler = null;
        this.updateScheduled = false;
        this.pendingSuppressDispatch = true;
        this.onButtonClick = this.onButtonClick.bind(this);
        this._onBundlesUpdate = this._onBundlesUpdate.bind(this);
      }

      get modal() {
        return this._modal = this._modal || document.querySelector(this.getAttribute('data-modal'))
      }

      connectedCallback() {
        this.submitButton?.addEventListener('click', this.onButtonClick);
        document.body.addEventListener('bundles:update', this._onBundlesUpdate);
      }

      disconnectedCallback() {
        this.submitButton?.removeEventListener('click', this.onButtonClick);
        document.body.removeEventListener('bundles:update', this._onBundlesUpdate);
        this.addController?.abort();
        clearTimeout(this.buttonResetTimer);
        clearTimeout(this.cartOpenTimer);
        if (this.cartRenderedHandler) {
          document.body.removeEventListener('cartRendered', this.cartRenderedHandler);
          this.cartRenderedHandler = null;
        }
      }

      _onBundlesUpdate(event) {
        const { bundleId, source } = event.detail;
        if (bundleId === this.dataset.id && source !== this) {
          this.requestUpdate({ suppressDispatch: true });
        }
      }

      requestUpdate({ suppressDispatch = false } = {}) {
        this.pendingSuppressDispatch = this.pendingSuppressDispatch && suppressDispatch;
        if (this.updateScheduled) return;

        this.updateScheduled = true;
        queueMicrotask(() => {
          this.updateScheduled = false;
          const shouldSuppressDispatch = this.pendingSuppressDispatch;
          this.pendingSuppressDispatch = true;
          if (this.isConnected) this.updateBundles({ suppressDispatch: shouldSuppressDispatch });
        });
      }

      handleSuccessMessage(successMessage = false) {
        this.successAlert = this.successAlert || this.querySelector(`[id^="Alert-Success-"]`) || document.querySelector(`[id="Alert-Success"]`);
        if (!this.successAlert) return;
        this.successAlert.show(successMessage, { type: 'success', duration: ON_VISIBLE_DEBOUNCE_TIMER });
      }
      
      handleErrorMessage(errorMessage = false) {
        this.errorAlert = this.errorAlert || this.querySelector(`[id^="Alert-Error-"]`) || document.querySelector(`[id="Alert-Error"]`);
        if (!this.errorAlert) return;
        this.errorAlert.show(errorMessage, { type: 'error', duration: ON_VISIBLE_DEBOUNCE_TIMER });
      }

      updateBundles({ suppressDispatch = false } = {}) {
        const selectedItems = this.querySelectorAll('[name="id"]:checked:not(:disabled)');
        const mainSelected = this.mainProduct?.querySelector('[name="id"]:checked:not(:disabled)');
        for (const button of this.buttons) {
          const buttonText = button.querySelector('span');
          if (!buttonText) continue;
          const isMainSelected = Boolean(mainSelected);
          if (this.mainProduct && !isMainSelected) {
            buttonText.textContent = button.dataset.soldOutText;
            button.setAttribute('disabled', 'disabled');
          } else {
            buttonText.textContent = button.dataset.addToCartText.replace('[count]', selectedItems.length);
            button.toggleAttribute('disabled', selectedItems.length === 0);
          }
        }
        this.updateSubtotal(selectedItems);
        this.updateItemSelected(selectedItems);
        if (!suppressDispatch) {
          document.body.dispatchEvent(new CustomEvent('bundles:update', {
            bubbles: true,
            detail: {
              bundleId: this.dataset.id,
              source: this
            }
          }));
        }
      }

      updateItemSelected(items) {
        this.itemSelectedElements.forEach((item) => {
          const text = item.dataset.itemSelectedText.replace('[count]', items.length);
          if (item.textContent !== text) item.textContent = text;
        });
      }

      updateSubtotal(items) {
        let total = 0;
        let rate = Shopify.currency.rate || 1;
        this.symbol = this.dataset.symbol;
        items.forEach((item) => {
          const price = parseFloat(item.dataset.price) * rate;
          total += price;
        });
        total = Shopify.formatMoney(total, window.shopMoney.money_format);
        if (this.subTotal && this.subTotal.textContent !== total) this.subTotal.textContent = total;
      }

      onButtonClick(event) {
        event.preventDefault();
        if (this.submitButton.getAttribute('aria-disabled') === 'true') return;
        const items = this.querySelectorAll('[name="id"]:checked:not(:disabled)');
        if(this.hasAttribute('data-simple-products')) {
          const simpleItems = this.querySelectorAll('[data-simple-product] [name="id"]:checked:not(:disabled)');
          // Compare items and simpleItems
          const getValues = (nodeList) => [...nodeList].map(el => el.value).sort();
          const itemsValues = getValues(items);
          const simpleItemsValues = getValues(simpleItems);
          const areEqual = itemsValues.length === simpleItemsValues.length && itemsValues.every((val, i) => val === simpleItemsValues[i]);

          if (!areEqual) {
            if(!this.modal) return;
            this.modal.show(event.currentTarget);
            return;
          }
        }

        const products = {
          items: [...items].map((element => element.value)).map((element => ({
            id: element,
            quantity: 1
          })))
        };
        this.handleButton('adding', '', items.length);
        let body;
        if (this.cart) {
          body = JSON.stringify({
            ...products,
            sections_url: window.location.pathname
          });
          this.cart.setActiveElement(document.activeElement);
        } else {
          body = JSON.stringify({
            ...products
          });
        }
        this.addController?.abort();
        const addController = new AbortController();
        this.addController = addController;
        fetch(`${routes.cart_add_url}`, { ...fetchConfig(), body, signal: addController.signal })
          .then((response) => response.json())
          .then((response) => {
            if (response.status) {
              publish(PUB_SUB_EVENTS.cartError, {
                source: this,
                errors: response.errors || response.description,
                message: response.message
              });
              this.handleErrorMessage(response.description);
              this.handleButton('added', true, items.length);
              this.error = true;
              return;
            } else if (!this.cart) {
              window.location = window.routes.cart_url;
              return;
            }
            if (!this.error) {
              if (this.cart) this.waitForCartRender();
              publish(PUB_SUB_EVENTS.cartUpdate, {
                source: this,
                cartData: response,
                type: 'bundle'
              });
            }
            this.error = false;
            const quickModal = this.closest('modal-dialog') || this.closest('quick-add-modal');
            if (quickModal) quickModal.hide();

          })
          .catch((error) => {
            if (error.name !== 'AbortError') console.error(error);
          })
          .finally(() => {
            if (this.addController === addController) this.addController = null;
            if (this.isConnected && !addController.signal.aborted) {
              this.handleButton('added', false, items.length);
            }
          });
      }

      waitForCartRender() {
        if (!this.cart) return;
        if (this.cartRenderedHandler) {
          document.body.removeEventListener('cartRendered', this.cartRenderedHandler);
        }
        this.cartRenderedHandler = () => {
          this.cartRenderedHandler = null;
          this.cartOpenTimer = setTimeout(() => {
            this.cartOpenTimer = null;
            if (this.isConnected) this.cart.open();
          });
        };
        document.body.addEventListener('cartRendered', this.cartRenderedHandler, { once: true });
      }

      handleButton(state = 'adding', disabled = false, count) {
        const submitButtonText = this.submitButton.querySelector('span:not(.svg-wrapper)');
      
        switch (state) {
          case 'adding':
            this.submitButton.setAttribute('aria-disabled', true);
            this.submitButton.classList.add('loading');
            submitButtonText.textContent = this.submitButton.dataset.addingToCartText.replace('[count]', count);
            break;
          case 'added':
            if (disabled) {
              submitButtonText.textContent = this.submitButton.dataset.addToCartText.replace('[count]', count);
            } else {
              submitButtonText.textContent = this.submitButton.dataset.addedToCartText.replace('[count]', count);
              clearTimeout(this.buttonResetTimer);
              this.buttonResetTimer = setTimeout(() => {
                this.buttonResetTimer = null;
                this.submitButton.classList.remove('loading');
                submitButtonText.textContent = this.submitButton.dataset.addToCartText.replace('[count]', count);
                if (!this.error) {
                  this.submitButton.removeAttribute('aria-disabled');
                }
              }, 500);
            }
            break;
          default:
            break;
        }
      }

    }
  );
}

if (!customElements.get('bundle-product-options')) {
  customElements.define(
    'bundle-product-options',
    class BundleProductOptions extends HTMLElement {
      constructor() {
        super();
        this.update = false;
        this.product = document.getElementById(this.dataset.product);
        this.gallery = document.getElementById(this.dataset.gallery);
        this.saveButton = this.querySelector('[id^="SAVE-BUNDLE-"]');
        this.variantChangeUnsubscriber = null;
        this.onOptionChange = this.onOptionChange.bind(this);
        this.saveButtonOnClick = this.saveButtonOnClick.bind(this);
        this._onVariantChange = this._onVariantChange.bind(this);
      }

      get autoUpdate() {
        return this.hasAttribute('data-auto-update')
      }

      get inputs() {
        return this._inputs = this._inputs || this.querySelectorAll('input[type="radio"]')
      }

      get selects() {
        return this._selects = this._selects || this.querySelectorAll('select')
      }

      connectedCallback() {
        this.addEventListener('change', this.onOptionChange);
        this.saveButton?.addEventListener('click', this.saveButtonOnClick);
        this.variantChangeUnsubscriber = subscribe(PUB_SUB_EVENTS.variantChange, this._onVariantChange);
        const last = window.__lastVariantChange;
        if (last?.data?.productId === this.dataset.productId) {
          this._onVariantChange(last);
        }
      }
      
      disconnectedCallback() {
        this.removeEventListener('change', this.onOptionChange);
        this.saveButton?.removeEventListener('click', this.saveButtonOnClick);
        this.variantChangeUnsubscriber?.();
        this.variantChangeUnsubscriber = null;
      }

      onOptionChange(event) {
        if (event.target.matches('input[type="radio"], select')) this.onVariantChange(event);
      }

      _onVariantChange(data) {
        if (!data?.data?.productId || !data?.data?.variant) {
          console.warn('Invalid variantChange payload:', data);
          return;
        }
      
        if (String(data.data.productId) !== String(this.dataset.productId)) {
          return;
        }
      
        this.onVariantChange(null, data.data.variant);
      }

      onVariantChange(event, currentVariant = undefined) {
        this.getVariantData();
        this.updateOptions(currentVariant);
        this.updateCurrentVariant(currentVariant);
        this.updateVariantStatuses();
        this.updateMedia();
        this.updatePrice();
        this.toggleAddButton(!this.currentVariant?.available);
        this.update = true;
        if(this.autoUpdate) this.product?.onVariantChange(this.currentVariant, this.update);
        if(this.autoUpdate) this.gallery?.onVariantChange(this.product, this.currentVariant, this.update);
      }

      updateOptions(currentVariant = undefined) {
        const fieldsets = Array.from(this.querySelectorAll('fieldset'));
        if(currentVariant) {
          let selectedOption1;
          let selectedOption2;
          let selectedOption3;
          if (fieldsets[0]) {
            selectedOption1 = this.getOptionValue(fieldsets[0]);
            this.setOptionValue(fieldsets[0], selectedOption1, true);
          }
          if (fieldsets[1]) {
            selectedOption2 = this.getOptionValue(fieldsets[1]);
            this.setOptionValue(fieldsets[1], selectedOption2, true);
          }
          if (fieldsets[2]) {
            selectedOption3 = this.getOptionValue(fieldsets[2]);
            this.setOptionValue(fieldsets[2], selectedOption3, true);
          }
        }
        this.options = fieldsets.map((fieldset) => {
          const val = fieldset.querySelector('select')?.value ?? fieldset.querySelector('input:checked')?.value ??  '';
          const selectedOption = fieldset.querySelector('[data-selected-value-option]');
          if(selectedOption) selectedOption.textContent = val;
          return val
        })
        .filter(Boolean);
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

      getVariantData() {
        this.variantData = this.variantData || JSON.parse(this.querySelector('[type="application/json"]').textContent);
        return this.variantData;
      }

      updateCurrentVariant(currentVariant) {
        if(currentVariant) {
          this.currentVariant = currentVariant;
          return;
        }
        this.currentVariant = this.variantData.find((variant) =>
          variant.options.every((option, index) => this.options[index] === option)
        );
      }

      updateMedia() {
        if (!this.currentVariant || !this.currentVariant.featured_media) return;
        const mediaFeatured = this._mediaFeatured ||= this.querySelector('img');
        const featuredImage = this.currentVariant.featured_image;
        if (!mediaFeatured || !featuredImage?.src) return;
        if (mediaFeatured.getAttribute('src') !== featuredImage.src) {
          mediaFeatured.setAttribute('src', featuredImage.src);
          mediaFeatured.setAttribute('srcset', featuredImage.src);
        }
        if (mediaFeatured.getAttribute('alt') !== (featuredImage.alt || '')) {
          mediaFeatured.setAttribute('alt', featuredImage.alt || '');
        }
      }

      updatePrice() {
        if (!this.currentVariant) return;
        const priceWrapper = this._priceWrapper ||= this.querySelector('.price');
        if (!priceWrapper) return;
        let priceTemplate,
          price = this.currentVariant.price /100,
          compare_at_price = this.currentVariant.compare_at_price ? this.currentVariant.compare_at_price/100 : null;
        const priceKey = `${price}:${compare_at_price ?? ''}`;
        if (priceKey === this._priceKey) return;
        this._priceKey = priceKey;
        if(compare_at_price != null && compare_at_price > price) {
          priceTemplate = `<div class="price__container inline-flex flex-wrap align-center">
            <span class="price-item price-item--sale">
              <span class="visually-hidden">Sale price</span>
              ${Shopify.formatMoney(price, window.shopMoney.money_format)}
            </span>
            <span class="price-item price-item--compare price-item--last line-through">
              <span class="visually-hidden">Regular price</span>
              ${Shopify.formatMoney(compare_at_price, window.shopMoney.money_format)}
            </span>
          </div>`
        } else {
          priceTemplate = `<div class="price__container inline-flex flex-wrap align-center">
            <span class="price-item price-item--regular price-item--last">
              <span class="visually-hidden">Regular price</span>
              ${Shopify.formatMoney(price, window.shopMoney.money_format)}
            </span>
          </div>`
        }
        if(priceWrapper) {
          priceWrapper.innerHTML = priceTemplate;
          priceWrapper.classList.toggle('price--on-sale', compare_at_price != null && compare_at_price > price);
        }
      }

      updateVariantStatuses() {
        const inputWrappers = [...this.querySelectorAll('.variant-options__option')];
        if (!inputWrappers.length) return;

        const optionOneSelected = this.getOptionValue(inputWrappers[0]);
        if (!optionOneSelected) return;

        const selectedOptionOneVariants = this.variantData.filter((variant) => optionOneSelected === variant.option1);
        inputWrappers.forEach((option, index) => {
          if (index === 0) return;
          const optionInputs = [...option.querySelectorAll('input[type="radio"], option')];
          const previousOptionSelected = this.getOptionValue(inputWrappers[index - 1]);
          const availableOptionInputsValue = new Set();
          selectedOptionOneVariants.forEach((variant) => {
            if (variant.available && variant[`option${index}`] === previousOptionSelected) {
              availableOptionInputsValue.add(variant[`option${index + 1}`]);
            }
          });
          this.setInputAvailability(optionInputs, availableOptionInputsValue);
        });
      }

      setInputAvailability(listOfOptions, listOfAvailableOptions) {
        listOfOptions.forEach((element) => {
          const value = element.value ?? element.getAttribute('value');
          const isAvailable = listOfAvailableOptions.has(value);
          element.classList.toggle('disabled', !isAvailable);
          // if ('disabled' in element) element.disabled = !isAvailable;
          if ('disabled' in element) element.removeAttribute('disabled');
        });
      }

      toggleAddButton(disable = true) {
        if(!this.saveButton) return;
        if (disable) {
          this.saveButton.setAttribute('disabled', 'disabled');
        } else {
          this.saveButton.removeAttribute('disabled');
        }
      }

      saveButtonOnClick(event) {
        event.preventDefault();
        if(!this.currentVariant){
          this.updateOptions();
          this.updateCurrentVariant();
          this.update = true;
        }
        if(this.update == true) {
          this.product?.onVariantChange(this.currentVariant, this.update);
        }
        this.closest('side-drawer')?.close();
      }
    }
  );
}

if (!customElements.get('bundle-product-media')) {
  customElements.define(
    'bundle-product-media',
    class BundleProductMedia extends HTMLElement {
      get slider() {
        return this._slider = this._slider || this.querySelector('theme-swiper')
      }

      onVariantChange(product, currentVariant, update = false) {
        if(!product || !currentVariant) return;
        const slider = this.slider;
        if (!slider) return;
        const activeIndex = parseInt(product.dataset.index, 10);
        if (currentVariant.featured_image) {
          const media = slider.querySelector(`.swiper-slide[data-index="${activeIndex}"] img`);
          if (media && media.getAttribute('src') !== currentVariant.featured_image.src) {
            media.setAttribute('src', currentVariant.featured_image.src);
            media.setAttribute('srcset', currentVariant.featured_image.src);
          }
          if (media && media.getAttribute('alt') !== (currentVariant.featured_image.alt || '')) {
            media.setAttribute('alt', currentVariant.featured_image.alt || '');
          }
        }
        slider.setActiveSlideItem(activeIndex);
      }
    }
  );
}
