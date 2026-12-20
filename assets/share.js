if (!customElements.get('share-buttons')) {
  customElements.define(
    'share-buttons',
    class ShareButton extends HTMLElement {
      constructor() {
        super();

        this.shareButton = this.querySelector('button[name="link"]');
        this.copyButton = this.querySelector('button[name="copy"]');
        this.urlToShare = this.dataset.url;
        this.copiedText = this.dataset.copiedText;

        if (navigator.share) {
          this.shareButton.classList.remove('hidden');
          this.copyButton.classList.add('hidden');
        }

        this.querySelectorAll('button').forEach((button) => button.addEventListener('click', this.onButtonClick.bind(this)));
      }

      onButtonClick (event) {
        switch (event.currentTarget.getAttribute('name')) {
          case 'copy':
            navigator.clipboard.writeText(this.urlToShare);
            this.handleMessage(this.copiedText);
            break;
          default:
            navigator.share({ url: this.urlToShare, title: document.title });
        }
      }

      updateUrl(url) {
        this.urlToShare = url;
      }

      handleMessage(message = false) {
        if (message == false) return;
        this.alert = this.alert || this.querySelector(`[id^="Alert-Info-"]`) || document.querySelector(`[id="Alert-Info"]`);
        if (!this.alert) return;
        this.alert.show(message, { type: 'info', duration: ON_VISIBLE_DEBOUNCE_TIMER });
      }
    }
  );
}

if (!customElements.get('share-links')) {
  customElements.define(
    'share-links',
    class ShareLinks extends HTMLElement {
      constructor() {
        super();
        this.copiedText = this.dataset.copiedText;
        this.querySelectorAll('button').forEach((button) => button.addEventListener('click', this.onButtonClick.bind(this)));
      }

      onButtonClick (event) {
        this.urlToShare = event.currentTarget.dataset.url;

        switch (event.currentTarget.getAttribute('name')) {
          case 'copy':
            navigator.clipboard.writeText(this.urlToShare);
            this.handleMessage(this.copiedText);
            break;
          default:
            window.open(this.urlToShare, '_blank');
        }
      }

      handleMessage(message = false) {
        if (message == false) return;
        this.alert = this.alert || this.querySelector(`[id^="Alert-Info-"]`) || document.querySelector(`[id="Alert-Info"]`);
        if (!this.alert) return;
        this.alert.show(message, { type: 'info', duration: ON_VISIBLE_DEBOUNCE_TIMER });
      }
    }
  );
}