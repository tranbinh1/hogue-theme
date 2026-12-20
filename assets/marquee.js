if (!customElements.get('marquee-component')) {
  customElements.define(
  'marquee-component',
    class MarqueeComponent extends HTMLElement {
      static ANIMATION_OPTIONS = {
        duration: 250,
      };

      static animateDebounce(fn, wait) {
        let timeout;

        const wrapped = (...args) => {
          clearTimeout(timeout);
          timeout = setTimeout(() => fn(...args), wait);
        };

        wrapped.cancel = () => {
          clearTimeout(timeout);
        };

        return wrapped;
      }

      static animateValue({
        from,
        to,
        duration,
        onUpdate,
        easing = (t) => t * t * (3 - 2 * t),
        onComplete,
      }) {
        const startTime = performance.now();
        let cancelled = false;
        let currentValue = from;

        function animate(currentTime) {
          if (cancelled) return;

          const elapsed = currentTime - startTime;
          const progress = Math.min(elapsed / duration, 1);
          const easedProgress = easing(progress);
          currentValue = from + (to - from) * easedProgress;

          onUpdate(currentValue);

          if (progress < 1) {
            requestAnimationFrame(animate);
          } else if (typeof onComplete === 'function') {
            onComplete();
          }
        }

        requestAnimationFrame(animate);

        return {
          get current() {
            return currentValue;
          },
          cancel() {
            cancelled = true;
          },
        };
      }

      constructor() {
        super();
        this.animation = null;
        this.marqueeWidth = null;
        this.isInitialized = false;

        this.handleResize = MarqueeComponent.animateDebounce(async () => {
          const { numberOfCopies: newNumberOfCopies, isHorizontalResize } = await this.queryNumberOfCopies();
          if (!isHorizontalResize) return;

          const currentNumberOfCopies = this.marqueeItems.length;
          const speed = this.calculateSpeed(newNumberOfCopies);

          if (newNumberOfCopies > currentNumberOfCopies) {
            this.addRepeatedItems(newNumberOfCopies - currentNumberOfCopies);
          } else if (newNumberOfCopies < currentNumberOfCopies) {
            this.removeRepeatedItems(currentNumberOfCopies - newNumberOfCopies);
          }

          this.duplicateContent();
          this.setSpeed(speed);
          this.restartAnimation();
        }, 250);

        this.slowDown = MarqueeComponent.animateDebounce(() => {
          if (this.animation) return;

          const animation = this.wrapper.getAnimations()[0];
          if (!animation) return;

          this.animation = MarqueeComponent.animateValue({
            ...MarqueeComponent.ANIMATION_OPTIONS,
            from: 1,
            to: 0,
            onUpdate: (value) => animation.updatePlaybackRate(value),
            onComplete: () => {
              this.animation = null;
            },
          });
        }, MarqueeComponent.ANIMATION_OPTIONS.duration);

        this.speedUp = this.speedUp.bind(this);

        this.isTouchPaused = false;
        this.touchStart = null;
        this.suppressLinkClick = false;
        this.handlePointerDown = this.handlePointerDown.bind(this);
        this.handlePointerUp = this.handlePointerUp.bind(this);
        this.handlePointerCancel = this.handlePointerCancel.bind(this);
        this.handlePointerEnter = this.handlePointerEnter.bind(this);
        this.handlePointerLeave = this.handlePointerLeave.bind(this);
        this.handleClick = this.handleClick.bind(this);
        this.handleOutsidePointerDown = this.handleOutsidePointerDown.bind(this);
      }

      handlePointerEnter(event) {
        // Touch: pointerenter/leave fire together on tap; pausing is handled by tap toggle.
        if (event.pointerType === 'touch') return;
        this.slowDown();
      }

      handlePointerLeave(event) {
        if (event.pointerType === 'touch') return;
        this.speedUp();
      }

      // Tap detection uses pointerdown/up instead of click: iOS Safari doesn't
      // reliably fire click on non-interactive elements.
      handlePointerDown(event) {
        if (event.pointerType !== 'touch') {
          this.touchStart = null;
          return;
        }
        this.touchStart = { x: event.clientX, y: event.clientY, time: performance.now() };
      }

      handlePointerUp(event) {
        const start = this.touchStart;
        this.touchStart = null;
        if (event.pointerType !== 'touch' || !start) return;

        const moved = Math.hypot(event.clientX - start.x, event.clientY - start.y);
        if (moved > 10 || performance.now() - start.time > 500) return;

        const link = event.target.closest?.('a[href]');

        if (this.isTouchPaused) {
          // Second tap on a link follows it (default); elsewhere it resumes.
          if (!link) this.resumeFromTouch();
        } else {
          // First tap only pauses; block the link click that follows.
          this.suppressLinkClick = Boolean(link);
          this.pauseFromTouch();
        }
      }

      handlePointerCancel() {
        this.touchStart = null;
      }

      handleClick(event) {
        if (!this.suppressLinkClick) return;
        this.suppressLinkClick = false;
        if (event.target.closest?.('a[href]')) event.preventDefault();
      }

      handleOutsidePointerDown(event) {
        if (this.contains(event.target)) return;
        this.resumeFromTouch();
      }

      pauseFromTouch() {
        const animation = this.wrapper.getAnimations()[0];
        if (!animation) return;

        const from = this.animation?.current ?? animation.playbackRate;
        this.animation?.cancel();
        this.isTouchPaused = true;

        this.animation = MarqueeComponent.animateValue({
          ...MarqueeComponent.ANIMATION_OPTIONS,
          from,
          to: 0,
          onUpdate: (value) => animation.updatePlaybackRate(value),
          onComplete: () => {
            this.animation = null;
          },
        });

        document.addEventListener('pointerdown', this.handleOutsidePointerDown, true);
      }

      resumeFromTouch() {
        this.isTouchPaused = false;
        document.removeEventListener('pointerdown', this.handleOutsidePointerDown, true);
        this.speedUp();
      }

      get wrapper() {
        return this._wrapper || (this._wrapper = this.querySelector('[ref="wrapper"]'));
      }

      get content() {
        return this._content || (this._content = this.querySelector('[ref="content"]'));
      }

      get marqueeItems() {
        if (!this.content) return [];
        return Array.from(this.content.querySelectorAll(':scope > [ref="marqueeItems[]"]'));
      }

      get clonedContent() {
        const lastChild = this.wrapper?.lastElementChild;
        return this.content && this.content !== lastChild ? lastChild : null;
      }

      async connectedCallback() {
        if (!this.wrapper || !this.content) return;

        if (!this.isInitialized) {
          const items = this.marqueeItems;
          if (!items.length) return;

          const { numberOfCopies } = await this.queryNumberOfCopies();
          this.addRepeatedItems(Math.max(numberOfCopies - 1, 0));
          this.duplicateContent();
          this.setSpeed(this.calculateSpeed(numberOfCopies));
          this.isInitialized = true;
        }

        window.addEventListener('resize', this.handleResize);
        this.addEventListener('pointerenter', this.handlePointerEnter);
        this.addEventListener('pointerleave', this.handlePointerLeave);
        this.addEventListener('pointerdown', this.handlePointerDown);
        this.addEventListener('pointerup', this.handlePointerUp);
        this.addEventListener('pointercancel', this.handlePointerCancel);
        this.addEventListener('click', this.handleClick);
      }

      disconnectedCallback() {
        window.removeEventListener('resize', this.handleResize);
        this.removeEventListener('pointerenter', this.handlePointerEnter);
        this.removeEventListener('pointerleave', this.handlePointerLeave);
        this.removeEventListener('pointerdown', this.handlePointerDown);
        this.removeEventListener('pointerup', this.handlePointerUp);
        this.removeEventListener('pointercancel', this.handlePointerCancel);
        this.removeEventListener('click', this.handleClick);
        document.removeEventListener('pointerdown', this.handleOutsidePointerDown, true);
        this.isTouchPaused = false;
      }

      setSpeed(value) {
        this.style.setProperty('--marquee-speed', `${value}s`);
      }

      calculateSpeed(numberOfCopies) {
        const rawFactor = Number(this.getAttribute('data-speed-factor'));
        const speedFactor = Number.isFinite(rawFactor) && rawFactor > 0 ? rawFactor : 25;
        return Math.sqrt(Math.max(numberOfCopies, 1)) * speedFactor;
      }

      async queryNumberOfCopies() {
        return new Promise((resolve) => {
          const firstItem = this.marqueeItems[0];
          if (!firstItem) {
            setTimeout(() => resolve({ numberOfCopies: 1, isHorizontalResize: true }), 0);
            return;
          }

          const intersectionObserver = new IntersectionObserver(
            (entries) => {
              const firstEntry = entries[0];
              if (!firstEntry) return;
              intersectionObserver.disconnect();

              const { width: marqueeWidth } = firstEntry.rootBounds || this.getBoundingClientRect();
              const { width: marqueeItemsWidth } = firstEntry.boundingClientRect;

              const isHorizontalResize = this.marqueeWidth !== marqueeWidth;
              this.marqueeWidth = marqueeWidth;

              setTimeout(() => {
                resolve({
                  numberOfCopies: marqueeItemsWidth === 0 ? 1 : Math.ceil(marqueeWidth / marqueeItemsWidth),
                  isHorizontalResize,
                });
              }, 0);
            },
            { root: this }
          );

          intersectionObserver.observe(firstItem);
        });
      }

      restartAnimation() {
        const animations = this.wrapper.getAnimations();

        requestAnimationFrame(() => {
          for (const animation of animations) {
            animation.currentTime = 0;
          }
        });
      }

      duplicateContent() {
        this.clonedContent?.remove();

        const clone = this.content.cloneNode(true);
        clone.setAttribute('aria-hidden', 'true');
        clone.removeAttribute('ref');

        this.wrapper.appendChild(clone);
      }

      addRepeatedItems(numberOfCopies) {
        const firstItem = this.marqueeItems[0];
        if (!firstItem) return;

        for (let i = 0; i < numberOfCopies; i++) {
          this.content.appendChild(firstItem.cloneNode(true));
        }
      }

      removeRepeatedItems(numberOfCopies) {
        const children = Array.from(this.content.children);
        const itemsToRemove = Math.min(numberOfCopies, children.length - 1);

        for (let i = 0; i < itemsToRemove; i++) {
          this.content.lastElementChild?.remove();
        }
      }

      speedUp() {
        this.slowDown.cancel();

        const animation = this.wrapper.getAnimations()[0];
        if (!animation || animation.playbackRate === 1) return;

        const from = this.animation?.current ?? 0;
        this.animation?.cancel();

        this.animation = MarqueeComponent.animateValue({
          ...MarqueeComponent.ANIMATION_OPTIONS,
          from,
          to: 1,
          onUpdate: (value) => animation.updatePlaybackRate(value),
          onComplete: () => {
            this.animation = null;
          },
        });
      }
    }
  )
}
