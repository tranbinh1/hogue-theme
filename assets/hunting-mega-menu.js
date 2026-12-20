if (!customElements.get('hunting-mega-menu-drawer')) {
  customElements.define(
    'hunting-mega-menu-drawer',
    class HuntingMegaMenuDrawer extends HTMLElement {
      constructor() {
        super();
        this.activeTrigger = null;
        this.closeTimer = null;
        this.didLockScroll = false;
        this.triggerHandlers = new Map();
        this.onClick = this.onClick.bind(this);
        this.onTabFocusIn = this.onTabFocusIn.bind(this);
        this.onKeyDown = this.onKeyDown.bind(this);
      }

      connectedCallback() {
        this.tabs = Array.from(this.querySelectorAll('[data-hunting-drawer-tab]'));
        this.panels = Array.from(this.querySelectorAll('[data-hunting-drawer-panel]'));
        this.panel = this.querySelector('.hunting-mega-drawer__panel');
        this.closeButton = this.querySelector('.hunting-mega-drawer__close');

        this.tabs.forEach((tab) => {
          const menuItem = tab.dataset.huntingDrawerTab;
          const trigger = document.querySelector(
            `.header__inline-menu a[data-menu-item="${CSS.escape(menuItem)}"]`
          );
          if (!trigger) return;

          const headerMenu = trigger.closest('header-menu');
          headerMenu?.classList.add('header__menu--hunting-drawer');
          headerMenu?.querySelector(':scope > .header__submenu')?.remove();
          trigger.setAttribute('aria-haspopup', 'dialog');
          trigger.setAttribute('aria-controls', this.id);
          trigger.setAttribute('aria-expanded', 'false');

          const onClick = (event) => {
            event.preventDefault();
            this.open(menuItem, trigger);
          };
          trigger.addEventListener('click', onClick);
          this.triggerHandlers.set(trigger, { onClick });
        });

        this.addEventListener('click', this.onClick);
        this.addEventListener('focusin', this.onTabFocusIn);
        document.addEventListener('keydown', this.onKeyDown);
      }

      disconnectedCallback() {
        clearTimeout(this.closeTimer);
        this.triggerHandlers.forEach((handlers, trigger) => {
          trigger.removeEventListener('click', handlers.onClick);
        });
        this.triggerHandlers.clear();
        this.removeEventListener('click', this.onClick);
        this.removeEventListener('focusin', this.onTabFocusIn);
        document.removeEventListener('keydown', this.onKeyDown);
        if (this.didLockScroll) this.unlockScroll();
        document.documentElement.classList.remove('hunting-mega-menu-open');
      }

      onTabFocusIn(event) {
        const tab = event.target.closest('[data-hunting-drawer-tab]');
        if (tab && this.contains(tab)) this.activate(tab.dataset.huntingDrawerTab);
      }

      onClick(event) {
        const tab = event.target.closest('[data-hunting-drawer-tab]');
        if (tab && this.contains(tab)) {
          event.preventDefault();
          this.activate(tab.dataset.huntingDrawerTab);
          return;
        }

        if (event.target.closest('[data-hunting-drawer-close]')) {
          this.close();
        }
      }

      onKeyDown(event) {
        if (event.key === 'Escape' && this.classList.contains('is-open')) {
          this.close();
        }
      }

      activate(menuItem) {
        this.tabs.forEach((tab) => {
          const isActive = tab.dataset.huntingDrawerTab === menuItem;
          tab.classList.toggle('is-active', isActive);
          tab.setAttribute('aria-selected', String(isActive));
        });

        this.panels.forEach((panel) => {
          const isActive = panel.dataset.huntingDrawerPanel === menuItem;
          panel.classList.toggle('is-active', isActive);
          panel.hidden = !isActive;
        });

        this.triggerHandlers.forEach((handler, trigger) => {
          trigger.setAttribute(
            'aria-expanded',
            String(trigger.dataset.menuItem === menuItem && this.classList.contains('is-open'))
          );
        });

        const body = this.querySelector('.hunting-mega-drawer__body');
        if (body) body.scrollTop = 0;
      }

      open(menuItem, trigger) {
        clearTimeout(this.closeTimer);
        this.activeTrigger = trigger;
        this.hidden = false;
        this.lockScroll();
        document.documentElement.classList.add('hunting-mega-menu-open');

        // Force a reflow so the open transition has a rendered start state.
        void this.panel?.offsetWidth;

        this.classList.add('is-open');
        this.activate(menuItem);
        this.closeButton?.focus({ preventScroll: true });
        if (typeof trapFocus === 'function' && this.panel) {
          trapFocus(this.panel, this.closeButton || this.panel);
        }
      }

      close() {
        if (!this.classList.contains('is-open')) return;

        this.classList.remove('is-open');
        if (typeof removeTrapFocus === 'function') removeTrapFocus();
        this.triggerHandlers.forEach((handler, trigger) => {
          trigger.setAttribute('aria-expanded', 'false');
        });
        this.unlockScroll();
        document.documentElement.classList.remove('hunting-mega-menu-open');

        const trigger = this.activeTrigger;
        this.closeTimer = setTimeout(() => {
          this.hidden = true;
          this.panels.forEach((panel) => {
            panel.hidden = true;
            panel.classList.remove('is-active');
          });
          trigger?.focus({ preventScroll: true });
          this.activeTrigger = null;
        }, 300);
      }

      lockScroll() {
        if (this.didLockScroll) return;
        this.didLockScroll = true;
        document.documentElement.classList.add('hunting-mega-menu-scroll-locked');
      }

      unlockScroll() {
        if (!this.didLockScroll) return;
        this.didLockScroll = false;
        document.documentElement.classList.remove('hunting-mega-menu-scroll-locked');
      }
    }
  );
}
