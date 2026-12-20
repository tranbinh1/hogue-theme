if (!customElements.get('shoppable-video')) {
  customElements.define(
    'shoppable-video',
    class ShoppableVideo extends HTMLElement {
      constructor() {
        super();
        this.productsInfoArr = this.dataset.itemTimes.split(',').map(Number) || [];
        this.loadVideoOnInteraction = this.dataset.loadOnInteraction !== 'false';
        this.lastScrolledToProductIndex = null;
        this.rewindButtonsListeners = [];
        this.isTouching = false;
        this.startX = 0;
        this.startY = 0;
        this.scrollLeftStart = 0;
        this.scrollTopStart = 0;
        this.lastScrollLeft = 0;
        this.dominantProductIndex = 0;
        this.scrollTimeout = null;
        this.touchEnded = false;
      }

      get products() {
        return this._products = this._products || Array.from(this.querySelectorAll('.shoppable-video__product'))
      }

      get controlButton() {
        return this.querySelector('.shoppable-video__control-button')
      }

      get rewindButtons() {
        return this._rewindButtons = this._rewindButtons || Array.from(this.querySelectorAll('.shoppable-video__rewind-button'))
      }

      get emptyProduct() {
        return this.querySelector('.shoppable-video__empty-product')
      }

      get productsContainer() {
        return this.querySelector('.shoppable-video__products')
      }

      get posterElement() {
        return this.querySelector('[id^="Deferred-Poster-"]')
      }

      connectedCallback() {
        createObserver({
          element: this,
          callback: this.init.bind(this),
          threshold: 0
        });
      }

      disconnectedCallback() {
        this.removeEventListeners();
      }

      init() {
        // Keep the video inside the template until the user interacts with it.
        this.calculateEmptyProductWidth();
        this.onPosterClick = this.onPosterClick.bind(this);
        this.togglePlayPause = this.togglePlayPause.bind(this);
        this.toggleVideoIcon = this.toggleVideoIcon.bind(this);
        this.playVideo = this.playVideo.bind(this);
        this.updateScrollPosition = this.updateScrollPosition.bind(this);
        this.throttleUpdateScroll = this.throttle(this.updateScrollPosition, 250);
        this.checkDominantProductElement = this.checkDominantProductElement.bind(this);
        this.handleScrollAndUpdateVideoPosition = this.handleScrollAndUpdateVideoPosition.bind(this);
        this.handleTouchEnd = this.handleTouchEnd.bind(this);
        this.handleTouchStart = this.handleTouchStart.bind(this);
        this.addEventListeners();
        if (!this.loadVideoOnInteraction) this.loadVideo();
      }

      addEventListeners() {
        this.posterElement?.addEventListener('click', this.onPosterClick);
        this.controlButton?.addEventListener('click', this.togglePlayPause);
        this.video?.addEventListener('timeupdate', this.throttleUpdateScroll);
        this.video?.addEventListener('play', this.toggleVideoIcon);
        this.video?.addEventListener('pause', this.toggleVideoIcon);
        this.productsContainer.addEventListener('touchstart', this.handleTouchStart);
        this.productsContainer.addEventListener('scroll', this.handleScrollAndUpdateVideoPosition);
        this.productsContainer.addEventListener('touchmove', this.handleScrollAndUpdateVideoPosition);
        this.productsContainer.addEventListener('touchend', this.handleTouchEnd);
        this.rewindButtons.forEach((button) => button.addEventListener('click', this.clickRewindButton.bind(this)));
      }

      removeEventListeners() {
        this.posterElement?.removeEventListener('click', this.onPosterClick);
        this.controlButton?.removeEventListener('click', this.togglePlayPause);
        this.video?.removeEventListener('click', this.togglePlayPause);
        this.video?.removeEventListener('timeupdate', this.throttleUpdateScroll);
        this.video?.removeEventListener('play', this.toggleVideoIcon);
        this.video?.removeEventListener('pause', this.toggleVideoIcon);
        this.productsContainer.removeEventListener('touchstart', this.handleTouchStart);
        this.productsContainer.removeEventListener('scroll', this.handleScrollAndUpdateVideoPosition);
        this.productsContainer.removeEventListener('touchend', this.handleTouchEnd);
        this.rewindButtons.forEach((button => button.removeEventListener('click', this.clickRewindButton.bind(this))));
      }

      loadVideo() {
        if (this.video) return this.video;

        const templateElement = this.querySelector("template");
        if (templateElement) {
          templateElement.replaceWith(templateElement.content.firstElementChild.cloneNode(true));
        }

        this.video = this.querySelector("video");
        if (!this.video) return null;

        this.video.addEventListener("timeupdate", this.throttleUpdateScroll);
        this.video.addEventListener("play", this.toggleVideoIcon);
        this.video.addEventListener("pause", this.toggleVideoIcon);
        this.controlButton?.classList.toggle("shoppable-video__control-button--play", false);
        this.controlButton?.classList.toggle("shoppable-video__control-button--pause", true);
        this.setAttribute("loaded", "true");

        return this.video;
      }

      onPosterClick(event) {
        event.preventDefault();
        event.stopPropagation();
        const video = this.loadVideo();
        if (!video) return;
        video.paused || video.ended ? video.play() : video.pause();
      }

      handleTouchStart(event) {
        this.video?.pause();
        this.isTouching = true;
        this.startX = event.touches[0].pageX;
        this.startY = event.touches[0].pageY;
        this.scrollLeftStart = this.productsContainer.scrollLeft;
        this.scrollTopStart = this.productsContainer.scrollTop;
      }

      handleTouchEnd() {
        this.touchEnded = true;
      }

      handleScrollAndUpdateVideoPosition() {
        if (this.scrollTimeout) clearTimeout(this.scrollTimeout);
        const currentScrollLeft = this.productsContainer.scrollLeft;
        const scrolledRight = currentScrollLeft > this.lastScrollLeft;
        const scrolledLeft = currentScrollLeft < this.lastScrollLeft;
        this.lastScrollLeft = currentScrollLeft;
        this.checkDominantProductElement(scrolledRight, scrolledLeft);
        if (this.isTouching) {
          this.scrollTimeout = setTimeout(() => {
            const startSecond = this.productsInfoArr[this.dominantProductIndex];
            this.lastScrolledToProductIndex = this.dominantProductIndex - 1;
            if (this.video) {
              this.video.currentTime = startSecond;
              this.video.play();
            }
          }, 250);
        }
      }

      checkDominantProductElement() {
        let dominantProductIndex = -1;
        let maxVisibleWidth = -1;
        this.products.forEach((product, index) => {
          const { left, right } = product.getBoundingClientRect();
          const containerRect = this.productsContainer.getBoundingClientRect();
          const visibleWidth = Math.min(containerRect.right, right) - Math.max(containerRect.left, left);
          if (visibleWidth > maxVisibleWidth) {
            maxVisibleWidth = visibleWidth;
            dominantProductIndex = index;
          }
        });
        if (maxVisibleWidth / this.productsContainer.offsetWidth > 0.2) {
          this.dominantProductIndex = dominantProductIndex;
        }
      }

      calculateEmptyProductWidth() {
        const firstProductWidth = this.products[1].offsetWidth;
        this.spacing = parseFloat(window.getComputedStyle(this.productsContainer).getPropertyValue('gap') || window.getComputedStyle(this.productsContainer).getPropertyValue('grid-gap'));
        this.emptyProduct.style.width = `calc(100% - ${firstProductWidth}px - ${this.spacing}px)`;
      }

      setContainerMargin() {
        let maxHeight = 0;
        this.products.forEach(element => {
          const elementHeight = element.offsetHeight;
          if (elementHeight > maxHeight) maxHeight = elementHeight;
        });
        const marginValue = window.innerWidth > 1033 ? 46 : 34;
        this.productsContainer.style.marginTop = `-${maxHeight + marginValue}px`;
      }

      togglePlayPause(event) {
        event.preventDefault();
        const video = this.loadVideo();
        if (!video) return;
        video.paused || video.ended ? video.play() : video.pause();
      }

      toggleVideoIcon() {
        const isPlaying = !this.video.paused;
        this.controlButton.classList.toggle('shoppable-video__control-button--play', isPlaying);
        this.controlButton.classList.toggle('shoppable-video__control-button--pause', !isPlaying);
      }

      playVideo() {
        if (this.video && (this.video.paused || this.video.ended)) this.video.play();
      }

      updateScrollPosition() {
        const currentTime = this.video.currentTime,
          isMobile = window.innerWidth <= 550;
        if (this.isTouching = !1, currentTime < 1 && currentTime > 0 && this.lastScrolledToProductIndex !== 0) {
          this.lastScrolledToProductIndex = 0;
          this.productsContainer.scrollTo({
            left: 0,
            behavior: 'smooth'
          });
          return
        }
        for (let i = this.lastScrolledToProductIndex || 0; i < this.productsInfoArr.length; i++) {
          const itemTime = Number(this.productsInfoArr[i]),
            shouldScrollMove = currentTime > itemTime && currentTime < itemTime + 1;
          let nextScrollPosition;
          if (isMobile ? nextScrollPosition = this.products[i].offsetLeft - 10 : nextScrollPosition = this.products[i].offsetLeft + this.products[i].offsetWidth - this.productsContainer.offsetWidth + 20, nextScrollPosition = Math.max(nextScrollPosition, 0), shouldScrollMove && Math.abs(this.productsContainer.scrollLeft - nextScrollPosition) > 1) {
            this.lastScrolledToProductIndex = i;
            const clampedNextScrollPosition = Math.min(nextScrollPosition, this.productsContainer.scrollWidth - this.productsContainer.clientWidth), startPosition = this.productsContainer.scrollLeft;
            this.animateScroll(startPosition, clampedNextScrollPosition, 250);
            break
          }
        }
      }

      throttle(func, limit) {
        let inThrottle;
        return function () {
          const args = arguments,
            context = this;
          inThrottle || (func.apply(context, args), inThrottle = !0, setTimeout(() => inThrottle = !1, limit))
        }
      }

      animateScroll(startPosition, endPosition, duration) {
        const start = performance.now(),
        animate = time => {
          const timeElapsed = time - start,
            progress = Math.min(timeElapsed / duration, 1),
            currentPosition = startPosition + (endPosition - startPosition) * this.easeOutSine(progress);
          this.productsContainer.scrollLeft = currentPosition;
          timeElapsed < duration ? requestAnimationFrame(animate) : this.productsContainer.scrollLeft = endPosition;
        };
        requestAnimationFrame(animate);
      }

      clickRewindButton(event) {
        event.preventDefault();
        const video = this.loadVideo();
        if (!video) return;
        const button = event.currentTarget;        
        const productIndex = button.dataset.productIndex,
          startSecond = this.productsInfoArr[productIndex];
        video.currentTime = startSecond;
        video.play();
        this.animateScrollToNextProduct(productIndex);
      }

      animateScrollToNextProduct(productIndex) {
        const productWidth = this.products[productIndex]?.offsetWidth,
          nextScrollPosition = (Number(this.productsInfoArr[productIndex]) + 1) * (productWidth + this.spacing),
          maxScrollLeft = this.productsContainer.scrollWidth - this.productsContainer.clientWidth,
          clampedNextScrollPosition = Math.min(nextScrollPosition, maxScrollLeft),
          startPosition = this.productsContainer.scrollLeft;
        this.animateScroll(startPosition, clampedNextScrollPosition, 250);
        this.lastScrolledToProductIndex = productIndex;
      }

      easeOutSine(t) {
        return Math.sin(t * Math.PI / 2)
      }
    }
  );
}