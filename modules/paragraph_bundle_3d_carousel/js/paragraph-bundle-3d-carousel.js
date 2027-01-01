/**
 * @file
 * Paragraph Bundle 3D Carousel.
 *
 * Two 3D geometries with autoplay, keyboard navigation and touch: a rotating
 * ring (a cylinder whose slides are the faces of an N-gon) and a coverflow
 * (an open fan, centre card forward). The style is chosen per paragraph and
 * read from `data-pb-style`, which is emitted only for coverflow so the ring's
 * markup is unchanged.
 *
 * THE TWO STYLES END DIFFERENTLY, ON PURPOSE.
 *
 * The COVERFLOW loops: the cards wrap and the count starts over, because a
 * card sliding from the last position to the first is one step like any other.
 *
 * The RING stops at each end and disables the arrow there; autoplay reverses. It
 * cannot loop, because its slides are the faces of a cylinder — returning from
 * the last to the first is a full revolution through every intermediate face
 * inside one transition, which reads as a violent spin rather than a loop. At
 * ten slides it looks broken. This is why the original removed it.
 *
 * Filename:     paragraph-bundle-3d-carousel.js
 * Website:      https://www.flashwebcenter.com
 * Developer:    Alaa Haddad https://www.alaahaddad.com
 */
// phpcs:disable Drupal.NamingConventions.UpperCaseConstant
// phpcs:disable Generic.PHP.UpperCaseConstant
// phpcs:disable Squiz.WhiteSpace.OperatorSpacing

((Drupal) => {
  const { attachWidgets, autoplay, debounce, keyboard, motion, swipe } =
    Drupal.paragraphsBundles;

  const PARAGRAPHS_BUNDLES = 'paragraphs-bundles';
  const PB_3D_CAROUSEL = 'pb-3d-carousel';
  const PB_3D_CAROUSEL__RING = 'pb-3d-carousel__ring';
  const PB_3D_CAROUSEL__SLIDE = 'pb-3d-carousel__slide';
  const PB_NAV__PLAY = 'pb-nav__play';
  const PB_NAV__PAUSE = 'pb-nav__pause';
  const PB_IS_ACTIVE = 'pb-is-active';

  const PARAGRAPHS_BUNDLES_PB_3D_CAROUSEL = `.${PARAGRAPHS_BUNDLES}.${PB_3D_CAROUSEL}`;
  const PARAGRAPHS_BUNDLES_PB_3D_CAROUSEL_PB_3D_CAROUSEL__RING = `${PARAGRAPHS_BUNDLES_PB_3D_CAROUSEL} .${PB_3D_CAROUSEL__RING}`;

  const PB_3D_CAROUSEL__RING_OWNED_SLIDE = `:scope > .${PB_3D_CAROUSEL__SLIDE}`;

  const ONCE_PB_PARAGRAPH_BUNDLE_3D_CAROUSEL_RING =
    'pb-paragraph-bundle-3d-carousel-ring';

  /**
   * The share of the ring that must be on screen for autoplay to run.
   */
  const VISIBLE_RATIO = 0.2;

  /**
   * How far the window width must change before the ring is laid out again.
   */
  const RELAYOUT_MIN_WIDTH_CHANGE = 50;

  /**
   * Sets up one 3D carousel ring.
   *
   * @param {HTMLElement} ring
   *   The `.pb-3d-carousel__ring` element.
   * @param {AbortSignal} signal
   *   The widget's signal from attachWidgets(); every listener, the autoplay
   *   controller and the swipe use it, and its abort restores the markup.
   */
  const setupRing = (ring, signal) => {
    const ringId = ring.id;
    const uniqueId = ringId.replace(/^pb-3d-carousel__ring-/, '');
    const cells = ring.querySelectorAll(PB_3D_CAROUSEL__RING_OWNED_SLIDE);
    const cellCount = cells.length;

    if (cellCount === 0) {
      return;
    }

    const root = ring.closest(PARAGRAPHS_BUNDLES_PB_3D_CAROUSEL);
    const slideNumberElement = document.getElementById(
      `pb-3d-carousel__index-${uniqueId}`,
    );
    // The visible counter above shows only the digit and is hidden from
    // assistive technology. The ring is named by this visually hidden
    // "Slide N of M" label (kept current, not live), and the live region
    // below speaks the same words, but only after a user action.
    const labelElement = document.getElementById(
      `pb-3d-carousel__label-${uniqueId}`,
    );
    const announcer = document.getElementById(
      `pb-3d-carousel__announcer-${uniqueId}`,
    );
    const prevButton = document.getElementById(
      `pb-3d-carousel__prev-${uniqueId}`,
    );
    const nextButton = document.getElementById(
      `pb-3d-carousel__next-${uniqueId}`,
    );
    const playPauseButton = document.getElementById(
      `pb-3d-carousel__play-pause-${uniqueId}`,
    );

    // WHICH GEOMETRY, read from the markup rather than from a setting the
    // script could disagree with. The attribute is emitted only for
    // coverflow, so a ring renders from exactly the markup it always had.
    const style =
      ring.getAttribute('data-pb-style') === 'coverflow' ? 'coverflow' : 'ring';

    // The coverflow look. Fixed values, the same kind of constant as the
    // ring's `perspective: 40rem` — none of them is a setting, and none of
    // them caps how many slides an editor may add.
    // How much of the slide's own width the CENTRE card occupies. The
    // slide's layout box is whatever the width, height and breakpoint
    // settings made it; this shrinks it by transform alone so there is
    // room either side for its neighbors. Nothing here overrides CSS.
    const CF_CENTRE_SCALE = 0.62;
    const CF_SPACING = 0.72;
    const CF_TILT = 45;
    // How far each step back pushes a card, as a share of the card's own
    // width. It was a fixed 120px, which looked deep on a small fan and
    // flat on a wide one; 0.21 is 120px on the usual 576px card.
    const CF_DEPTH_RATIO = 0.21;
    const CF_SHRINK = 0.16;
    const CF_MIN_SCALE = 0.3;

    let currentIndex = 0;

    // RING ONLY. Which way the drum is traveling, reversed at each end.
    // The coverflow never reads it: it wraps, and takes its step as an
    // argument so a Prev click cannot leave autoplay running backwards.
    let direction = 1;
    // Set by a user action so the next counter update is announced; the
    // autoplay timer and resizes stay silent.
    let announceNext = false;
    // The slide last reported through pb:slidechange, so a re-layout on
    // the same slide stays silent.
    let reportedIndex = -1;
    let lastKnownWidth = window.innerWidth;
    // The side the next slide waits on: 1 is right, -1 is left (RTL). Set by
    // buildCarousel(), so the slides and the ring's turn always agree.
    let side = 1;

    // 0 (or no value) turns rotation off; autoplay.create() then returns
    // a controller that only reports slide changes.
    const rotationDelay =
      Number.parseInt(ring.getAttribute('data-rotation-delay'), 10) || 0;

    /**
     * Marks an arrow disabled or enabled without hiding it.
     *
     * @param {HTMLElement|null} button - The arrow button.
     * @param {boolean} disabled - Whether the arrow is at an end.
     */
    const setArrowDisabled = (button, disabled) => {
      if (!button) {
        return;
      }
      button.classList.toggle('pb-is-disabled', disabled);
      if (disabled) {
        button.setAttribute('aria-disabled', 'true');
      } else {
        button.removeAttribute('aria-disabled');
      }
    };

    /**
     * Disables the prev/next arrow at an end of the ring.
     */
    const updateNavVisibility = () => {
      // THE RING HAS ENDS. It ping-pongs, so at the first slide there is
      // nothing before and at the last nothing after. The arrow at an end
      // stays in place but is disabled, so the controls never shift.
      // aria-disabled (not the disabled attribute) keeps a focused arrow
      // focused when the last click brings it to the end.
      //
      // THE FAN HAS NONE. It wraps, so both arrows always do something.
      const looping = style === 'coverflow';
      setArrowDisabled(prevButton, !looping && currentIndex === 0);
      setArrowDisabled(nextButton, !looping && currentIndex === cellCount - 1);
    };

    /**
     * Gets stable carousel geometry for the current slide count.
     *
     * @return {{theta: number, radius: number}}
     *   Rotation angle and Z radius.
     */
    const getCarouselGeometry = () => {
      if (cellCount <= 1) {
        return { theta: 0, radius: 0 };
      }

      const theta = 360 / cellCount;
      const radius = Math.round(
        ring.offsetWidth / 2 / Math.tan(Math.PI / cellCount),
      );

      return { theta, radius };
    };

    /**
     * Hands the ring's measured width to the stylesheet.
     *
     * The default perspective is this width times
     * --pb-3d-perspective-ratio (base stylesheet), so the 3D view is the
     * same at every width and every screen. Both geometries call it on
     * attach and after every resize. A Perspective field value still
     * wins: its generated rule targets the paragraph id.
     */
    const setRingWidth = () => {
      ring.parentElement?.style.setProperty(
        '--pb-3d-ring-width',
        `${ring.offsetWidth}px`,
      );
    };

    /**
     * Which cards are shown, and where the group sits — derived from the box.
     *
     * 🚨 THIS IS THE FIX FOR THREE FAILED LAYOUTS, and the failure was
     * never the constants. Every earlier version placed a card at
     * `(index - currentIndex) * step`, anchored on the CURRENT card. At
     * slide 1 every offset is positive, so the cards could only ever run
     * off to one side — a receding staircase with half the box empty.
     * Narrowing the cards changed the spacing and not the shape, which is
     * what proved the constants were not the problem.
     *
     * The maintainer, having looked at it: "it must load on the center".
     *
     * So the group is centered on ITS OWN midpoint rather than on the
     * current card. At slide 1 the run is clamped at the start, and the
     * room that would have been wasted on the empty left is handed to the
     * right instead, which keeps the arrangement centered and full at the
     * first slide, in the middle and at the last alike.
     *
     * NOTHING HERE IS A SETTING. How many cards fit comes from the box
     * width and the card width, both of which the browser already knows —
     * "the user adds as many as they want", so no count is ever asked for
     * and adding a twentieth slide changes nothing about the first.
     *
     * @return {{cardWidth: number, step: number, lo: number, hi: number, centre: number}}
     *   Card width and step in px, the first and last card shown, and the
     *   index the group is centered on.
     */
    const getCoverflowLayout = () => {
      // THE SLIDE'S REAL WIDTH, whatever the editor's width setting and
      // the breakpoint have made it. Nothing here assumes a size, which is
      // what lets the fan follow the settings instead of fighting them.
      const cardWidth = cells[0]?.offsetWidth || ring.offsetWidth;

      // SPLIT THE CHILDREN AROUND ONE CENTRE CARD. The maintainer's rule:
      // "we count the children, then we try to split, if it is 5 then
      // 2 1 2, but if it is 8 may be 3 1 4". An odd remainder goes to the
      // side of the next slides: right, or left in RTL.
      const left = Math.floor((cellCount - 1) / 2);
      const right = cellCount - 1 - left;

      const step = CF_SPACING * cardWidth * CF_CENTRE_SCALE;

      // HOW FAR OUT A CARD CAN BE AND STILL BE SEEN. A card beyond this is
      // painted and then clipped to nothing, so it must not stay in the
      // tab order: a keyboard user would otherwise walk every link in
      // every slide of a twelve-slide coverflow, landing on content that
      // cannot be scrolled into view.
      //
      // 🚨 MEASURE THE BOX THAT CLIPS, NOT THE RING. `overflow: hidden`
      // sits on the ROOT (.pb-3d-carousel), and BELOW the chosen
      // breakpoint on the inner as well — never on the ring. The ring is
      // routinely narrower than the root, so measuring it hides cards that
      // are plainly visible: on a 600px ring inside a wider root it gives
      // maxDist 1 and turns a 2|1|2 fan into 1|1|1.
      //
      // Which box clips is read from the cascade rather than assumed, so
      // this stays correct at every breakpoint. If neither clips, nothing
      // is hidden — the safe direction.
      const inner = ring.parentElement;
      const clipWidth = Math.min(
        root instanceof HTMLElement ? root.offsetWidth : Infinity,
        inner instanceof HTMLElement &&
          getComputedStyle(inner).overflow === 'hidden'
          ? inner.offsetWidth
          : Infinity,
      );

      // A card counts as seen while any of it is inside the clip, so half
      // a centre-scaled card is allowed past the edge.
      const reach = clipWidth / 2 + (cardWidth * CF_CENTRE_SCALE) / 2;
      const maxDist = Number.isFinite(reach)
        ? Math.max(1, Math.floor(reach / step))
        : cellCount;

      return { cardWidth, left, right, step, maxDist };
    };

    /**
     * Which card sits in a given slot, wrapping round the ends.
     *
     * 🚨 WRAPPING IS WHY THE CENTRING PROBLEM DISAPPEARS. Three layouts
     * failed trying to centre a one-sided fan, because at slide 1 there
     * was nothing to the left to draw. With the list treated as a loop
     * there is ALWAYS a card for every slot, so the centre card sits at
     * x = 0 on the first slide, the last slide and every slide between,
     * with neighbors on both sides. No special case, nothing to clamp.
     *
     * @param {number} slot - Slots from the centre; negative is a previous
     *   slide: on the left, or on the right in RTL.
     *
     * @return {number} The cell index that belongs in that slot.
     */
    const coverflowIndexAt = (slot) =>
      (((currentIndex + slot) % cellCount) + cellCount) % cellCount;

    // Each card's slot at the previous layout, so a card that WRAPS can be
    // told apart from one that merely moves. Empty until the first layout.
    const lastSlot = new Map();

    let cssDuration = null;

    /**
     * The stylesheet's transition duration for a card, in milliseconds.
     *
     * Read from the cascade rather than repeated here, so the wrap below
     * always runs on the same clock as the cards sliding beside it.
     *
     * @param {HTMLElement} cell - A card.
     *
     * @return {number} Duration in ms; 0 when none is declared.
     */
    const cssDurationOf = (cell) => {
      // Memoised on first use. By construction that is the first wrap,
      // when the card still carries no inline transition of its own, so
      // this reads the stylesheet rather than an earlier override.
      if (cssDuration !== null) {
        return cssDuration;
      }
      cell.style.transition = '';
      const raw = getComputedStyle(cell).transitionDuration.split(',')[0];
      const value = parseFloat(raw);
      if (!Number.isFinite(value)) {
        cssDuration = 0;
        return 0;
      }

      cssDuration = raw.trim().endsWith('ms') ? value : value * 1000;
      return cssDuration;
    };

    /**
     * Lays the cards on an open arc, centered in the box.
     *
     * Depth, tilt and scale come from the distance to the CURRENT card, so
     * that one reads as the front of the stack. The horizontal position
     * comes from the distance to the GROUP'S centre, which is what keeps
     * the arrangement in the middle of the box.
     */
    const applyCoverflow = () => {
      const reducedMotion = motion.reducedMotion();

      // The centre card is shrunk by TRANSFORM, never by CSS width, so the
      // slide keeps the box the width, height and breakpoint settings gave
      // it. Everything else is measured from that shrunken width.
      //
      // ⚠ Nothing below may call setAttribute('style', …) or write
      // cssText. Every style change here is a CSSOM property write, which
      // is what keeps this widget clean under a Content-Security-Policy
      // with no 'unsafe-inline' — CSP governs the style CONTENT ATTRIBUTE,
      // not .style.prop mutations. The reason is invisible to a reader
      // looking only at this function, hence the note.
      const { cardWidth, left, right, step, maxDist } = getCoverflowLayout();
      setRingWidth();
      const depth = CF_DEPTH_RATIO * cardWidth;

      // Slot first, card second. Every slot from -left to +right is filled
      // because the list wraps, so no side is ever empty.
      const placed = new Map();

      for (let slot = -left; slot <= right; slot++) {
        const dist = Math.abs(slot);
        const dir = Math.sign(slot);
        const scale = Math.max(
          CF_CENTRE_SCALE * (1 - dist * CF_SHRINK),
          CF_MIN_SCALE,
        );

        placed.set(coverflowIndexAt(slot), {
          slot,
          x: side * slot * step,
          z: -dist * depth,
          ry: -side * dir * CF_TILT,
          scale,
          dist,
        });
      }

      cells.forEach((cell, index) => {
        const at = placed.get(index);

        // UNREACHABLE BY CONSTRUCTION, and kept only as belt and braces.
        // The loop walks `cellCount` consecutive integers and
        // coverflowIndexAt() maps them through `mod cellCount`, so they
        // form a complete residue system: every index 0…cellCount-1 gets
        // exactly one slot, at every N including 1 and 2.
        //
        // ⚠ An earlier version of this comment said it "bites when a
        // duplicate index would be needed, i.e. very few slides". That was
        // false — no N produces a duplicate — and a wrong comment about an
        // unreachable branch is worse than no comment.
        if (!at) {
          cell.style.opacity = '0';
          cell.style.transition = reducedMotion ? 'none' : '';
          return;
        }

        // Beyond maxDist the card is clipped by the wrapper's
        // `overflow: hidden`. Hiding it here is what lets the a11y pass
        // below take opacity as its single source of truth for "on
        // screen", instead of repeating this arithmetic and drifting.
        // 🚨 A WRAPPING CARD MUST NOT SLIDE. The deck is a loop, so on
        // every step one card leaves one end and reappears at the other.
        // A normal transition animates that as a card flying across the
        // whole fan — measured 2026-09-25 on a twelve-card coverflow, card
        // 8 traveled 472px across the others and was still 20% opaque
        // half way. Instead it fades out, jumps while invisible, and fades
        // in at its new end, on the same clock as the cards around it.
        //
        // "Wrapping" is a slot change of more than half the deck: a card
        // that merely moves shifts by the step, one that wraps shifts by
        // the deck size minus the step, and only one of those can exceed
        // half.
        const previous = lastSlot.get(index);
        lastSlot.set(index, at.slot);
        const wraps =
          !reducedMotion &&
          previous !== undefined &&
          Math.abs(at.slot - previous) * 2 > cellCount;

        // ⚠ THE ORDER BELOW IS LOAD-BEARING. The transition must be set,
        // and the duration read, BEFORE the new transform is written.
        // Reading computed style after the write forces a style recalc
        // that starts the ordinary slide on the spot, and no later change
        // to `transition` cancels it — the first version of this fix did
        // exactly that and the card still flew across (measured).
        const duration = wraps ? cssDurationOf(cell) : 0;
        const animated =
          wraps && duration > 0 && typeof cell.animate === 'function';
        if (animated) {
          // The transform jumps at the half-way mark, when the fade below
          // has the card fully transparent.
          cell.style.transition = `transform 0s ${duration / 2}ms, opacity 0s`;
        } else {
          cell.style.transition = reducedMotion || wraps ? 'none' : '';
        }

        const fromOpacity = cell.style.opacity || '1';
        cell.style.opacity = at.dist > maxDist ? '0' : '1';
        cell.style.zIndex = String(100 - at.dist);
        cell.style.transform =
          `translateX(${at.x}px) ` +
          `translateZ(${at.z}px) ` +
          `rotateY(${at.ry}deg) ` +
          `scale(${at.scale})`;

        if (animated) {
          // Opacity is driven by this animation alone; when it ends, the
          // inline value written above takes over.
          cell.animate(
            [
              { opacity: fromOpacity },
              { opacity: 0, offset: 0.5 },
              { opacity: cell.style.opacity },
            ],
            { duration, easing: 'ease-in-out' },
          );
        }
      });

      // THE RING ITSELF NEVER MOVES in a coverflow — the cards do. That is
      // the structural difference from the drum, where the ring carries
      // the rotation and the cells are fixed to it.
      ring.style.transform = '';
      ring.style.transition = reducedMotion ? 'none' : '';
    };

    /**
     * Updates the visible slide counter and its label.
     */
    const updateCounter = () => {
      const label = Drupal.t('Slide @current of @total', {
        '@current': currentIndex + 1,
        '@total': cellCount,
      });

      if (slideNumberElement) {
        slideNumberElement.textContent = String(currentIndex + 1);
      }
      if (labelElement) {
        labelElement.textContent = label;
      }
      if (announcer && announceNext) {
        announcer.textContent = label;
      }
      announceNext = false;
    };

    /**
     * Positions cells in the 3D ring.
     */
    const buildCarousel = () => {
      side = getComputedStyle(ring).direction === 'rtl' ? -1 : 1;

      if (style === 'coverflow') {
        // ⚠ NO applyCoverflow() HERE. Both callers — attach and the resize
        // handler — call updateSlide() immediately after this, and that
        // lays the cards out. Doing it twice measured offsetWidth, wrote
        // every cell, then measured again: a forced synchronous layout
        // between two identical passes, for nothing.
        //
        // The ring branch below is NOT the same shape and must keep both
        // calls: there buildCarousel() positions the cells and
        // updateSlide() rotates the ring — different work, not repeated
        // work.
        cells.forEach((cell) => cell.classList.remove(PB_IS_ACTIVE));
        cells[0]?.classList.add(PB_IS_ACTIVE);
        return;
      }

      const { theta, radius } = getCarouselGeometry();

      setRingWidth();

      const reducedMotion = motion.reducedMotion();

      cells.forEach((cell, index) => {
        cell.style.opacity = '1';
        cell.style.transform = `rotateY(${side * theta * index}deg) translateZ(${radius}px)`;
        cell.style.transition = reducedMotion ? 'none' : '';
      });

      ring.style.transition = reducedMotion ? 'none' : '';
      cells.forEach((cell) => cell.classList.remove(PB_IS_ACTIVE));
      cells[0]?.classList.add(PB_IS_ACTIVE);
      updateNavVisibility();
    };

    /**
     * Fires pb:slidechange when the slide shown has changed.
     *
     * Called from updateSlide(), the one function that shows a slide, so
     * timer ticks, user moves and the reset after a resize all report,
     * also when rotation is off.
     */
    const reportSlide = () => {
      if (currentIndex !== reportedIndex) {
        reportedIndex = currentIndex;
        // rotation is created further down from advanceSlide(), which reaches
        // this function through updateSlide(): the two refer to each other, and
        // this code runs only after both exist.
        // eslint-disable-next-line no-use-before-define
        rotation.slideChanged(currentIndex, cellCount);
      }
    };

    /**
     * Updates ring transform and slide state.
     */
    const updateSlide = () => {
      if (style === 'coverflow') {
        applyCoverflow();

        // SEVERAL CARDS ARE READABLE AT ONCE, so `inert` follows what is
        // actually on screen rather than what is centered. A coverflow
        // whose flanking cards were inert would look right and be
        // unusable.
        //
        // 🚨 CORRECTED: an earlier version marked EVERY card reachable,
        // reasoning that the split places them all. It does — but the
        // wrapper clips anything past `maxDist`, so a keyboard user walked
        // every link in all twelve slides and focus landed on content that
        // could not be brought into view. Placed is not the same as shown,
        // and `ACCESSIBILITY.md` promises off-screen slides stay out of
        // the tab order.
        //
        // applyCoverflow() has just written opacity, so that IS what is on
        // screen. Reading it back keeps one source of truth rather than
        // recomputing the distance here and letting the two drift.
        // The centre card alone is in the Tab order (roving tabindex); a
        // flanking card's own links stay reachable while it is shown.
        cells.forEach((cell, index) => {
          const shown = cell.style.opacity !== '0';
          const isActive = index === currentIndex;

          cell.setAttribute('aria-hidden', String(!shown));
          cell.toggleAttribute('inert', !shown);
          cell.tabIndex = isActive ? 0 : -1;
          cell.classList.toggle(PB_IS_ACTIVE, isActive);
        });

        // Still one announcement, naming the centre card. Reading five
        // slides out at once would be worse, not better.
        updateCounter();
        updateNavVisibility();
        reportSlide();
        return;
      }

      const { theta, radius } = getCarouselGeometry();
      const angle = side * theta * currentIndex * -1;
      const reducedMotion = motion.reducedMotion();

      ring.style.transition = reducedMotion
        ? 'none'
        : 'transform 0.8s ease-in-out';
      ring.style.transform = `translateZ(${-radius}px) rotateY(${angle}deg)`;

      // Roving tabindex: the active slide alone is in the Tab order.
      cells.forEach((cell, index) => {
        const isActive = index === currentIndex;
        cell.setAttribute('aria-hidden', String(!isActive));
        cell.toggleAttribute('inert', !isActive);
        cell.tabIndex = isActive ? 0 : -1;
        cell.classList.toggle(PB_IS_ACTIVE, isActive);
      });

      updateCounter();
      updateNavVisibility();
      reportSlide();
    };

    /**
     * Moves one slide. The two geometries end differently, on purpose.
     *
     * @param {number} step - 1 forward, -1 back. The coverflow uses it
     *   directly; the ring keeps its own `direction` so autoplay can
     *   bounce, which is that geometry's original behaviour.
     */
    const advanceSlide = (step = 1) => {
      if (cellCount <= 1) {
        currentIndex = 0;
        direction = 1;
        updateSlide();
        return;
      }

      if (style === 'coverflow') {
        // THE FAN WRAPS. A card sliding from the last position to the
        // first is one step like any other, so the loop is invisible and
        // the count simply starts over. The step is an argument rather
        // than shared state, so a Prev click moves back once and leaves
        // autoplay traveling forwards.
        currentIndex = (currentIndex + step + cellCount) % cellCount;
        updateSlide();
        return;
      }

      // 🚨 THE RING PING-PONGS, AND THAT IS DELIBERATE — restored
      // 2026-09-24 after it was briefly made to wrap like the fan.
      //
      // The maintainer: "the loop in the old style was removed for a
      // reason, if you have 10 items, it loop fast and it looks like
      // broken, because you have to rotate all items in a second".
      //
      // It follows from the geometry. These slides are the faces of a
      // cylinder, so returning from the last to the first is not one step
      // — it is a full revolution through every intermediate face, inside
      // a single transition. It reads as a violent spin, not as a loop,
      // and the more slides there are the worse it looks. The fan has no
      // such problem because nothing rotates; the cards just move along.
      //
      // So the ring reverses at each end instead, and `direction` carries
      // that between ticks. updateNavVisibility() disables the arrow at
      // each end to show the user there is nothing further that way.
      currentIndex += direction;

      if (currentIndex >= cellCount) {
        currentIndex = cellCount - 2;
        direction = -1;
      } else if (currentIndex < 0) {
        currentIndex = 1;
        direction = 1;
      }

      updateSlide();
    };

    /**
     * Shows a slide chosen by the visitor.
     *
     * @param {number} target - The index to show.
     */
    const goTo = (target) => {
      if (cellCount <= 1 || target === currentIndex) {
        return;
      }

      // The RING carries direction between ticks, so a manual move also
      // sets which way autoplay then travels — that is its original
      // behaviour and the bounce depends on it.
      //
      // The FAN never writes shared state, so one Prev click cannot leave
      // autoplay running backwards for ever.
      if (style !== 'coverflow') {
        direction = target > currentIndex ? 1 : -1;
      }

      currentIndex = target;
      announceNext = true;
      updateSlide();
      // The next slide gets a full interval after a user move.
      // eslint-disable-next-line no-use-before-define
      rotation.restart();
    };

    /**
     * Moves one slide for an arrow click or a swipe.
     *
     * @param {number} step - Direction step (-1 or 1).
     */
    const manualAdvance = (step) => {
      if (cellCount <= 1) {
        return;
      }

      if (style === 'coverflow') {
        goTo((currentIndex + step + cellCount) % cellCount);
        return;
      }

      // The ring stops at its ends for the visitor: an arrow, key or
      // swipe past an end does nothing, as its disabled arrow says. Only
      // autoplay bounces back from an end.
      const target = currentIndex + step;
      if (target >= 0 && target < cellCount) {
        goTo(target);
      }
    };

    /**
     * Lays the ring out again after a significant window resize.
     *
     * A rotation of the device resizes the window too, so this one path
     * covers both.
     */
    const relayout = debounce(
      () => {
        const newWidth = window.innerWidth;
        if (Math.abs(newWidth - lastKnownWidth) < RELAYOUT_MIN_WIDTH_CHANGE) {
          return;
        }
        lastKnownWidth = newWidth;
        currentIndex = 0;
        direction = 1;
        buildCarousel();
        updateSlide();
        // eslint-disable-next-line no-use-before-define
        rotation.restart();
      },
      200,
      signal,
    );

    // Created before the first layout, so the first slide is reported.
    // The timer, the Play/Pause button (label, icons, its classes
    // pb-nav__pause while playing and pb-nav__play while paused), the
    // hover and focus holds, the visibility check, the hidden-tab pause
    // and reduced motion all live in autoplay.create(). The ring
    // geometry's bounce stays here, in advanceSlide().
    const rotation = autoplay.create(ring, signal, {
      interval: rotationDelay,
      onTick: () => advanceSlide(),
      button: playPauseButton,
      hoverTarget: ring,
      // Keyboard focus anywhere in the carousel (slides, arrows, the
      // play/pause button) holds rotation, so a slide never turns away
      // from a keyboard user.
      focusRoot: root || ring,
      visibleRatio: VISIBLE_RATIO,
      classes: { playing: PB_NAV__PAUSE, paused: PB_NAV__PLAY },
      labels: {
        play: Drupal.t('Play carousel'),
        pause: Drupal.t('Pause carousel'),
      },
      canRun: () => cellCount > 1,
    });

    buildCarousel();

    if (playPauseButton) {
      playPauseButton.style.display = 'flex';
    }

    updateSlide();

    nextButton?.addEventListener(
      'click',
      () => {
        if (nextButton.getAttribute('aria-disabled') === 'true') {
          return;
        }
        manualAdvance(1);
      },
      { signal },
    );
    prevButton?.addEventListener(
      'click',
      () => {
        if (prevButton.getAttribute('aria-disabled') === 'true') {
          return;
        }
        manualAdvance(-1);
      },
      { signal },
    );
    // A native <button> already turns Enter and Space into one click, so
    // the Play/Pause button needs no keydown listener; autoplay.create()
    // binds its click.

    ring.addEventListener(
      'keydown',
      (event) => {
        // Leave arrow keys to form fields and editable text in a slide.
        const { target } = event;
        if (
          target instanceof HTMLElement &&
          (target.isContentEditable ||
            target.closest('input, textarea, select'))
        ) {
          return;
        }
        // The fan wraps, the ring stops at its ends.
        const next = keyboard.rovingIndex(event, cellCount, currentIndex, {
          loop: style === 'coverflow',
        });
        if (next === null) {
          return;
        }
        event.preventDefault();

        // FOCUS FOLLOWS A KEYBOARD MOVE. The key was pressed with focus in
        // a slide; goTo() makes the old slide inert, and a browser drops
        // focus from an inert subtree to the body, where the next arrow
        // key reaches nothing. So focus moves to the new active slide when
        // it was in the old active slide, or in a coverflow card the move
        // takes off screen. A coverflow card still shown keeps focus.
        // Only this handler moves focus: the arrows, Play/Pause and swipe
        // leave it where it is, as the WAI-ARIA APG carousel pattern
        // requires for its controls
        // (https://www.w3.org/WAI/ARIA/apg/patterns/carousel/), and
        // autoplay never runs while focus is inside the carousel.
        const focusedCell = Array.from(cells).find(
          (cell) => target instanceof Node && cell.contains(target),
        );
        const previousCell = cells[currentIndex];
        goTo(next);
        const activeCell = cells[currentIndex];
        if (
          focusedCell &&
          activeCell !== focusedCell &&
          (focusedCell === previousCell || focusedCell.inert)
        ) {
          // The ring and the fan move by transform, so the browser must
          // not scroll the page to the slide as well.
          activeCell.focus({ preventScroll: true });
        }
      },
      { signal },
    );

    // A finger moving left (right in RTL) shows the next slide.
    swipe(ring, signal, {
      axis: 'x',
      onSwipe: (swipeDirection, step) => {
        manualAdvance(step);
      },
    });

    window.addEventListener('resize', relayout, { signal });

    // Put the markup back as the template rendered it, so a re-attach
    // starts clean: the first slide shown and in the Tab order, every other
    // slide hidden, inert and tabindex -1.
    signal.addEventListener(
      'abort',
      () => {
        ring.style.transform = '';
        ring.style.transition = '';
        cells.forEach((cell, index) => {
          const isFirst = index === 0;
          cell.style.opacity = '';
          cell.style.transform = '';
          cell.style.transition = '';
          cell.classList.remove(PB_IS_ACTIVE);
          cell.setAttribute('aria-hidden', String(!isFirst));
          cell.toggleAttribute('inert', !isFirst);
          cell.tabIndex = isFirst ? 0 : -1;
        });
        // A ring's arrow at an end leaves detach enabled again.
        setArrowDisabled(prevButton, false);
        setArrowDisabled(nextButton, false);
      },
      { once: true },
    );
  };

  Drupal.behaviors.paragraphBundle3dCarousel = attachWidgets({
    onceId: ONCE_PB_PARAGRAPH_BUNDLE_3D_CAROUSEL_RING,
    selector: PARAGRAPHS_BUNDLES_PB_3D_CAROUSEL_PB_3D_CAROUSEL__RING,
    setup: setupRing,
  });
})(Drupal);
