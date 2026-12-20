if (!customElements.get('split-reveal')) {
  customElements.define(
    'split-reveal',
    class SplitReveal extends HTMLElement {
      constructor() {
        super();
        this._controller = null;
        this._active = null;
      }

      get items() {
        return this._items = this._items || this.querySelectorAll('[data-split-reveal-item]');
      }

      connectedCallback() {
        if(this.items.length) {
          if (!this.querySelector('[data-split-reveal-item].active')) {
            this.items[0].classList.add('active');
            this._active = this.items[0];
          } else {
            this._active = this.querySelector('[data-split-reveal-item].active');
          }
        }

        this._controller = new AbortController();
        const { signal } = this._controller;

        this.addEventListener('pointerover', this._onPointerOver, { signal, passive: true });
        this.addEventListener('pointerdown', this._onPointerDown, { signal });
        this.addEventListener('keydown', this._onKeyDown, { signal });
        this.setAttribute('role', this.getAttribute('role') || 'list');
        this.items.forEach((el) => el.setAttribute('role', el.getAttribute('role') || 'listitem'));
        
        if (Shopify.designMode) {
          this._onBlockSelect = this.onBlockSelect.bind(this);
          this.addEventListener('shopify:block:select', this._onBlockSelect);
        }
      }

      disconnectedCallback() {
        this._controller?.abort();
        this._controller = null;

        if (Shopify.designMode) {
          if(this._onBlockSelect) {
            this.removeEventListener('shopify:block:select', this._onBlockSelect);
            this._onBlockSelect = null;
          }
        }
      }

      _onPointerOver = (event) => {
        const item = event.target.closest('[data-split-reveal-item]');
        if (!item || !this.contains(item)) return;
        this._activate(item);
      };

      _onPointerDown = (event) => {
        const item = event.target.closest('[data-split-reveal-item]');
        if (!item || !this.contains(item)) return;
        this._activate(item);
      };

      _onKeyDown = (event) => {
        const items = [...this.items];
        if (!items.length) return;

        const idx = Math.max(0, items.indexOf(this._active ?? this.querySelector('.active')));        
        let nextIdx = idx;

        switch (event.key) {
          case 'ArrowUp':
          case 'ArrowLeft':
            nextIdx = (idx - 1 + items.length) % items.length;
            break;
          case 'ArrowDown':
          case 'ArrowRight':
            nextIdx = (idx + 1) % items.length;
            break;
          case 'Home':
            nextIdx = 0;
            break;
          case 'End':
            nextIdx = items.length - 1;
            break;
          default:
            return;
        }
        event.preventDefault();
        this._activate(items[nextIdx]);
        items[nextIdx].focus?.();
      };

      _activate(item) {
        if (!item || item === this._active) return;
        this._active?.classList.remove('active');
        this._active?.setAttribute?.('aria-selected', 'false');
        item.classList.add('active');
        item.setAttribute('aria-selected', 'true');
        this._active = item;
      }

      onBlockSelect(event) {
        this._activate(event.target);
      }
    }
  );
}