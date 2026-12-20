if (!customElements.get('newsletter-popup-opener')) {
  customElements.define(
    'newsletter-popup-opener',
    class NewsletterPopupOpener extends HTMLElement {
      constructor() {
        super();
        const button = this.querySelector('button');
        if (!button) return;
        button.addEventListener('click', () => {
          const modal = document.querySelector(this.getAttribute('data-newsletter-modal'));
          if (modal) modal.show(button);
        });
      }
    }
  );
}

if (!customElements.get('newsletter-popup')) {
  customElements.define(
    'newsletter-popup',
    class NewsletterPopup extends ModalDialog {
      constructor() {
        super();
        this.moved = true;
        this.checked = false;
        if (this.isCaptchaContext()) return;
        if (Shopify && Shopify.designMode) return;
        this.delay = parseInt(this.dataset.delay);
        this.expiresDate = parseInt(this.dataset.frequency);
        if (getCookie('newsletter-popup') === '') this.checked = true;
        this.checked === true && this.show();
        this.addEventListener('keyup', (event) => event.code === 'Escape' && this.hide());
      }

      connectedCallback() {
       // code here
      }

      disconnectedCallback() {
        // code here
      }

      isCaptchaContext() {
        const { pathname, search } = window.location;
        if (pathname.includes('/challenge')) return true;
        if (document.querySelector('iframe[src*="hcaptcha.com"], .h-captcha, [data-hcaptcha], #cf-challenge-running')) return true;
        if (/\bform_key=/.test(search) && /\breturn_path=/.test(search)) return true;
        return false;
      }

      show(triggeredBy) {
        if (triggeredBy) this.delay = 0;
        this.checked = false;
        super.show(triggeredBy);
      }

      hide() {
        super.hide();
        setCookie('newsletter-popup', 'closed', this.expiresDate);
      }
    }
  );
}