if (!customElements.get('image-comparison')) {
  customElements.define(
    'image-comparison',
    class ImageComparison extends HTMLElement {
      constructor() {
        super();

        this.dragButton = this.querySelector('button.image-comparison__button');
        this.layout = this.dataset.layout;
      }

      get edgePadding() {
        const val = parseFloat(getComputedStyle(this).getPropertyValue('--button-touch'), 10) * 10;
        return isNaN(val) ? 20 : val
      }

      connectedCallback() {
        createObserver({
          element: this,
          callback: this.init.bind(this),
          threshold: -200
        });
      }

      disconnectedCallback() {
        document.body.removeEventListener('touchend', this.endHandler);
        document.body.removeEventListener('touchmove', this.onHandler);
        document.body.removeEventListener('mouseup', this.endHandler);
        document.body.removeEventListener('mousemove', this.onHandler);
      }

      init() {
        this.active = false;
        this.setupEventListeners();
      }

      setupEventListeners() {
        this.dragButton?.addEventListener('mousedown', this.startHandler.bind(this));
        this.dragButton?.addEventListener('touchstart', this.startHandler.bind(this), ThemeSupportsPassive ? { passive: true } : false);
        document.body.addEventListener('touchend', this.endHandler.bind(this), ThemeSupportsPassive ? { passive: true } : false);
        document.body.addEventListener('touchmove', this.onHandler.bind(this), ThemeSupportsPassive ? { passive: true } : false);
        document.body.addEventListener('mouseup', this.endHandler.bind(this));
        document.body.addEventListener('mousemove', this.onHandler.bind(this));
      }

      startHandler() {
        this.active = true;
        this.classList.add('is-scrolling');
      }

      endHandler() {
        this.active = false;
        this.classList.remove('is-scrolling');
      }

      onHandler(event) {
        if (!this.active) return;
        const _target = (event.touches && event.touches[0]) || event;
        let position = (this.layout === 'horizontal') ? _target.pageX - (this.getBoundingClientRect().left + window.scrollX) : _target.pageY - (this.getBoundingClientRect().top + window.scrollY);
        this.scrollIt(position);
      }

      scrollIt(position) {
        let edges = Number(this.edgePadding) / 2;
        let distance = (this.layout === 'horizontal') ? this.clientWidth : this.clientHeight;
        let percent = (Math.max(edges, (Math.min(position, (distance - edges)))) * 100) / distance;
        this.style.setProperty('--percent', percent + '%');
      }
    }
  );
}