if (!customElements.get('mega-menu')) {
  customElements.define(
    'mega-menu',
    class MegaMenu extends HTMLElement {
      constructor() {
        super();
        this.updateHeight = this.updateHeight.bind(this);
        this.scheduleHeightUpdate = this.scheduleHeightUpdate.bind(this);
        this.heightFrame = null;
      }

      static get observedAttributes() {
        return ['open'];
      }

      updateHeight() {
        const flyoutHeight = this.scrollHeight;

        if (flyoutHeight > 0) {
          this.style.setProperty('--flyout-height', `${flyoutHeight}px`);
        }

        const activePromotion = this.querySelector('.mega-menu__promotions .mega-menu__promotion-panel.is-active')
          || this.querySelector('.mega-menu__promotions');
        const promotionHeight = activePromotion?.getBoundingClientRect().height;

        if (promotionHeight > 0) {
          this.style.setProperty('--mega-menu-promo-height', `${promotionHeight}px`);
        }
      }

      scheduleHeightUpdate() {
        if (this.heightFrame !== null) return;
        this.heightFrame = requestAnimationFrame(() => {
          this.heightFrame = null;
          if (this.isConnected) this.updateHeight();
        });
      }

      connectedCallback() {
        window.addEventListener('resize', this.scheduleHeightUpdate, { passive: true });
      }

      loadContent() {
        const template = this.querySelector('.template-mega-menu');
        if (!template || this.hasAttribute('loaded')) return;
        const content = template.content.cloneNode(true);
        template.replaceWith(content);
        this.setAttribute('loaded', 'true');
        initializeMegaMenuPanels(this);
        this.scheduleHeightUpdate();
        this.dispatchEvent(new CustomEvent('mega-menu:loaded', {
          bubbles: true,
          detail: {
            menuElement: this,
            loadedAt: new Date().toISOString()
          }
        }));
      }

      attributeChangedCallback(name) {
        if (name !== 'open' || !this.hasAttribute('open')) return;

        if (this.hasAttribute('loaded')) {
          this.scheduleHeightUpdate();
        } else {
          this.loadContent();
        }
      }

      disconnectedCallback() {
        window.removeEventListener('resize', this.scheduleHeightUpdate);
        cancelAnimationFrame(this.heightFrame);
        this.heightFrame = null;
      }
    }
  );
}

function initializeMegaMenuPanels(megaMenu) {
  if (megaMenu.megaMenuPanelsInitialized) return;

  const triggers = Array.from(megaMenu.querySelectorAll("[data-mega-menu-trigger]"));
  const panels = Array.from(megaMenu.querySelectorAll("[data-mega-menu-panel]"));
  const promotions = Array.from(megaMenu.querySelectorAll("[data-mega-menu-promotion]"));
  if (!triggers.length || !panels.length) return;

  megaMenu.megaMenuPanelsInitialized = true;

  let activeMenuItem = null;

  // Panels share one scrollable container (.mega-menu__featured-panels), so the
  // scroll position of the previous tab would carry over to the next one.
  const resetPanelScroll = (panel) => {
    let node = panel.parentElement;
    while (node && node !== megaMenu) {
      if (node.scrollHeight > node.clientHeight && getComputedStyle(node).overflowY !== 'visible') {
        node.scrollTop = 0;
        return;
      }
      node = node.parentElement;
    }
  };

  const activatePanel = (menuItem) => {
    const changed = menuItem !== activeMenuItem;
    activeMenuItem = menuItem;

    triggers.forEach((trigger) => {
      const isActive = trigger.dataset.megaMenuTrigger === menuItem;
      trigger.setAttribute("aria-expanded", String(isActive));
      trigger.closest(".mega-menu__category-item")?.classList.toggle("is-active", isActive);
    });

    panels.forEach((panel) => {
      const isActive = panel.dataset.megaMenuPanel === menuItem;
      panel.classList.toggle("is-active", isActive);
      panel.hidden = !isActive;
      if (isActive && changed) resetPanelScroll(panel);
    });

    promotions.forEach((promotion) => {
      const isActive = promotion.dataset.megaMenuPromotion === menuItem;
      promotion.classList.toggle("is-active", isActive);
      promotion.hidden = !isActive;
    });

    megaMenu.scheduleHeightUpdate?.();
  };

  triggers.forEach((trigger) => {
    const activate = () => activatePanel(trigger.dataset.megaMenuTrigger);
    trigger.addEventListener("click", (event) => {
      event.preventDefault();
      activate();
    });
    trigger.addEventListener("focusin", activate);
  });

  const activeTrigger = triggers.find((trigger) => trigger.getAttribute("aria-expanded") === "true") || triggers[0];
  activatePanel(activeTrigger.dataset.megaMenuTrigger);
}

function buildMenuItemIndex(root) {
  const menuItems = new Map();
  root.querySelectorAll('.header__inline-menu a[data-menu-item]').forEach((link) => {
    const menuItem = link.dataset.menuItem;
    if (!menuItem || menuItems.has(menuItem)) return;

    menuItems.set(menuItem, {
      link,
      menu: link.closest('header-menu')
    });
  });

  return menuItems;
}

function createHeaderMenu(link) {
  const listItem = link.closest('li[role="listitem"]');
  if (!listItem) return null;

  if (!link.querySelector(':scope > .icon-caret')) {
    link.insertAdjacentHTML('beforeend', '<svg class="icon icon-caret" aria-hidden="true" focusable="false"><use href="#icon-menu-caret"></use></svg>');
  }

  const menu = document.createElement('header-menu');
  menu.className = 'header__menu header__menu--has-megamenu header__menu--has-icon block relative';
  menu.setAttribute('level', '1');
  menu.dataset.menuItem = link.dataset.menuItem || '';

  listItem.insertBefore(menu, link);
  menu.appendChild(link);

  return menu;
}

function resetMenuContent(menu) {
  menu.querySelector(':scope > .header__submenu')?.remove();
  menu.querySelector(':scope > mega-menu:not([data-menu-group-item])')?.remove();
}

function applyMegaMenuState(menu, megaMenu) {
  menu.classList.remove('style-1', 'style-2', 'style-3', 'style-4');
  if (megaMenu.dataset.megaMenuStyle) menu.classList.add(megaMenu.dataset.megaMenuStyle);
}

function bindMegaMenuLoad(menu, megaMenu) {
  if (megaMenu.hasAttribute('loaded') || megaMenu.hasAttribute('data-load-bound')) return;
  megaMenu.setAttribute('data-load-bound', '');

  const events = ['pointerenter', 'focusin', 'touchstart', 'click'];
  const load = () => {
    events.forEach((eventName) => menu.removeEventListener(eventName, load));
    megaMenu.removeAttribute('data-load-bound');
    megaMenu.setAttribute('open', '');
  };

  events.forEach((eventName) => menu.addEventListener(eventName, load, {
    once: true,
    passive: eventName === 'pointerenter' || eventName === 'touchstart'
  }));
}

function loadMegaMenu() {
  const megaMenus = document.querySelectorAll('mega-menu[data-menu-group-item]');
  if (!megaMenus.length) return;

  const menuItemIndex = buildMenuItemIndex(document);

  megaMenus.forEach((megaMenu) => {
    const menuItem = megaMenu.dataset.menuGroupItem;
    if (!menuItem) return;

    const target = menuItemIndex.get(menuItem);
    if (!target?.link) return;

    let targetMenu = target.menu;
    if (!targetMenu) {
      targetMenu = createHeaderMenu(target.link);
      if (!targetMenu) return;
      target.menu = targetMenu;
    }

    if (megaMenu.parentElement !== targetMenu) {
      resetMenuContent(targetMenu);
      targetMenu.appendChild(megaMenu);
    }

    applyMegaMenuState(targetMenu, megaMenu);
    megaMenu.hidden = false;
    if (megaMenu.hasAttribute("loaded")) initializeMegaMenuPanels(megaMenu);
    bindMegaMenuLoad(targetMenu, megaMenu);

    if (typeof Shopify !== 'undefined' && Shopify.designMode && !megaMenu.hasAttribute('loaded')) {
      megaMenu.setAttribute('open', '');
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', loadMegaMenu, { once: true });
} else {
  loadMegaMenu();
}

document.addEventListener('shopify:section:load', loadMegaMenu);

// DEBUG: keep the first mega menu open for styling/inspection. Remove before going live.
const MEGA_MENU_DEBUG = false;

function debugOpenFirstMegaMenu() {
  if (!MEGA_MENU_DEBUG) return;

  const megaMenu = document.querySelector('mega-menu[data-menu-group-item]');
  const headerMenu = megaMenu?.closest('header-menu');
  if (!megaMenu || !headerMenu) return;

  // Render the template content and initialize panels.
  megaMenu.setAttribute('open', '');

  // Prevent hover-out, click-outside and Escape from closing it while debugging.
  headerMenu.closeMenu = () => {};

  const open = () => {
    if (typeof headerMenu.openMenu === 'function') {
      headerMenu.openMenu();
    } else {
      headerMenu.classList.add('active');
    }
  };

  customElements.whenDefined('header-menu').then(() => requestAnimationFrame(open));
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', debugOpenFirstMegaMenu, { once: true });
} else {
  debugOpenFirstMegaMenu();
}

document.addEventListener('shopify:section:load', debugOpenFirstMegaMenu);