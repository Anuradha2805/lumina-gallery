/**
 * LUMINA GALLERY — Main Application Controller
 * Coordinates theme persistence, category filtering, layout view modes
 * (Masonry, Editorial Grid, Showcase Carousel), favorites, optical looks,
 * keyboard shortcuts, and Lightbox orchestration.
 */

import { ARTWORKS, CATEGORIES } from './gallery-data.js';
import {
  OPTICAL_LOOKS,
  buildOpticalFilterCss,
  computeCategoryCounts,
  filterAndSortArtworks
} from './filters.js';
import { LightboxController } from './lightbox.js';

const STORAGE_KEYS = {
  theme: 'lumina:theme',
  view: 'lumina:view',
  favorites: 'lumina:favorites'
};

class LuminaApp {
  constructor() {
    this.state = {
      category: 'all',
      query: '',
      sort: 'curated',
      view: this._loadStorage(STORAGE_KEYS.view, 'masonry'),
      theme: this._loadStorage(STORAGE_KEYS.theme, 'dark'),
      lookId: 'original',
      customSliders: null,
      showcaseIndex: 0,
      favorites: new Set(this._loadJsonStorage(STORAGE_KEYS.favorites, []))
    };

    this.filteredItems = [];
    this.toastTimers = new Set();

    this._cacheDom();
    this._initLightbox();
    this._applyTheme(this.state.theme);
    this._renderCategoryPills();
    this._renderOpticalChips();
    this._bindEvents();
    this._syncViewButtons();
    this._refresh();
    this._handleInitialHash();
  }

  _cacheDom() {
    this.dom = {
      html: document.documentElement,
      themeToggle: document.getElementById('themeToggle'),
      themeIconMoon: document.getElementById('themeIconMoon'),
      themeIconSun: document.getElementById('themeIconSun'),
      slideshowStartBtn: document.getElementById('slideshowStartBtn'),
      searchInput: document.getElementById('searchInput'),
      searchClear: document.getElementById('searchClear'),
      viewButtons: Array.from(document.querySelectorAll('[data-view-mode]')),
      categoryPills: document.getElementById('categoryPills'),
      opticalChips: document.getElementById('opticalChips'),
      sortSelect: document.getElementById('sortSelect'),
      resetFiltersBtn: document.getElementById('resetFiltersBtn'),
      emptyResetBtn: document.getElementById('emptyResetBtn'),
      statusText: document.getElementById('galleryStatusText'),
      galleryStage: document.getElementById('galleryStage'),
      showcaseStage: document.getElementById('showcaseStage'),
      emptyState: document.getElementById('emptyState'),
      statTotal: document.getElementById('statTotal'),
      statVisible: document.getElementById('statVisible'),
      statFavorites: document.getElementById('statFavorites'),
      toastStack: document.getElementById('toastStack'),
      // Showcase stage elements
      showcaseImg: document.getElementById('showcaseImg'),
      showcasePrev: document.getElementById('showcasePrev'),
      showcaseNext: document.getElementById('showcaseNext'),
      showcaseCounter: document.getElementById('showcaseCounter'),
      showcaseExpand: document.getElementById('showcaseExpand'),
      showcaseCat: document.getElementById('showcaseCat'),
      showcaseTitle: document.getElementById('showcaseTitle'),
      showcaseArtist: document.getElementById('showcaseArtist'),
      showcaseDesc: document.getElementById('showcaseDesc'),
      showcaseSpecs: document.getElementById('showcaseSpecs'),
      showcasePalette: document.getElementById('showcasePalette'),
      showcaseFavBtn: document.getElementById('showcaseFavBtn')
    };
  }

  _initLightbox() {
    this.lightbox = new LightboxController({
      root: document.getElementById('lightbox'),
      isFavorite: (id) => this.state.favorites.has(id),
      onToggleFavorite: (id) => this.toggleFavorite(id),
      onToast: (msg) => this.showToast(msg),
      getFilterState: () => ({
        lookId: this.state.lookId,
        sliders: this.state.customSliders
      }),
      onSlidersChange: (sliders) => {
        this.state.customSliders = sliders;
        this._applyGlobalOpticalFilter();
      },
      onResetStudio: () => {
        this.state.lookId = 'original';
        this.state.customSliders = null;
        this._renderOpticalChips();
        this._applyGlobalOpticalFilter();
      }
    });
  }

  _bindEvents() {
    this.dom.themeToggle.addEventListener('click', () => {
      const nextTheme = this.state.theme === 'dark' ? 'light' : 'dark';
      this._applyTheme(nextTheme);
      this._saveStorage(STORAGE_KEYS.theme, nextTheme);
      this.showToast(nextTheme === 'dark' ? 'Obsidian Dark theme active' : 'Alabaster Light theme active');
    });

    this.dom.slideshowStartBtn.addEventListener('click', () => {
      if (!this.filteredItems.length) {
        this.showToast('No works match the current filter');
        return;
      }
      const startIndex = this.state.view === 'showcase' ? this.state.showcaseIndex : 0;
      this.lightbox.open(startIndex, { autoplay: true });
    });

    // Live search with clear button
    this.dom.searchInput.addEventListener('input', (event) => {
      this.state.query = event.target.value;
      this.dom.searchClear.hidden = this.state.query.length === 0;
      this.state.showcaseIndex = 0;
      this._refresh();
    });

    this.dom.searchClear.addEventListener('click', () => {
      this.state.query = '';
      this.dom.searchInput.value = '';
      this.dom.searchClear.hidden = true;
      this.dom.searchInput.focus();
      this._refresh();
    });

    // Layout mode switcher
    this.dom.viewButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.viewMode;
        if (!mode || mode === this.state.view) return;
        this.state.view = mode;
        this._saveStorage(STORAGE_KEYS.view, mode);
        this._syncViewButtons();
        this._renderGallery();
      });
    });

    // Sort select
    this.dom.sortSelect.addEventListener('change', (event) => {
      this.state.sort = event.target.value;
      this.state.showcaseIndex = 0;
      this._refresh();
    });

    // Reset filters
    const resetAll = () => {
      this.state.category = 'all';
      this.state.query = '';
      this.state.sort = 'curated';
      this.state.lookId = 'original';
      this.state.customSliders = null;
      this.state.showcaseIndex = 0;

      this.dom.searchInput.value = '';
      this.dom.searchClear.hidden = true;
      this.dom.sortSelect.value = 'curated';
      this._renderOpticalChips();
      this._applyGlobalOpticalFilter();
      this._refresh();
      this.showToast('All gallery filters cleared');
    };

    this.dom.resetFiltersBtn.addEventListener('click', resetAll);
    this.dom.emptyResetBtn.addEventListener('click', resetAll);

    // Showcase carousel controls
    this.dom.showcasePrev.addEventListener('click', () => this._stepShowcase(-1));
    this.dom.showcaseNext.addEventListener('click', () => this._stepShowcase(1));
    this.dom.showcaseExpand.addEventListener('click', () => {
      this.lightbox.open(this.state.showcaseIndex);
    });
    this.dom.showcaseImg.addEventListener('click', () => {
      this.lightbox.open(this.state.showcaseIndex);
    });
    this.dom.showcaseFavBtn.addEventListener('click', () => {
      const current = this.filteredItems[this.state.showcaseIndex];
      if (current) this.toggleFavorite(current.id);
    });

    // Keyboard shortcut '/' to focus search when lightbox is closed
    document.addEventListener('keydown', (event) => {
      if (this.lightbox.isOpen) return;
      const tag = event.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (event.key === '/') {
        event.preventDefault();
        this.dom.searchInput.focus();
      } else if (event.key === 'ArrowRight' && this.state.view === 'showcase') {
        event.preventDefault();
        this._stepShowcase(1);
      } else if (event.key === 'ArrowLeft' && this.state.view === 'showcase') {
        event.preventDefault();
        this._stepShowcase(-1);
      }
    });
  }

  _handleInitialHash() {
    const hash = window.location.hash;
    if (!hash.startsWith('#work=')) return;
    const id = hash.slice('#work='.length);
    const idx = this.filteredItems.findIndex((item) => item.id === id);
    if (idx >= 0) {
      requestAnimationFrame(() => this.lightbox.open(idx));
    }
  }

  _applyTheme(theme) {
    this.state.theme = theme;
    this.dom.html.setAttribute('data-theme', theme);
    const isDark = theme === 'dark';
    this.dom.themeIconMoon.hidden = !isDark;
    this.dom.themeIconSun.hidden = isDark;
    this.dom.themeToggle.setAttribute(
      'aria-label',
      isDark ? 'Switch to light alabaster theme' : 'Switch to dark obsidian theme'
    );
  }

  _syncViewButtons() {
    this.dom.viewButtons.forEach((btn) => {
      const active = btn.dataset.viewMode === this.state.view;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  _renderCategoryPills() {
    const counts = computeCategoryCounts(ARTWORKS, this.state.favorites);
    const frag = document.createDocumentFragment();

    CATEGORIES.forEach((cat) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `filter-pill${this.state.category === cat.id ? ' is-active' : ''}`;
      btn.dataset.category = cat.id;
      btn.setAttribute('aria-pressed', String(this.state.category === cat.id));

      const labelSpan = document.createElement('span');
      labelSpan.textContent = cat.label;

      const countSpan = document.createElement('span');
      countSpan.className = 'pill-count';
      countSpan.textContent = String(counts[cat.id] || 0);

      btn.append(labelSpan, countSpan);
      btn.addEventListener('click', () => {
        this.state.category = cat.id;
        this.state.showcaseIndex = 0;
        this._refresh();
      });
      frag.appendChild(btn);
    });

    this.dom.categoryPills.replaceChildren(frag);
  }

  _renderOpticalChips() {
    const frag = document.createDocumentFragment();

    OPTICAL_LOOKS.forEach((look) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const active = this.state.lookId === look.id && !this.state.customSliders;
      btn.className = `optical-chip${active ? ' is-active' : ''}`;
      btn.setAttribute('aria-pressed', String(active));

      const swatch = document.createElement('span');
      swatch.className = 'optical-swatch';
      swatch.style.background = look.swatch;

      const text = document.createElement('span');
      text.textContent = look.label;

      btn.append(swatch, text);
      btn.addEventListener('click', () => {
        this.state.lookId = look.id;
        this.state.customSliders = { ...look.sliders };
        if (look.id === 'original') {
          this.state.customSliders = null;
        }
        this._renderOpticalChips();
        this._applyGlobalOpticalFilter();
        this.lightbox.syncStudioSliders();
      });

      frag.appendChild(btn);
    });

    this.dom.opticalChips.replaceChildren(frag);
  }

  _applyGlobalOpticalFilter() {
    const cssFilter = buildOpticalFilterCss(this.state.lookId, this.state.customSliders);
    document.documentElement.style.setProperty('--active-optical-filter', cssFilter);
  }

  toggleFavorite(id) {
    const artwork = ARTWORKS.find((item) => item.id === id);
    const nowFav = !this.state.favorites.has(id);

    if (nowFav) {
      this.state.favorites.add(id);
      if (artwork) this.showToast(`Saved "${artwork.title}" to Favorites`);
    } else {
      this.state.favorites.delete(id);
      if (artwork) this.showToast(`Removed "${artwork.title}" from Favorites`);
    }

    this._saveJsonStorage(STORAGE_KEYS.favorites, Array.from(this.state.favorites));

    if (this.state.category === 'favorites') {
      this._refresh();
      return;
    }

    // Update favorite button & counters in-place without re-animating the grid
    this._renderCategoryPills();
    this._updateTelemetry();
    const cardBtn = this.dom.galleryStage.querySelector(`.fav-btn[data-id="${id}"]`);
    if (cardBtn) {
      cardBtn.classList.toggle('is-favorited', nowFav);
      cardBtn.setAttribute('aria-pressed', String(nowFav));
      cardBtn.setAttribute(
        'aria-label',
        nowFav ? `Remove ${artwork?.title || 'work'} from favorites` : `Save ${artwork?.title || 'work'} to favorites`
      );
      const svg = cardBtn.querySelector('svg');
      if (svg) svg.setAttribute('fill', nowFav ? 'currentColor' : 'none');
    }

    if (this.state.view === 'showcase') {
      this._renderShowcase();
    }
  }

  _refresh() {
    this.filteredItems = filterAndSortArtworks(ARTWORKS, {
      category: this.state.category,
      query: this.state.query,
      sort: this.state.sort,
      favorites: this.state.favorites
    });

    if (this.state.showcaseIndex >= this.filteredItems.length) {
      this.state.showcaseIndex = Math.max(0, this.filteredItems.length - 1);
    }

    this._renderCategoryPills();
    this._updateTelemetry();
    this._renderGallery();
    this.lightbox.setItems(this.filteredItems);
  }

  _updateTelemetry() {
    this.dom.statTotal.textContent = String(ARTWORKS.length).padStart(2, '0');
    this.dom.statVisible.textContent = String(this.filteredItems.length).padStart(2, '0');
    this.dom.statFavorites.textContent = String(this.state.favorites.size).padStart(2, '0');

    const hasFilter =
      this.state.category !== 'all' ||
      this.state.query.trim().length > 0 ||
      this.state.sort !== 'curated' ||
      this.state.lookId !== 'original' ||
      Boolean(this.state.customSliders);

    this.dom.resetFiltersBtn.hidden = !hasFilter;

    const catObj = CATEGORIES.find((c) => c.id === this.state.category);
    const catName = catObj ? catObj.label : 'All Works';
    const trimmedQuery = this.state.query.trim();

    const countStrong = document.createElement('strong');
    countStrong.textContent = String(this.filteredItems.length);
    const catStrong = document.createElement('strong');
    catStrong.textContent = catName;

    const nodes = [
      document.createTextNode('Showing '),
      countStrong,
      document.createTextNode(` of ${ARTWORKS.length} works in `),
      catStrong
    ];
    if (trimmedQuery) {
      nodes.push(document.createTextNode(` matching “${trimmedQuery}”`));
    }
    this.dom.statusText.replaceChildren(...nodes);
  }

  _renderGallery() {
    const count = this.filteredItems.length;
    this.dom.emptyState.hidden = count > 0;

    if (count === 0) {
      this.dom.galleryStage.replaceChildren();
      this.dom.showcaseStage.hidden = true;
      this.dom.showcaseStage.classList.remove('is-active');
      return;
    }

    if (this.state.view === 'showcase') {
      this.dom.showcaseStage.hidden = false;
      this.dom.showcaseStage.classList.add('is-active');
      this._renderShowcase();
      this.dom.galleryStage.dataset.view = 'grid';
    } else {
      this.dom.showcaseStage.hidden = true;
      this.dom.showcaseStage.classList.remove('is-active');
      this.dom.galleryStage.dataset.view = this.state.view;
    }

    const frag = document.createDocumentFragment();
    this.filteredItems.forEach((item, index) => {
      frag.appendChild(this._createCard(item, index));
    });
    this.dom.galleryStage.replaceChildren(frag);
  }

  _createCard(item, index) {
    const card = document.createElement('article');
    card.className = 'artwork-card';
    card.style.setProperty('--stagger', String(index));
    card.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'mouse') return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${event.clientX - rect.left}px`);
      card.style.setProperty('--my', `${event.clientY - rect.top}px`);
    });

    const media = document.createElement('div');
    media.className = 'artwork-media';

    // Favorite toggle button sits above the image trigger
    const favBtn = document.createElement('button');
    favBtn.type = 'button';
    const isFav = this.state.favorites.has(item.id);
    favBtn.className = `fav-btn${isFav ? ' is-favorited' : ''}`;
    favBtn.dataset.id = item.id;
    favBtn.setAttribute('aria-label', isFav ? `Remove ${item.title} from favorites` : `Save ${item.title} to favorites`);
    favBtn.setAttribute('aria-pressed', String(isFav));
    favBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="${isFav ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>
      </svg>`;
    favBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      this.toggleFavorite(item.id);
    });

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'artwork-trigger';
    trigger.setAttribute('aria-label', `Open ${item.title} in lightbox`);
    trigger.addEventListener('click', () => {
      if (this.state.view === 'showcase') {
        this.state.showcaseIndex = index;
        this._renderShowcase();
      }
      this.lightbox.open(index);
    });

    const img = document.createElement('img');
    img.className = 'artwork-img';
    img.src = item.src;
    img.alt = `${item.title} — ${item.artist}`;
    if (item.width && item.height) {
      img.width = item.width;
      img.height = item.height;
    }
    img.loading = index < 4 ? 'eager' : 'lazy';
    img.decoding = 'async';

    const scrim = document.createElement('div');
    scrim.className = 'artwork-scrim';
    scrim.innerHTML = `
      <div class="artwork-scrim-top">
        <span class="artwork-index-pill">#${String(item.order).padStart(2, '0')}</span>
      </div>
      <div class="artwork-scrim-bottom">
        <span class="artwork-scrim-cat">${item.categoryLabel}</span>
        <h3 class="artwork-scrim-title">${item.title}</h3>
        <span class="artwork-scrim-cta">
          Inspect Work
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M7 17 17 7"/><path d="M7 7h10v10"/>
          </svg>
        </span>
      </div>`;

    trigger.append(img, scrim);
    media.append(favBtn, trigger);

    const plaque = document.createElement('div');
    plaque.className = 'artwork-plaque';
    plaque.innerHTML = `
      <div class="plaque-main">
        <h3 class="plaque-title">${item.title}</h3>
        <p class="plaque-sub">${item.artist} · ${item.location}</p>
      </div>
      <span class="plaque-tag">${item.year}</span>`;

    card.append(media, plaque);
    return card;
  }

  _stepShowcase(delta) {
    if (!this.filteredItems.length) return;
    this.state.showcaseIndex =
      (this.state.showcaseIndex + delta + this.filteredItems.length) %
      this.filteredItems.length;
    this._renderShowcase(true);
  }

  _renderShowcase(animate = false) {
    const item = this.filteredItems[this.state.showcaseIndex];
    if (!item) return;

    const swapShowcase = () => {
      this.dom.showcaseImg.src = item.src;
      this.dom.showcaseImg.alt = `${item.title} — ${item.artist}`;
      requestAnimationFrame(() => {
        this.dom.showcaseImg.classList.remove('is-switching');
      });
    };

    if (this.showcaseTimer) {
      clearTimeout(this.showcaseTimer);
      this.showcaseTimer = null;
    }

    if (animate) {
      this.dom.showcaseImg.classList.add('is-switching');
      this.showcaseTimer = window.setTimeout(swapShowcase, 120);
    } else {
      swapShowcase();
    }

    this.dom.showcaseCounter.textContent = `${String(this.state.showcaseIndex + 1).padStart(2, '0')} / ${String(this.filteredItems.length).padStart(2, '0')}`;
    this.dom.showcaseCat.textContent = `${item.categoryLabel} · ${item.year}`;
    this.dom.showcaseTitle.textContent = item.title;
    this.dom.showcaseArtist.textContent = `${item.artist} — ${item.location}`;
    this.dom.showcaseDesc.textContent = item.description;

    this.dom.showcaseSpecs.innerHTML = [
      ['Camera', item.camera],
      ['Optics', item.lens],
      ['Exposure', item.exposure],
      ['Format', item.aspectLabel]
    ]
      .map(
        ([k, v]) => `
        <div class="spec-cell">
          <span class="spec-cell-label">${k}</span>
          <span class="spec-cell-val">${v}</span>
        </div>`
      )
      .join('');

    this.dom.showcasePalette.innerHTML = (item.palette || [])
      .map(
        (hex) =>
          `<span class="palette-dot" style="background:${hex}" title="${hex}"></span>`
      )
      .join('');

    const isFav = this.state.favorites.has(item.id);
    this.dom.showcaseFavBtn.classList.toggle('pill-btn--solid', isFav);
    this.dom.showcaseFavBtn.textContent = isFav ? 'Saved to Favorites' : 'Save Favorite';
  }

  showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.setAttribute('role', 'status');
    toast.textContent = message;
    this.dom.toastStack.appendChild(toast);

    const timer = window.setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      toast.style.transition = 'opacity 220ms ease, transform 220ms ease';
      window.setTimeout(() => toast.remove(), 240);
      this.toastTimers.delete(timer);
    }, 2400);

    this.toastTimers.add(timer);
  }

  _loadStorage(key, fallback) {
    try {
      return localStorage.getItem(key) || fallback;
    } catch {
      return fallback;
    }
  }

  _saveStorage(key, val) {
    try {
      localStorage.setItem(key, val);
    } catch {
      // Ignore private browsing storage restrictions
    }
  }

  _loadJsonStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  _saveJsonStorage(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // Ignore private browsing storage restrictions
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new LuminaApp();
});
