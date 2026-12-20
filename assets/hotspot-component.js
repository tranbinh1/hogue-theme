if (!customElements.get('hotspot-component-product')) {
  customElements.define(
    'hotspot-component-product',
    class HotspotComponentProduct extends HTMLElement {
      constructor() {
        super();
      }

      get id() {
        return this._id = this._id || this.dataset.id
      }

      onVariantChange(currentVariant) {
        this.currentVariant = currentVariant;
        if (!this.currentVariant) return;
        this.updatePrice();
        this.updateVariantInput()
        const comingSoonIds = (this.dataset.comingSoonVariants || '').split(',').filter(Boolean);
        const isComingSoon = comingSoonIds.includes(String(this.currentVariant.id));
        this.toggleAddButton(!this.currentVariant.available || isComingSoon, true, isComingSoon);
      }

      updatePrice() {
        if (!this.currentVariant) return;
        const priceWrapper = this.querySelector('.price');
        let raw_price = this.currentVariant.price,
          compare_at_price_cents = this.currentVariant.compare_at_price || null,
          discounted_price = window.getSitewideDiscountPrice(raw_price);
        if (discounted_price !== raw_price && compare_at_price_cents == null) {
          compare_at_price_cents = raw_price;
        }
        let priceTemplate,
          price = discounted_price / 100,
          compare_at_price = compare_at_price_cents ? compare_at_price_cents / 100 : null;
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

      updateVariantInput() {
        const productForms = document.querySelectorAll(`[id="product-form-${this.id}"]`);
        [...productForms].forEach((productForm) => {
          const input = productForm.querySelector('input[name="id"]');
          input.value = this.currentVariant.id;
          input.dispatchEvent(new Event('change', { bubbles: true }));
        });
      }

      toggleAddButton(disable = true, modifyClass = true, comingSoon = false) {
        const productForms = document.querySelectorAll(`[id="product-form-${this.id}"]`);
        [...productForms].forEach((productForm) => {
          let addButton = productForm.querySelector('[name="add"]');
          if (!addButton) return;
          let addButtonText = addButton.querySelector('span');
          addButton.toggleAttribute('data-coming-soon', comingSoon);
          if (disable) {
            addButton.setAttribute('disabled', 'disabled');
            addButtonText.textContent = comingSoon ? window.variantStrings.comingSoon : window.variantStrings.soldOut;
          } else {
            addButton.removeAttribute('disabled');
            addButtonText.textContent = window.variantStrings.addToCart;
          }
        });

        if (!modifyClass) return;
      }
    }
  );
}

if (!customElements.get('hotspot-component-product-options')) {
  customElements.define(
    'hotspot-component-product-options',
    class HotspotComponentProductOptions extends HTMLElement {
      constructor() {
        super();
        this.product = document.querySelector(`[id="${this.dataset.product}"]`);
        this.gallery = document.querySelector(`[id="${this.dataset.gallery}"]`);
        [...this.inputs].forEach((input) => input.addEventListener('change', this.onVariantChange.bind(this)));
        [...this.selects].forEach((select) => select.addEventListener('change', this.onVariantChange.bind(this)));
      }

      get inputs() {
        return this._inputs = this._inputs || this.querySelectorAll('input[type="radio"]')
      }

      get selects() {
        return this._selects = this._selects || this.querySelectorAll('select')
      }

      onVariantChange() {
        this.updateOptions();
        this.updateMasterId();
        this.updateVariantStatuses();
        this.product?.onVariantChange(this.currentVariant);
        this.gallery?.onVariantChange(this.currentVariant);
      }

      updateOptions() {
        const fieldsets = Array.from(this.querySelectorAll('fieldset'));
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

      updateMasterId() {
        this.currentVariant = this.getVariantData().find((variant) => {
          return !variant.options.map((option, index) => {
            return this.options[index] === option;
          }).includes(false);
        });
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
    }
  );
}

if (!customElements.get('hotspot-component-product-media')) {
  customElements.define(
    'hotspot-component-product-media',
    class HotspotComponentProductMedia extends HTMLElement {
      constructor() {
        super();
      }

      onVariantChange(currentVariant) {
        this.currentVariant = currentVariant;
        if (!this.currentVariant || !this.currentVariant.featured_media) return;
        const mediaFeatured = this.querySelector('img');
        if (!mediaFeatured) return;
        mediaFeatured.setAttribute('src', this.currentVariant?.featured_image.src);
        mediaFeatured.setAttribute('srcset', this.currentVariant?.featured_image.src);
        mediaFeatured.setAttribute('alt', this.currentVariant?.featured_image.alt);
      }
    }
  );
}

if (!customElements.get('hotspot-component-drawer')) {
  customElements.define(
    'hotspot-component-drawer',
    class HotspotComponentDrawer extends HTMLElement {
      constructor() {
        super();
        this.addEventListener('keyup', (evt) => evt.code === 'Escape' && this.close());
      }

      get overlay() {
        return this.querySelector('[id^="Drawer-Overlay-"]');
      }

      connectedCallback() {
        this.bindEvents();
        if (this.moved) return;
        this.moved = true;
        this.elements = Array.from(document.body.children).filter(element => element.id == this.getAttribute('id'));
        this.elements.length > 0 ? this.remove() : document.body.appendChild(this);
      }

      bindEvents() {
        this.overlay.addEventListener('click', this.close.bind(this));
      }

      lockScroll() {
        const scrollY = window.scrollY || document.documentElement.scrollTop;
        document.documentElement.dataset.scrollY = scrollY;
        document.documentElement.style.scrollBehavior = 'auto';
        document.documentElement.classList.add('is-locked');
        document.documentElement.style.top = `-${scrollY}px`;
      }

      unlockScroll() {
        const scrollY = parseInt(document.documentElement.dataset.scrollY || '0', 10);
        document.documentElement.classList.remove('is-locked');
        document.documentElement.style.top = '';
        window.scrollTo(0, scrollY);
        document.documentElement.style.scrollBehavior = '';
      }

      loadContent() {
        const templateDrawer = this.querySelector('.template-drawer');
        if (!templateDrawer) return;
        if (!this.getAttribute('loaded')) {
          templateDrawer.replaceWith(templateDrawer.content.firstElementChild.cloneNode(true));
          this.setAttribute('loaded', true);
        }
      }

      open(triggeredBy, index = 0) {
        if (triggeredBy) this.setActiveElement(triggeredBy);
        if(this.activeElement) this.activeElement.setAttribute('open', '');
        this.loadContent();
        // here the animation doesn't seem to always get triggered. A timeout seem to help
        setTimeout(() => {
          this.classList.add('animate', 'active');
          this.setActiveItem(index);
        });
        this.addEventListener('transitionend', () => {
          const containerToTrapFocusOn = this;
          const focusElement = this.querySelector('.drawer__inner') || this.querySelector('.drawer__close');
          trapFocus(containerToTrapFocusOn, focusElement);
        }, { once: true });
        document.body.classList.add('drawer-show');
        this.lockScroll();
      }

      close() {
        this.classList.remove('animate', 'active');
        if(this.activeElement) this.activeElement.removeAttribute('open');
        removeTrapFocus(this.activeElement);
        document.body.classList.remove('drawer-show');
        this.unlockScroll();
      }

      setActiveElement(element) {
        this.activeElement = element;
      }

      setActiveItem(index = 0) {
        if (typeof index === 'undefined') return;
        const swiper = this.querySelector('[data-swiper]');
        if(!swiper) return;
        if (swiper.swiper) {
          swiper.setActiveSlideItem(index);
        } else {
          swiper.addEventListener('slider:init', () => {
            swiper.setActiveSlideItem(index);
          }, { once: true });
        }
      }
    }
  );
}
