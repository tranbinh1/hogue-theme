if (!customElements.get('az-brands')) {
  customElements.define(
    'az-brands',
    class AZBrands extends HTMLElement {
      connectedCallback() {
        if (this.observerStarted) return;
        this.observerStarted = true;

        createObserver({
          element: this,
          callback: this.initAZBrands.bind(this),
          threshold: -200
        });
      }

      get allNavigationItems() {
        return (this._allNavigationItems ||= this.querySelectorAll('[data-filter]'));
      }

      initAZBrands() {
        if (this.initialized) return;
        this.initialized = true;
        this.activeFilter = 'all';
        this.searchTerm = '';
        this.hideEmptyGroups = this.dataset.hideEmptyGroups === 'true';

        this.allNavigationItems.forEach((group) => {
          const hasVendors = Boolean(group.querySelector('[data-brand-name]'));
          const navigationItem = this.querySelector(`[data-navigation="${group.dataset.filter}"]`);
          navigationItem?.classList.toggle('disable', !hasVendors);
          navigationItem?.classList.toggle('visible', hasVendors);
          navigationItem?.querySelector('button')?.toggleAttribute('disabled', !hasVendors);
        });

        this.searchInput = this.querySelector('input[type="search"]');
        this.resetButton = this.querySelector('button[type="reset"]');
        this.searchIcon = this.querySelector('.az-brands__search-button');
        this.searchInput?.addEventListener('input', (event) => this.search(event.currentTarget.value));
        this.resetButton?.addEventListener('click', () => this.reset());
        this.querySelectorAll('[data-filter-button]').forEach((button) => {
          button.addEventListener('click', () => this.setActiveFilter(button.dataset.filterButton));
        });

        this.updateVisibility();
      }

      setActiveFilter(code) {
        if (!code || this.activeFilter === code) return;
        this.activeFilter = code;

        this.querySelectorAll('[data-navigation]').forEach((item) => {
          const isActive = item.dataset.navigation === code;
          item.classList.toggle('active', isActive);
          item.querySelector('button')?.setAttribute('aria-pressed', String(isActive));
        });

        this.updateVisibility();
      }

      search(value) {
        this.searchTerm = value.trim().toLocaleLowerCase();
        this.resetButton?.classList.toggle('hidden', this.searchTerm.length === 0);
        this.searchIcon?.classList.toggle('hidden', this.searchTerm.length !== 0);
        this.updateVisibility();
      }

      reset() {
        if (this.searchInput) this.searchInput.value = '';
        this.searchTerm = '';
        this.resetButton?.classList.add('hidden');
        this.searchIcon?.classList.remove('hidden');

        if (this.activeFilter === 'all') {
          this.updateVisibility();
        } else {
          this.setActiveFilter('all');
        }
      }

      updateVisibility() {
        this.allNavigationItems.forEach((group) => {
          let visibleBrands = 0;

          group.querySelectorAll('[data-brand-name]').forEach((item) => {
            const matchesSearch = (item.dataset.brandName || '').includes(this.searchTerm);
            item.classList.toggle('hidden', !matchesSearch);
            if (matchesSearch) visibleBrands += 1;
          });

          const matchesFilter = this.activeFilter === 'all' || group.dataset.filter === this.activeFilter;
          const shouldShowEmpty = !this.hideEmptyGroups && this.searchTerm.length === 0;
          group.classList.toggle('hidden', !matchesFilter || (visibleBrands === 0 && !shouldShowEmpty));
        });
      }
    }
  );
}
