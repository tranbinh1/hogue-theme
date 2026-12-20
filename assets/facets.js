class FacetFiltersForm extends HTMLElement {
  constructor() {
    super();
    this.onActiveFilterClick = this.onActiveFilterClick.bind(this);
    this.debouncedOnSubmit = debounce((event) => this.onSubmitHandler(event), 800);
    const facetForm = this.querySelector('form');
    facetForm.addEventListener('input', this.debouncedOnSubmit.bind(this));
    const facetWrapper = this.querySelector('#FacetsWrapperDesktop');
    if (facetWrapper) facetWrapper.addEventListener('keyup', onKeyUpEscape);
  }

  static setListeners() {
    const onHistoryChange = (event) => {
      const searchParams = event.state ? event.state.searchParams : FacetFiltersForm.searchParamsInitial;
      if (searchParams === FacetFiltersForm.searchParamsPrev) return;
      FacetFiltersForm.renderPage(searchParams, null, false);
    };
    window.addEventListener('popstate', onHistoryChange);
  }

  static renderPage(searchParams, event, updateURLHash = true) {
    if (window.HogueHunting?.active()) searchParams = window.HogueHunting.search(searchParams);
    FacetFiltersForm.searchParamsPrev = searchParams;
    const sections = FacetFiltersForm.getSections();
    sections.forEach((section) => {
      const url = `${window.location.pathname}?section_id=${section.section}&${searchParams}`;
      const loadingOverlays = document.querySelectorAll(`#LoadingOverlay-${section.section}`);
      const filterDataUrl = (element) => element.url === url;
      [...loadingOverlays].forEach((overlay) => overlay.enableLoading());
      FacetFiltersForm.filterData.some(filterDataUrl) ? FacetFiltersForm.renderSectionFromCache(filterDataUrl, event) : FacetFiltersForm.renderSectionFromFetch(url, event);
    });
    if (updateURLHash) FacetFiltersForm.updateURLHash(searchParams);
  }

  static beforeRenderSection() {
    const _target = document.querySelector('.collection') || document.getElementById('product-grid');
    if (!_target) return;
    let headerHeight = 0;
    const headerSticky = document.querySelector('sticky-header');
    if(headerSticky) headerHeight = headerSticky.clientHeight;
    headerHeight = Math.round(headerHeight) + 20;
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    const targetTop = _target.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({
      top: Math.max(0, targetTop - headerHeight),
      behavior: behavior
    });
  }

  static renderSectionFromFetch(url, event) {
    const sectionId = new URL(url, location.origin).searchParams.get('section_id') || 'product-grid';
    FacetFiltersForm.beforeRenderSection();
    FacetFiltersForm._controllers.get(sectionId)?.abort();
    const controller = new AbortController();
    FacetFiltersForm._controllers.set(sectionId, controller);
    fetch(url, { signal: controller.signal })
      .then((response) => response.text())
      .then((responseText) => {
        const html = responseText;
        const index = FacetFiltersForm.filterData.findIndex(element => element.url === url);
        if (index >= 0) {
          FacetFiltersForm.filterData[index].html = html;
        } else {
          FacetFiltersForm.filterData.push({ html, url });
        }
        if (FacetFiltersForm.filterData.length > 10) FacetFiltersForm.filterData.shift();
        FacetFiltersForm.renderFilters(html, event);
        FacetFiltersForm.renderResults(html);
        document.dispatchEvent(new CustomEvent('shopify:filter:change', { bubbles: true }));
      })
      .catch((err) => {
        if (err.name !== 'AbortError') console.error('[facets] fetch failed', err);
      });
  }

  static renderSectionFromCache(filterDataUrl, event) {
    FacetFiltersForm.beforeRenderSection();
    const html = FacetFiltersForm.filterData.find(filterDataUrl).html;
    FacetFiltersForm.renderFilters(html, event);
    FacetFiltersForm.renderResults(html);
  }

  static renderResults(html) {
    const parsedHTML = new DOMParser().parseFromString(html, 'text/html');
    const selectors = [
      `#ProductGridContainer`,
      `facet-filters-counter`,
      `#ResultsCounter`
    ];
    for (const selector of selectors) {
      const current = document.querySelector(selector);
      const updated = parsedHTML.querySelector(selector);
      if (!current || !updated) continue;
      current.innerHTML = updated.innerHTML;
    }
  }

  static renderFilters(html, event) {
    const parsedHTML = new DOMParser().parseFromString(html, 'text/html');
    const updates = parsedHTML.querySelectorAll('#FacetFiltersForm .js-filter, #FacetFiltersFormDrawer .js-filter');
    const currents = document.querySelectorAll('#FacetFiltersForm .js-filter, #FacetFiltersFormDrawer .js-filter');
    Array.from(currents).forEach((current) => {
      if (!Array.from(updates).some(({ id }) => current.id === id)) {
        current.remove();
      }
    });
    
    const matchesIndex = (element) => {
      const jsFilter = event?.target?.closest?.('.js-filter');
      if (!jsFilter) return false;
      const slotOf = (element) => element.closest('#FacetFiltersForm') ? 'form' : 'drawer';
      return element.dataset.index === jsFilter.dataset.index
        && element.dataset.type === jsFilter.dataset.type
        && slotOf(element) === slotOf(jsFilter);
    };

    const facetsToRender = Array.from(updates).filter((element) => !matchesIndex(element));
    const countsToRender = Array.from(updates).find(matchesIndex);
    facetsToRender.forEach((elementToRender, index) => {
      const currentElement = document.getElementById(elementToRender.id);
      if (currentElement) {
        currentElement.innerHTML = elementToRender.innerHTML;
      } else {
        if (index > 0) {
          const prev = facetsToRender[index - 1];
          const slotOf = (el) => el.closest('#FacetFiltersForm') ? 'form' : 'drawer';
          if (slotOf(elementToRender) === slotOf(prev)) {
            const prevInDom = document.getElementById(prev.id);
            if (prevInDom) {
              prevInDom.after(elementToRender);
              return
            }
          }
        }

        if (elementToRender.parentElement && elementToRender.parentElement.id) {
          const pid = elementToRender.parentElement.id;
          const parentSel = `#${(window.CSS && CSS.escape) ? CSS.escape(pid) : pid} .js-filter`;
          const anchor = document.querySelector(parentSel);
          if (anchor) {
            anchor.before(elementToRender);
          } else{
            document.getElementById(pid)?.appendChild(elementToRender);
          }
        }
      }
    });
    FacetFiltersForm.renderActiveFacets(parsedHTML);
    if (countsToRender && event?.target) {
      const targetFilter = event.target.closest('.js-filter');
      if (targetFilter) FacetFiltersForm.renderCounts(countsToRender, targetFilter);
    }
  }

  static renderActiveFacets(html) {
    const elementSelectors = ['.active-facets', '.total-results-facets'];
    elementSelectors.forEach((selector) => {
      const incomingElement = html.querySelector(selector);
      if (!incomingElement) return;
  
      const targetElements = document.querySelectorAll(selector);
      targetElements.forEach((element) => {
        element.innerHTML = incomingElement.innerHTML;
        element.classList.toggle('hidden', incomingElement.classList.contains('hidden'));
      });
    });
  }

  static renderCounts(source, target) {
    if (!source || !target) return;
    const selectors = [
      `.facets__selected`,
      `.facets__summary`
    ];
    for (let selector of selectors) {
      const current = target.querySelector(selector);
      const updated = source.querySelector(selector);
      if (!current || !updated) continue;
      current.outerHTML = updated.outerHTML
    }
  }

  static updateURLHash(searchParams) {
    history.pushState({ searchParams }, '', `${window.location.pathname}${searchParams && '?'.concat(searchParams)}`);
  }

  static getSections() {
    return [
      {
        section: document.getElementById('product-grid').dataset.id,
      },
    ];
  }

  createSearchParams(form) {
    const formData = new FormData(form);
    const gteValue = formData.get('filter.v.price.gte');
    const lteValue = formData.get('filter.v.price.lte');
    const rangeMin = form.querySelector('input[name="min"]')?.min || 0;
    const rangeMax = form.querySelector('input[name="max"]')?.max || 0;
    const toRemove = ['min', 'max', 'instant'];
    if (
      (gteValue === rangeMin && lteValue === rangeMax) || 
      (gteValue === '' && lteValue === '') ||
      (gteValue === rangeMin && lteValue === '') ||
      (gteValue === '' && lteValue === rangeMax)
    ) toRemove.push('filter.v.price.gte', 'filter.v.price.lte');
    toRemove.forEach(key => formData.delete(key));
    let params = new URLSearchParams(formData);
    return params.toString()
  }

  onSubmitForm(searchParams, event) {
    FacetFiltersForm.renderPage(searchParams, event);
  }

  onSubmitHandler(event) {
    event.preventDefault();
    if (event.target.matches('input[type="search"]')) {
      return;
    }
    const sortForms = document.querySelectorAll('facet-filters-form form');
    const forms = [];
    const isMobile = event.target.closest('form')?.id === 'FacetFiltersFormDrawer';
    [...sortForms].forEach((form) => {
      if (!isMobile) {
        if (form.id === 'FacetFiltersFormActive' || form.id === 'FacetFiltersForm' || form.id === 'FacetSortDrawerForm') {
          if(this.createSearchParams(form) != '') forms.push(this.createSearchParams(form));
        }
      }  else {
        if ( form.id === 'FacetFiltersFormDrawer' || form.id === 'FacetSortDrawerForm' || form.id === 'FacetSortForm') {
          if(this.createSearchParams(form) != '') forms.push(this.createSearchParams(form));
        }
      }
    });
    this.onSubmitForm(forms.join('&'), event);
  }

  onActiveFilterClick(event) {
    event.preventDefault();
    const url = event.currentTarget.href.indexOf('?') == -1 ? '' : event.currentTarget.href.slice(event.currentTarget.href.indexOf('?') + 1);
    FacetFiltersForm.renderPage(url);
  }

  instantSearch(event) {
    event.preventDefault();
    const filterGroup = event.target.closest('.js-filter');
    if (!filterGroup) return;
    const input = filterGroup.querySelector('input[type="search"]');
    const query = input.value.toLowerCase().trim();
    const options = filterGroup.querySelectorAll('.facets__item');
    const resetButton = filterGroup.querySelector('button[type="reset"]');
    resetButton?.classList.toggle('hidden', query.length === 0);
    options.forEach(option => {
      const label = (option.dataset.label || option.textContent || '').toLowerCase();
      option.style.display = label.includes(query) ? '' : 'none';
    });
  }

  resetInstantSearch(event){
    event.preventDefault();
    const filterGroup = event.target.closest('.js-filter');
    if (!filterGroup) return;
    const input = filterGroup.querySelector('input[type="search"]');
    input.value = '';
    const options = filterGroup.querySelectorAll('.facets__item');
    const resetButton = filterGroup.querySelector('button[type="reset"]');
    resetButton?.classList.add('hidden');
    options.forEach(option => {
      option.style.display = '';
    });
  }
}

FacetFiltersForm.filterData = [];
FacetFiltersForm._controllers = new Map();
FacetFiltersForm.searchParamsInitial = window.location.search.slice(1);
FacetFiltersForm.searchParamsPrev = window.location.search.slice(1);
customElements.define('facet-filters-form', FacetFiltersForm);
FacetFiltersForm.setListeners();

class PriceRange extends HTMLElement {
  constructor() {
    super();
    this.gap = 1;
    this.rangeMin = this.querySelector('input[name="min"]');
    this.rangeMax = this.querySelector('input[name="max"]');
    this.inputMin = this.querySelector('input[name="filter.v.price.gte"]');
    this.inputMax = this.querySelector('input[name="filter.v.price.lte"]');
    // Input change
    this.inputMin.addEventListener('focus', this.inputMin.select);
    this.inputMax.addEventListener('focus', this.inputMax.select);
    this.inputMin.addEventListener('change', this.onInputMinChange.bind(this));
    this.inputMax.addEventListener('change', this.onInputMaxChange.bind(this));
    // Range change
    this.rangeMin.addEventListener('change', this.onRangeMinChange.bind(this));
    this.rangeMax.addEventListener('change', this.onRangeMaxChange.bind(this));
    this.rangeMin.addEventListener('input', this.onRangeMinInput.bind(this));
    this.rangeMax.addEventListener('input', this.onRangeMaxInput.bind(this));
  }

  onInputMinChange(event) {
    event.preventDefault();
    const minVal = Math.max(
      Math.min(Number(event.target.value), Number(this.inputMax.value || this.rangeMax.max) - this.gap),
      Number(event.target.min)
    );
    event.target.value = minVal;
    this.rangeMin.value = minVal;
    let percent = parseInt(this.rangeMin.value) / parseInt(this.rangeMin.max) * 100;
    this.rangeMin.parentElement.style.setProperty('--range-min', `${percent}%`);
    this.rangeMin.parentElement.classList.toggle('range-min', percent === 0);
    this.checkOverlap();
  }

  onInputMaxChange(event) {
    event.preventDefault();
    const maxVal = Math.min(
      Math.max(Number(event.target.value), Number(this.inputMin.value || this.rangeMin.min) + this.gap),
      Number(event.target.max)
    );
    event.target.value = maxVal;
    this.rangeMax.value = maxVal;
    let percent = parseInt(this.rangeMax.value) / parseInt(this.rangeMax.max) * 100;
    this.rangeMax.parentElement.style.setProperty('--range-max', `${percent}%`);
    this.rangeMax.parentElement.classList.toggle('range-max', percent === 100);
    this.checkOverlap();
  }

  onRangeMinChange(event) {
    event.stopPropagation();
    this.inputMin.value = event.target.value;
    this.inputMin.dispatchEvent(new Event('change', { bubbles: true }));
  }

  onRangeMaxChange(event) {
    event.stopPropagation();
    this.inputMax.value = event.target.value;
    this.inputMax.dispatchEvent(new Event('change', { bubbles: true }));
  }

  onRangeMinInput(event) {
    let newVal = Math.min(Number(event.target.value), Number(this.inputMax.value || this.rangeMax.max) - this.gap);
    event.target.value = newVal;
    let percent = (newVal / Number(event.target.max)) * 100;
    event.target.parentElement.style.setProperty('--range-min', `${percent}%`);
    event.target.parentElement.classList.toggle('range-min', percent === 0);
    this.inputMin.value = newVal;
    this.checkOverlap();
  }

  onRangeMaxInput(event) {
    let newVal = Math.max(Number(event.target.value), Number(this.inputMin.value || this.rangeMin.min) + this.gap);
    event.target.value = newVal;
    let percent = (newVal / Number(event.target.max)) * 100;
    event.target.parentElement.style.setProperty('--range-max', `${percent}%`);
    event.target.parentElement.classList.toggle('range-max', percent === 100);
    this.inputMax.value = newVal;
    this.checkOverlap();
  }

  checkOverlap() {
    const min = Number(this.inputMin.value);
    const max = Number(this.inputMax.value);
    const delta = Math.abs(max - min);
    if (delta === 0) return;
    const EPS = 1e-7;
    const isOverlapping = delta <= this.gap + EPS;
    this.classList.toggle('overlap', isOverlapping);
  }
}

customElements.define('price-range', PriceRange);

class FacetRemove extends HTMLElement {
  constructor() {
    super();
    const facetLink = this.querySelector('a');
    facetLink.setAttribute('role', 'button');
    facetLink.addEventListener('click', this.closeFilter.bind(this));
    facetLink.addEventListener('keyup', (event) => {
      event.preventDefault();
      if (event.code.toUpperCase() === 'SPACE') this.closeFilter(event);
    });
  }

  closeFilter(event) {
    event.preventDefault();
    const form = this.closest('facet-filters-form') || document.querySelector('facet-filters-form');
    form.onActiveFilterClick(event);
  }
}

customElements.define('facet-remove', FacetRemove);