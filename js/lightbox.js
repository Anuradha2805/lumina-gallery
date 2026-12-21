/**
 * LUMINA GALLERY — Fullscreen Lightbox Controller
 * Supports next/prev navigation, keyboard shortcuts, touch swipe gestures,
 * zoom & pan, animated slideshow playback, thumbnail filmstrip, EXIF drawer,
 * live darkroom filter sliders, and deep-link URL hashes.
 */

import { buildOpticalFilterCss } from './filters.js';

const SLIDESHOW_INTERVAL_MS = 4500;
const SWIPE_THRESHOLD_PX = 50;

export class LightboxController {
  /**
   * @param {Object} options
   * @param {HTMLElement} options.root
   * @param {Function} options.isFavorite
   * @param {Function} options.onToggleFavorite
   * @param {Function} options.onToast
   * @param {Function} options.onSlidersChange
   * @param {Function} options.onResetStudio
   * @param {Function} options.getFilterState
   */
  constructor(options) {
    this.root = options.root;
    this.isFavorite = options.isFavorite;
    this.onToggleFavorite = options.onToggleFavorite;
    this.onToast = options.onToast;
    this.onSlidersChange = options.onSlidersChange;
    this.onResetStudio = options.onResetStudio;
    this.getFilterState = options.getFilterState;

    this.items = [];
    this.index = 0;
    this.isOpen = false;
    this.isPlaying = false;
    this.slideshowTimer = null;
    this.switchTimer = null;
    this.lastFocused = null;

    // Zoom & pan state
    this.zoomed = false;
    this.pan = { x: 0, y: 0 };
    this.dragStart = null;
    this.wasDragged = false;

    // Touch swipe state
    this.touchStart = null;

    this._cacheDom();
    this._bindEvents();
  }

  _cacheDom() {
    this.el = {
      progressFill: this.root.querySelector('#lbProgressFill'),
      counter: this.root.querySelector('#lbCounter'),
      headerTitle: this.root.querySelector('#lbHeaderTitle'),
      stage: this.root.querySelector('#lbStage'),
      image: this.root.querySelector('#lbImage'),
      prevBtn: this.root.querySelector('#lbPrev'),
      nextBtn: this.root.querySelector('#lbNext'),
      closeBtn: this.root.querySelector('#lbClose'),
      playBtn: this.root.querySelector('#lbPlayBtn'),
      zoomBtn: this.root.querySelector('#lbZoomBtn'),
      infoBtn: this.root.querySelector('#lbInfoBtn'),
      favBtn: this.root.querySelector('#lbFavBtn'),
      shareBtn: this.root.querySelector('#lbShareBtn'),
      downloadBtn: this.root.querySelector('#lbDownloadBtn'),
      filmstrip: this.root.querySelector('#lbFilmstrip'),
      panelCat: this.root.querySelector('#lbPanelCat'),
      panelTitle: this.root.querySelector('#lbPanelTitle'),
      panelArtist: this.root.querySelector('#lbPanelArtist'),
      panelDesc: this.root.querySelector('#lbPanelDesc'),
      exifGrid: this.root.querySelector('#lbExifGrid'),
      tagsWrap: this.root.querySelector('#lbTags'),
      studioResetBtn: this.root.querySelector('#lbStudioReset'),
      sliders: {
        brightness: this.root.querySelector('#sliderBrightness'),
        contrast: this.root.querySelector('#sliderContrast'),
        saturate: this.root.querySelector('#sliderSaturate'),
        sepia: this.root.querySelector('#sliderSepia')
      },
      sliderVals: {
        brightness: this.root.querySelector('#valBrightness'),
        contrast: this.root.querySelector('#valContrast'),
        saturate: this.root.querySelector('#valSaturate'),
        sepia: this.root.querySelector('#valSepia')
      }
    };
  }

  _bindEvents() {
    this.el.closeBtn.addEventListener('click', () => this.close());
    this.el.prevBtn.addEventListener('click', () => this.prev());
    this.el.nextBtn.addEventListener('click', () => this.next());
    this.el.playBtn.addEventListener('click', () => this.toggleSlideshow());
    this.el.zoomBtn.addEventListener('click', () => this.toggleZoom());
    this.el.infoBtn.addEventListener('click', () => this.togglePanel());
    this.el.favBtn.addEventListener('click', () => this._handleFavorite());
    this.el.shareBtn.addEventListener('click', () => this._handleShare());
    this.el.studioResetBtn.addEventListener('click', () => {
      this.onResetStudio();
      this.syncStudioSliders();
      this.onToast('Darkroom tones reset to Original');
    });

    // Click backdrop stage outside image frame to close
    this.el.stage.addEventListener('click', (event) => {
      if (event.target === this.el.stage) {
        this.close();
      }
    });

    // Click image to toggle zoom (ignore if user just dragged while zoomed)
    this.el.image.addEventListener('click', () => {
      if (this.wasDragged) {
        this.wasDragged = false;
        return;
      }
      this.toggleZoom();
    });

    // Drag-to-pan when zoomed
    this.el.image.addEventListener('mousedown', (event) => {
      if (!this.zoomed) return;
      event.preventDefault();
      this.dragStart = {
        x: event.clientX - this.pan.x,
        y: event.clientY - this.pan.y,
        originX: event.clientX,
        originY: event.clientY
      };
      this.wasDragged = false;
      this.el.image.classList.add('is-panning');
    });

    window.addEventListener('mousemove', (event) => {
      if (!this.dragStart || !this.zoomed) return;
      const dx = event.clientX - this.dragStart.originX;
      const dy = event.clientY - this.dragStart.originY;
      if (Math.hypot(dx, dy) > 4) {
        this.wasDragged = true;
      }
      const maxOffset = 280;
      this.pan.x = Math.max(-maxOffset, Math.min(maxOffset, event.clientX - this.dragStart.x));
      this.pan.y = Math.max(-maxOffset, Math.min(maxOffset, event.clientY - this.dragStart.y));
      this._applyTransform();
    });

    window.addEventListener('mouseup', () => {
      if (!this.dragStart) return;
      this.dragStart = null;
      this.el.image.classList.remove('is-panning');
    });

    // Touch swipe navigation on mobile
    this.el.stage.addEventListener(
      'touchstart',
      (event) => {
        if (this.zoomed || event.touches.length !== 1) return;
        const touch = event.touches[0];
        this.touchStart = { x: touch.clientX, y: touch.clientY };
      },
      { passive: true }
    );

    this.el.stage.addEventListener(
      'touchend',
      (event) => {
        if (!this.touchStart || this.zoomed) return;
        const touch = event.changedTouches[0];
        const dx = touch.clientX - this.touchStart.x;
        const dy = touch.clientY - this.touchStart.y;
        this.touchStart = null;

        if (Math.abs(dx) >= SWIPE_THRESHOLD_PX && Math.abs(dx) > Math.abs(dy) * 1.2) {
          if (dx < 0) {
            this.next();
          } else {
            this.prev();
          }
        }
      },
      { passive: true }
    );

    // Darkroom slider adjustments
    Object.entries(this.el.sliders).forEach(([key, input]) => {
      input.addEventListener('input', () => {
        const values = {
          brightness: Number(this.el.sliders.brightness.value),
          contrast: Number(this.el.sliders.contrast.value),
          saturate: Number(this.el.sliders.saturate.value),
          sepia: Number(this.el.sliders.sepia.value)
        };
        this.el.sliderVals[key].textContent = `${values[key]}%`;
        this.onSlidersChange(values);
        this.applyOpticalFilter();
      });
    });

    // Global keyboard controls while lightbox is open
    document.addEventListener('keydown', (event) => {
      if (!this.isOpen) return;

      const tag = event.target?.tagName;
      if (tag === 'INPUT' && event.target.type !== 'range') return;

      switch (event.key) {
        case 'Escape':
          event.preventDefault();
          this.close();
          break;
        case 'ArrowRight':
          event.preventDefault();
          this.next();
          break;
        case 'ArrowLeft':
          event.preventDefault();
          this.prev();
          break;
        case ' ':
          if (tag !== 'BUTTON' && tag !== 'INPUT') {
            event.preventDefault();
            this.toggleSlideshow();
          }
          break;
        case 'i':
        case 'I':
          event.preventDefault();
          this.togglePanel();
          break;
        case 'f':
        case 'F':
          event.preventDefault();
          this._handleFavorite();
          break;
        case '+':
        case '=':
          event.preventDefault();
          if (!this.zoomed) this.toggleZoom();
          break;
        case '-':
        case '0':
          event.preventDefault();
          if (this.zoomed) this.toggleZoom();
          break;
        default:
          break;
      }
    });
  }

  /**
   * Update the list of navigable artworks without breaking current selection if possible.
   * @param {Array<Object>} items
   */
  setItems(items) {
    const activeId = this.items[this.index]?.id;
    this.items = items;
    if (activeId) {
      const nextIdx = items.findIndex((item) => item.id === activeId);
      this.index = nextIdx >= 0 ? nextIdx : 0;
    } else {
      this.index = 0;
    }
    this._renderFilmstrip();
    if (this.isOpen && this.items.length > 0) {
      this._renderCurrent(false);
    } else if (this.isOpen && this.items.length === 0) {
      this.close();
    }
  }

  /**
   * Open the lightbox at a specific index or artwork id.
   * @param {number} index
   * @param {Object} [opts]
   * @param {boolean} [opts.autoplay]
   */
  open(index = 0, opts = {}) {
    if (!this.items.length) return;
    this.lastFocused = document.activeElement;
    this.index = Math.max(0, Math.min(index, this.items.length - 1));
    this.isOpen = true;
    this._resetZoom();

    this.root.classList.add('is-open');
    this.root.setAttribute('aria-hidden', 'false');
    document.body.classList.add('lightbox-open');

    this._renderFilmstrip();
    this._renderCurrent(false);
    this.syncStudioSliders();

    if (opts.autoplay) {
      this.startSlideshow();
    }

    requestAnimationFrame(() => {
      this.el.closeBtn.focus({ preventScroll: true });
    });
  }

  close() {
    if (!this.isOpen) return;
    this.stopSlideshow();
    this._resetZoom();
    this.isOpen = false;

    this.root.classList.remove('is-open');
    this.root.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('lightbox-open');

    if (window.location.hash.startsWith('#work=')) {
      history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }

    if (this.lastFocused && typeof this.lastFocused.focus === 'function') {
      this.lastFocused.focus({ preventScroll: true });
    }
  }

  next() {
    if (!this.items.length) return;
    this.index = (this.index + 1) % this.items.length;
    this._resetZoom();
    this._renderCurrent(true);
    if (this.isPlaying) this._restartProgressBar();
  }

  prev() {
    if (!this.items.length) return;
    this.index = (this.index - 1 + this.items.length) % this.items.length;
    this._resetZoom();
    this._renderCurrent(true);
    if (this.isPlaying) this._restartProgressBar();
  }

  goTo(targetIndex) {
    if (!this.items.length) return;
    this.index = Math.max(0, Math.min(targetIndex, this.items.length - 1));
    this._resetZoom();
    this._renderCurrent(true);
    if (this.isPlaying) this._restartProgressBar();
  }

  toggleSlideshow() {
    if (this.isPlaying) {
      this.stopSlideshow();
      this.onToast('Slideshow paused');
    } else {
      this.startSlideshow();
      this.onToast('Slideshow playing');
    }
  }

  startSlideshow() {
    this.stopSlideshow();
    if (this.items.length < 2) return;
    this.isPlaying = true;
    this.root.classList.add('is-playing');
    this.el.playBtn.classList.add('is-active');
    this.el.playBtn.setAttribute('aria-pressed', 'true');
    this._restartProgressBar();
    this.slideshowTimer = window.setInterval(() => {
      this.next();
    }, SLIDESHOW_INTERVAL_MS);
  }

  stopSlideshow() {
    this.isPlaying = false;
    this.root.classList.remove('is-playing');
    this.el.playBtn.classList.remove('is-active');
    this.el.playBtn.setAttribute('aria-pressed', 'false');
    if (this.slideshowTimer) {
      clearInterval(this.slideshowTimer);
      this.slideshowTimer = null;
    }
    this.el.progressFill.style.transition = 'none';
    this.el.progressFill.style.width = '0%';
  }

  _restartProgressBar() {
    const fill = this.el.progressFill;
    fill.style.transition = 'none';
    fill.style.width = '0%';
    // Force reflow so transition restarts smoothly from 0%
    void fill.offsetWidth;
    fill.style.transition = `width ${SLIDESHOW_INTERVAL_MS}ms linear`;
    fill.style.width = '100%';
  }

  toggleZoom() {
    if (this.zoomed) {
      this._resetZoom();
    } else {
      this.zoomed = true;
      this.pan = { x: 0, y: 0 };
      this.el.image.classList.add('is-zoomed');
      this.el.zoomBtn.classList.add('is-active');
      this.el.zoomBtn.setAttribute('aria-pressed', 'true');
      this._applyTransform();
    }
  }

  _resetZoom() {
    this.zoomed = false;
    this.pan = { x: 0, y: 0 };
    this.dragStart = null;
    this.el.image.classList.remove('is-zoomed', 'is-panning');
    this.el.zoomBtn.classList.remove('is-active');
    this.el.zoomBtn.setAttribute('aria-pressed', 'false');
    this._applyTransform();
  }

  _applyTransform() {
    if (!this.zoomed) {
      this.el.image.style.transform = '';
      return;
    }
    this.el.image.style.transform = `translate3d(${this.pan.x}px, ${this.pan.y}px, 0) scale(2.15)`;
  }

  togglePanel() {
    const open = this.root.classList.toggle('has-panel');
    this.el.infoBtn.classList.toggle('is-active', open);
    this.el.infoBtn.setAttribute('aria-pressed', String(open));
  }

  syncFavoriteState() {
    const item = this.items[this.index];
    if (!item) return;
    const fav = this.isFavorite(item.id);
    this.el.favBtn.classList.toggle('is-active', fav);
    this.el.favBtn.setAttribute('aria-pressed', String(fav));
  }

  applyOpticalFilter() {
    const { lookId, sliders } = this.getFilterState();
    this.el.image.style.filter = buildOpticalFilterCss(lookId, sliders);
  }

  syncStudioSliders() {
    const { sliders } = this.getFilterState();
    const values = sliders || { brightness: 100, contrast: 100, saturate: 100, sepia: 0 };
    Object.entries(values).forEach(([key, val]) => {
      if (this.el.sliders[key]) {
        this.el.sliders[key].value = String(val);
        this.el.sliderVals[key].textContent = `${val}%`;
      }
    });
    this.applyOpticalFilter();
  }

  _handleFavorite() {
    const item = this.items[this.index];
    if (!item) return;
    this.onToggleFavorite(item.id);
    this.syncFavoriteState();
  }

  async _handleShare() {
    const item = this.items[this.index];
    if (!item) return;
    const shareUrl = `${window.location.origin}${window.location.pathname}#work=${item.id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      this.onToast(`Link copied for "${item.title}"`);
    } catch {
      this.onToast(`Direct link ready: #work=${item.id}`);
    }
  }

  _renderFilmstrip() {
    const frag = document.createDocumentFragment();
    this.items.forEach((item, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `lb-thumb${idx === this.index ? ' is-active' : ''}`;
      btn.setAttribute('aria-label', `View ${item.title}`);
      btn.dataset.index = String(idx);

      const img = document.createElement('img');
      img.src = item.src;
      img.alt = item.title;
      img.loading = 'lazy';
      btn.appendChild(img);

      btn.addEventListener('click', () => this.goTo(idx));
      frag.appendChild(btn);
    });
    this.el.filmstrip.replaceChildren(frag);
  }

  _renderCurrent(animate) {
    const item = this.items[this.index];
    if (!item) return;

    const paddedNum = String(this.index + 1).padStart(2, '0');
    const paddedTotal = String(this.items.length).padStart(2, '0');

    this.el.counter.textContent = `${paddedNum} / ${paddedTotal}`;
    this.el.headerTitle.textContent = item.title;
    this.el.downloadBtn.href = item.src;
    this.el.downloadBtn.download = `${item.id}.jpg`;

    // Update URL hash non-destructively
    history.replaceState(null, '', `#work=${item.id}`);

    const swapImage = () => {
      this.el.image.src = item.src;
      this.el.image.alt = `${item.title} — ${item.artist}`;
      this.applyOpticalFilter();
      requestAnimationFrame(() => {
        this.el.image.classList.remove('is-switching');
      });
    };

    if (this.switchTimer) {
      clearTimeout(this.switchTimer);
      this.switchTimer = null;
    }

    if (animate) {
      this.el.image.classList.add('is-switching');
      this.switchTimer = window.setTimeout(swapImage, 130);
    } else {
      swapImage();
    }

    // Update EXIF & Curator Panel
    this.el.panelCat.textContent = `${item.categoryLabel} · ${item.year}`;
    this.el.panelTitle.textContent = item.title;
    this.el.panelArtist.textContent = `By ${item.artist} · ${item.location}`;
    this.el.panelDesc.textContent = item.description;

    const specs = [
      ['Camera', item.camera],
      ['Optics', item.lens],
      ['Exposure', item.exposure],
      ['Format', item.aspectLabel]
    ];
    this.el.exifGrid.innerHTML = specs
      .map(
        ([k, v]) => `
        <div class="lb-exif-item">
          <span class="lb-exif-key">${k}</span>
          <span class="lb-exif-val">${v}</span>
        </div>`
      )
      .join('');

    this.el.tagsWrap.innerHTML = (item.tags || [])
      .map((tag) => `<span class="lb-tag">#${tag}</span>`)
      .join('');

    // Sync filmstrip highlight & scroll into view
    const thumbs = this.el.filmstrip.querySelectorAll('.lb-thumb');
    thumbs.forEach((thumb, idx) => {
      const active = idx === this.index;
      thumb.classList.toggle('is-active', active);
      if (active) {
        thumb.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    });

    this.syncFavoriteState();

    // Preload adjacent artworks for zero-latency next/prev transitions
    [-1, 1].forEach((offset) => {
      if (this.items.length < 2) return;
      const adj = this.items[(this.index + offset + this.items.length) % this.items.length];
      const preload = new Image();
      preload.src = adj.src;
    });
  }
}
