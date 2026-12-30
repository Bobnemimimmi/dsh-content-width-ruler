window.__ModuleLoader__.load({
  id: 'dsh-content-width-ruler',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    // ---- Native conversation content-width rules (DSH 0.4.0-rc.2) ----
    const DEFAULT_MIN = 680;
    const DEFAULT_MAX = 920;
    const DEFAULT_MAX_AXIS_ON_BODY = 880;
    const DEFAULT_RATIO = 0.64;
    const PREF_MIN = 640;
    const EDGE_BUDGET = 176;
    const DISPLAY_STEP = 100; // quantize the readout to 0.01 CSS px

    // Even with snapping off, the 0.00 default position keeps a tiny magnet:
    // while the one-side displacement stays within this many display px the
    // rendered edge stays exactly on the default width.
    const ZERO_MAGNET = 1;

    // The arrow should sit on the optical center of the digits, which is a
    // little lower than the line-box center because of font metrics.
    const ARROW_NUDGE_Y = 1.5;

    // ---- Native sidebar width rules (DSH 0.2.2-rc.5) ----
    const SIDEBAR_DEFAULT = 280; // SIDEBAR_DEFAULT in ui-layout columns.ts
    const RIGHTBAR_MIN = 300;
    const RIGHTBAR_DEFAULT_RATIO = 0.45;

    const HANDLE_SELECTOR = '[data-width-handle]';
    const CONTENT_SELECTOR = '[data-conversation-content]';
    const SIDEBAR_HANDLE_SELECTOR = '[data-side="sidebar"], [data-side="rightbar"]';
    const SIDEBAR_CHIP_GAP = 6;

    // Native content-width preference (read on release when snapping is on).
    const HOST_WIDTH_KEY = 'dsh.conversation.contentWidth';
    const HOST_WIDTH_VAR = '--dsh-chat-user-width';
    const COLUMN_WIDTH_VAR = '--dsh-conversation-column-width';
    const CONTENT_WIDTH_RESOLVED_VAR = '--dsh-chat-content-width-resolved';
    const END_INSET_VAR = '--dsh-chat-end-inset';

    const SNAP_KEY = 'dsh-content-width-ruler.snapStep';
    const SNAP_DEFAULT = 2;
    const SNAP_OPTIONS = [
      { value: 0, label: '关', hint: '关闭位置吸附（原生连续拖动，仅保留默认宽度 0.00 的磁吸）' },
      { value: 1, label: '1', hint: '正文边界每次移动 1 像素' },
      { value: 2, label: '2', hint: '正文边界每次移动 2 像素（默认）' },
      { value: 5, label: '5', hint: '正文边界每次移动 5 像素' },
      { value: 10, label: '10', hint: '正文边界每次移动 10 像素' },
    ];

    const snapState = { value: null, listeners: new Set() };

    function defaultWidth(columnWidth, axisOnBody = false) {
      const cap = axisOnBody ? DEFAULT_MAX_AXIS_ON_BODY : DEFAULT_MAX;
      return Math.max(DEFAULT_MIN, Math.min(columnWidth * DEFAULT_RATIO, cap));
    }

    function maxDraggedWidth(columnWidth) {
      return Math.max(PREF_MIN, columnWidth - EDGE_BUDGET);
    }

    function clampDraggedWidth(width, columnWidth) {
      return Math.min(Math.max(width, PREF_MIN), maxDraggedWidth(columnWidth));
    }

    function quantize(value) {
      return Math.round(value * DISPLAY_STEP) / DISPLAY_STEP;
    }

    // The right panel opens at max(300, round(45% * viewport)) and then keeps
    // its pixel width; the readout uses that same formula as its 0.00 baseline.
    function rightbarDefault(viewportWidth) {
      return Math.max(RIGHTBAR_MIN, Math.round(viewportWidth * RIGHTBAR_DEFAULT_RATIO));
    }

    /**
     * DSH 0.4.0 moved the width axis onto the Conversation body itself: the
     * column width and the user-width preference are inline properties of the
     * body (registered without inheritance) instead of the column wrapper.
     */
    function usesBodyAxis(body) {
      return (
        body.style.getPropertyValue(COLUMN_WIDTH_VAR) !== '' ||
        body.style.getPropertyValue(HOST_WIDTH_VAR) !== ''
      );
    }

    /** Content-width change per pixel of pointer travel (DSH 0.4.0+). */
    function widthPerPixel(body, axisOnBody) {
      if (!axisOnBody) return 2;
      const scrollport = body.querySelector('[data-conversation-scroll]');
      if (!scrollport) return 2;
      return Number.parseFloat(getComputedStyle(scrollport).paddingInlineEnd) > 0 ? 1 : 2;
    }

    /** End reserve inset (px) that shifts the centered column, 0 in old DSH. */
    function readEndInset(body) {
      const value = Number.parseFloat(getComputedStyle(body).getPropertyValue(END_INSET_VAR));
      return Number.isFinite(value) && value > 0 ? value : 0;
    }

    function storedWidth(body) {
      const holders = [body, body.parentElement];
      for (const holder of holders) {
        if (!holder) continue;
        const raw = holder.style.getPropertyValue(HOST_WIDTH_VAR);
        const value = Number.parseFloat(raw);
        if (Number.isFinite(value) && value > 0) return value;
      }
      return null;
    }

    function currentWidth(body, axisOnBody) {
      const column = body.offsetWidth;
      const stored = storedWidth(body);
      if (stored !== null) return clampDraggedWidth(stored, column);
      return defaultWidth(column, axisOnBody);
    }

    /** Read the persisted snap step, tolerating missing or foreign values. */
    function readSnapStep() {
      try {
        const raw = window.localStorage.getItem(SNAP_KEY);
        if (raw === null) return SNAP_DEFAULT;
        const value = Number.parseInt(raw, 10);
        return SNAP_OPTIONS.some((option) => option.value === value) ? value : SNAP_DEFAULT;
      } catch (error) {
        return SNAP_DEFAULT;
      }
    }

    function getSnapStep() {
      if (snapState.value === null) snapState.value = readSnapStep();
      return snapState.value;
    }

    function setSnapStep(value) {
      if (!SNAP_OPTIONS.some((option) => option.value === value)) return;
      snapState.value = value;
      try {
        window.localStorage.setItem(SNAP_KEY, String(value));
      } catch (error) {
        // Persistence is a nicety; the in-memory preference still applies.
      }
      snapState.listeners.forEach((listener) => listener(value));
    }

    /** Snap a signed one-side displacement (px) to the configured step. */
    function snapDisplacement(displacement, step) {
      return Math.round(displacement / step) * step;
    }

    /**
     * Width a content drag currently renders at. The cursor width advances by
     * `outward * scale` per pointer pixel exactly like the native handle:
     * scale is 2 in the centered layout and 1 while the scrollport reserves an
     * end inset. Snapping on: the width follows the step grid. Snapping off:
     * the width stays continuous except for a small magnet on the default width.
     */
    function dragGeometry(snapshot) {
      const column = snapshot.column;
      const scale = snapshot.scale;
      const natural = defaultWidth(column, snapshot.bodyAxis);
      const raw = clampDraggedWidth(snapshot.widthCursor, column);
      const clampedEdge =
        snapshot.widthCursor > maxDraggedWidth(column) + 0.001
          ? 'max'
          : snapshot.widthCursor < PREF_MIN - 0.001
            ? 'min'
            : null;
      let width = raw;
      let magnet = false;
      if (snapshot.moved && snapshot.snap > 0) {
        const snapped = snapDisplacement((raw - natural) / scale, snapshot.snap);
        width = clampDraggedWidth(natural + snapped * scale, column);
      } else if (snapshot.moved && Math.abs((raw - natural) / scale) <= ZERO_MAGNET) {
        width = natural;
        magnet = true;
      }
      return { width, natural, raw, moved: snapshot.moved, magnet, clampedEdge, scale };
    }

    /**
     * Width a sidebar drag currently renders at. Both native handles write the
     * live column border back into `style.left` on every frame, so the readout
     * stays exact at the clamped fractional limits of the right sidebar without
     * re-deriving the layout. The baseline stays in native terms: 280 px for the
     * left sidebar, max(300, round(45% * viewport)) for the right one.
     */
    function sidebarGeometry(snapshot) {
      const parsed = Number.parseFloat(snapshot.handle.style.left);
      const border = Number.isFinite(parsed) ? parsed : snapshot.border;
      snapshot.border = border;
      if (snapshot.side === 'sidebar') {
        const live = border;
        const natural = SIDEBAR_DEFAULT;
        const displacement = live - natural;
        // The left sidebar's movable edge is its right border: growing the
        // column moves that edge right, so a wider-than-default sidebar points
        // right (mirrors the content handles, where the arrow follows the
        // dragged edge's physical movement).
        const direction =
          Math.abs(displacement) < 0.005 ? null : displacement > 0 ? 'right' : 'left';
        return { border, live, natural, displacement, direction };
      }
      const live = snapshot.viewport - border;
      const natural = rightbarDefault(snapshot.viewport);
      const displacement = live - natural;
      // The right sidebar's movable edge is its left border: growing the
      // column moves that edge left, so a wider-than-default sidebar points
      // left (same "arrow follows the dragged edge" rule as the content side).
      const direction =
        Math.abs(displacement) < 0.005 ? null : displacement > 0 ? 'left' : 'right';
      return { border, live, natural, displacement, direction };
    }

    /**
     * While a snapped (or zero-magnet) drag runs the readout drives the rendered
     * column width by overriding the preference variable locally on the content
     * body. The native handle is a child of that body, so it follows the edge too.
     * Sidebar handles never get written: the native sidebars are read-only here.
     */
    function applyHostWidth(body, width) {
      body.style.setProperty(HOST_WIDTH_VAR, `${width}px`);
    }

    function resetHostWidth(body) {
      body.style.removeProperty(HOST_WIDTH_VAR);
    }

    /**
     * DSH 0.4.0+ renders the transcript from `--dsh-chat-content-width-resolved`.
     * Overriding that inline on the body wins over the native handle's raw
     * `--dsh-chat-user-width` writes without racing its rAF frames.
     */
    function applyAxisOverride(body, width) {
      body.style.setProperty(CONTENT_WIDTH_RESOLVED_VAR, `${width}px`);
    }

    function releaseAxisOverride(body) {
      body.style.removeProperty(CONTENT_WIDTH_RESOLVED_VAR);
    }

    /**
     * Frame-wide readout. It stays mounted so a drag frame only mutates the
     * existing nodes: no forced layout reads and no React renders per frame.
     */
    function Readout() {
      const boxRef = React.useRef(null);
      const chipRef = React.useRef(null);
      const beforeRef = React.useRef(null);
      const numberRef = React.useRef(null);
      const afterRef = React.useRef(null);

      React.useEffect(() => {
        let drag = null;
        let frame = 0;
        let pointer = null;

        const pulseChip = () => {
          const chip = chipRef.current;
          if (!chip || typeof chip.animate !== 'function') return;
          chip.animate(
            [
              { transform: 'scale(1)' },
              { transform: 'scale(1.08)' },
              { transform: 'scale(1)' },
            ],
            { duration: 110, easing: 'ease-out' },
          );
        };

        const isVisible = (element) => {
          const rect = element.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0;
        };

        const stop = (options = {}) => {
          const current = drag;
          drag = null;
          pointer = null;
          if (frame) cancelAnimationFrame(frame);
          frame = 0;
          const box = boxRef.current;
          if (box) {
            box.style.display = 'none';
            box.removeAttribute('data-clamped');
          }
          if (current && current.kind === 'content' && !options.keepHostOverride) {
            if (current.bodyAxis) releaseAxisOverride(current.body);
            else resetHostWidth(current.body);
          }
        };

        const paint = () => {
          frame = 0;
          if (!drag || !pointer) return;
          const box = boxRef.current;
          const number = numberRef.current;
          const before = beforeRef.current;
          const after = afterRef.current;
          if (!box || !number || !before || !after) return;

          let distance;
          let direction;
          let arrowBefore;
          let transform;
          let clamped = null;

          if (drag.kind === 'content') {
            const { side, centerX, bodyWidth, body, scale, bodyAxis } = drag;
            const { width, natural, moved, magnet, clampedEdge } = dragGeometry(drag);
            clamped = moved && clampedEdge ? clampedEdge : null;
            const override = moved && (drag.snap > 0 || magnet);
            if (override) {
              if (drag.appliedWidth !== width) {
                if (bodyAxis) applyAxisOverride(body, width);
                else applyHostWidth(body, width);
                drag.appliedWidth = width;
              }
            } else if (drag.appliedWidth !== null) {
              if (bodyAxis) releaseAxisOverride(body);
              else resetHostWidth(body);
              drag.appliedWidth = null;
            }
            const displacement = (width - natural) / scale;
            distance = quantize(Math.abs(displacement));
            direction =
              distance < 0.005
                ? null
                : displacement > 0
                  ? side === 'left'
                    ? 'left'
                    : 'right'
                  : side === 'left'
                    ? 'right'
                    : 'left';
            const jumped = drag.lastShown !== null && Math.abs(distance - drag.lastShown) > 0.004;
            const magnetFlipped = drag.lastMagnet !== magnet;
            if (jumped && (drag.snap > 0 || magnetFlipped)) pulseChip();
            drag.lastShown = distance;
            drag.lastMagnet = magnet;
            // The native strips sit 24px outside the content column and shift
            // with the end reserve; each side's strip grows inward from there.
            // The reserve can appear or vanish mid-drag (that is also what flips
            // the native scale between 1 and 2), so read it on every frame.
            const endInset = readEndInset(body);
            drag.endInset = endInset;
            const gutter =
              side === 'left'
                ? Math.max(0, Math.min(10, (bodyWidth - endInset - width) / 2 - 48))
                : Math.max(0, Math.min(10, (bodyWidth + endInset - width) / 2 - 48));
            const x =
              side === 'left'
                ? centerX - endInset / 2 - width / 2 - 24 - gutter / 2
                : centerX - endInset / 2 + width / 2 + 24 + gutter / 2;
            const left = Math.min(Math.max(x, 44), Math.max(44, window.innerWidth - 44));
            const top = Math.min(
              Math.max(window.innerHeight / 2, 20),
              Math.max(20, window.innerHeight - 20),
            );
            transform = `translate3d(${left}px, ${top}px, 0) translate(-50%, -50%)`;
            arrowBefore = side === 'left';
          } else {
            const geometry = sidebarGeometry(drag);
            // The native handle swallows sub-pixel deltas and clamps at its two
            // bounds. The handle element can only tell us the committed width, so
            // a committed width that stops following the pointer while the pointer
            // keeps pressing in one direction means that bound was reached. Two
            // consecutive frames are required to ignore the one-frame commit lag.
            const liveChanged =
              drag.lastLive === null || Math.abs(geometry.live - drag.lastLive) > 0.005;
            if (liveChanged) {
              drag.lastChangePointerX = pointer.x;
              drag.clampCandidate = null;
              drag.clampFrames = 0;
            } else {
              const offset = pointer.x - drag.lastChangePointerX;
              const widening = drag.side === 'sidebar' ? offset : -offset;
              const candidate = widening > 2 ? 'max' : widening < -2 ? 'min' : null;
              if (candidate && candidate === drag.clampCandidate) drag.clampFrames += 1;
              else {
                drag.clampCandidate = candidate;
                drag.clampFrames = 0;
              }
              if (drag.clampCandidate && drag.clampFrames >= 2) clamped = drag.clampCandidate;
            }
            drag.lastLive = geometry.live;
            distance = quantize(Math.abs(geometry.displacement));
            direction = geometry.direction;
            arrowBefore = drag.side === 'sidebar';
            const x =
              drag.side === 'sidebar'
                ? geometry.border + SIDEBAR_CHIP_GAP
                : geometry.border - SIDEBAR_CHIP_GAP;
            const left = Math.min(Math.max(x, 8), Math.max(8, window.innerWidth - 8));
            const top = Math.min(
              Math.max(window.innerHeight / 2, 20),
              Math.max(20, window.innerHeight - 20),
            );
            transform =
              drag.side === 'sidebar'
                ? `translate3d(${left}px, ${top}px, 0) translate(0, -50%)`
                : `translate3d(${left}px, ${top}px, 0) translate(-100%, -50%)`;
          }

          number.textContent = distance.toFixed(2);
          const slot = arrowBefore ? before : after;
          const other = arrowBefore ? after : before;
          other.style.display = 'none';
          other.style.opacity = '';
          if (direction === null) {
            slot.style.display = 'none';
            slot.style.opacity = '';
          } else {
            slot.style.display = 'inline-flex';
            slot.style.opacity = clamped ? '0.35' : '';
            const svg = slot.firstElementChild;
            const path = svg && svg.firstElementChild;
            if (path) {
              path.setAttribute('d', direction === 'right' ? 'M0 0L0 8L5 4Z' : 'M5 0L5 8L0 4Z');
            }
          }
          if (clamped) {
            if (clamped !== drag.lastClamped) pulseChip();
            box.setAttribute('data-clamped', clamped);
          } else {
            box.removeAttribute('data-clamped');
          }
          drag.lastClamped = clamped;
          box.style.transform = transform;
          box.style.display = 'inline-flex';
          // Keep the loop alive while the pointer is down: the host commits its
          // drag frame after this callback, so an event-driven paint alone would
          // keep showing the previous frame's width between pointer moves.
          if (drag) frame = requestAnimationFrame(paint);
        };

        const schedule = () => {
          if (!frame) frame = requestAnimationFrame(paint);
        };

        const refreshMetrics = () => {
          if (!drag) return;
          if (drag.kind === 'content') {
            const rect = drag.body.getBoundingClientRect();
            drag.column = drag.body.offsetWidth;
            drag.centerX = rect.left + rect.width / 2;
            drag.bodyWidth = rect.width;
            drag.endInset = readEndInset(drag.body);
          } else {
            drag.viewport = drag.frame.getBoundingClientRect().width;
          }
          schedule();
        };

        /**
         * The host commits its continuous width synchronously in the same
         * pointerup event, so the final width is written one task later to win.
         */
        const finalizeSnappedWidth = (width, snapshot) => {
          window.setTimeout(() => {
            try {
              if (snapshot.bodyAxis) {
                snapshot.body.style.setProperty(HOST_WIDTH_VAR, `${width}px`);
              } else {
                const parent = snapshot.body.parentElement;
                if (parent) parent.style.setProperty(HOST_WIDTH_VAR, `${width}px`);
              }
              window.localStorage.setItem(HOST_WIDTH_KEY, String(width));
            } catch (error) {
              // If storage is unavailable the rendered width still snaps.
            }
            if (snapshot.bodyAxis) releaseAxisOverride(snapshot.body);
            else resetHostWidth(snapshot.body);
          }, 0);
        };

        /**
         * Releasing on the 0.00 magnet means "use the default width": drop the
         * host preference so the column returns to its responsive default.
         */
        const finalizeDefaultWidth = (snapshot) => {
          window.setTimeout(() => {
            try {
              if (snapshot.bodyAxis) {
                snapshot.body.style.removeProperty(HOST_WIDTH_VAR);
              } else {
                const parent = snapshot.body.parentElement;
                if (parent) parent.style.removeProperty(HOST_WIDTH_VAR);
              }
              window.localStorage.removeItem(HOST_WIDTH_KEY);
            } catch (error) {
              // If storage is unavailable the rendered width still resets.
            }
            if (snapshot.bodyAxis) releaseAxisOverride(snapshot.body);
            else resetHostWidth(snapshot.body);
          }, 0);
        };

        const onPointerDown = (event) => {
          if (drag || event.button !== 0) return;
          const target = event.target;
          if (!target || typeof target.closest !== 'function') return;

          const contentHandle = target.closest(HANDLE_SELECTOR);
          if (contentHandle) {
            const body = contentHandle.closest(CONTENT_SELECTOR);
            if (!body) return;
            const side = contentHandle.getAttribute('data-width-handle');
            if (side !== 'left' && side !== 'right') return;
            if (!isVisible(contentHandle)) return;
            const bodyRect = body.getBoundingClientRect();
            const bodyAxis = usesBodyAxis(body);
            if (!bodyAxis) resetHostWidth(body);
            const base = currentWidth(body, bodyAxis);
            drag = {
              kind: 'content',
              side,
              handle: contentHandle,
              body,
              bodyAxis,
              base,
              widthCursor: base,
              lastPointerX: event.clientX,
              moved: false,
              originX: event.clientX,
              pointerId: event.pointerId,
              column: body.offsetWidth,
              centerX: bodyRect.left + bodyRect.width / 2,
              bodyWidth: bodyRect.width,
              endInset: readEndInset(body),
              scale: widthPerPixel(body, bodyAxis),
              snap: getSnapStep(),
              appliedWidth: null,
              lastShown: null,
              lastMagnet: false,
              lastClamped: null,
            };
            pointer = { x: event.clientX, y: event.clientY };
            schedule();
            return;
          }

          const sideHandle = target.closest(SIDEBAR_HANDLE_SELECTOR);
          if (!sideHandle) return;
          if (!isVisible(sideHandle)) return;
          const side = sideHandle.getAttribute('data-side');
          if (side !== 'sidebar' && side !== 'rightbar') return;
          const frameElement = sideHandle.parentElement;
          if (!frameElement) return;
          const frameRect = frameElement.getBoundingClientRect();
          if (!(frameRect.width > 0)) return;
          drag = {
            kind: 'sidebar',
            side,
            handle: sideHandle,
            frame: frameElement,
            viewport: frameRect.width,
            border: Number.parseFloat(sideHandle.style.left) || 0,
            pointerId: event.pointerId,
            lastLive: null,
            lastChangePointerX: event.clientX,
            clampCandidate: null,
            clampFrames: 0,
            lastClamped: null,
          };
          pointer = { x: event.clientX, y: event.clientY };
          schedule();
        };

        /**
         * Advance the raw width cursor like the native handle: each pointer
         * move adds outward travel times the live scale (2 centered, 1 with an
         * end reserve). The cursor stays unclamped; dragGeometry resolves it.
         */
        const advanceContentCursor = (current, clientX) => {
          if (current.kind !== 'content') return;
          const delta = clientX - current.lastPointerX;
          if (delta === 0) return;
          current.lastPointerX = clientX;
          const scale = widthPerPixel(current.body, current.bodyAxis);
          current.scale = scale;
          const outward = current.side === 'right' ? delta : -delta;
          current.widthCursor += outward * scale;
          if (clientX !== current.originX) current.moved = true;
        };

        const onPointerMove = (event) => {
          if (!drag || event.pointerId !== drag.pointerId) return;
          if (event.buttons === 0) {
            stop();
            return;
          }
          if (drag.kind === 'content') advanceContentCursor(drag, event.clientX);
          pointer = { x: event.clientX, y: event.clientY };
          schedule();
        };

        const onPointerUp = (event) => {
          if (!drag || event.pointerId !== drag.pointerId) return;
          const current = drag;
          if (current.kind !== 'content') {
            stop();
            return;
          }
          advanceContentCursor(current, event.clientX);
          const moved = current.moved;
          const geometry = moved ? dragGeometry(current) : null;
          const magnetRelease = Boolean(geometry && geometry.magnet);
          stop({ keepHostOverride: moved && (current.snap > 0 || magnetRelease) });
          if (!moved || !geometry) return;
          if (current.snap > 0) finalizeSnappedWidth(geometry.width, current);
          else if (magnetRelease) finalizeDefaultWidth(current);
        };

        const onPointerCancel = (event) => {
          if (!drag || event.pointerId !== drag.pointerId) return;
          stop();
        };

        const onLostPointerCapture = (event) => {
          if (!drag || event.target !== drag.handle) return;
          stop();
        };

        window.addEventListener('pointerdown', onPointerDown, true);
        window.addEventListener('pointermove', onPointerMove, true);
        window.addEventListener('pointerup', onPointerUp, true);
        window.addEventListener('pointercancel', onPointerCancel, true);
        window.addEventListener('lostpointercapture', onLostPointerCapture, true);
        window.addEventListener('blur', stop);
        window.addEventListener('resize', refreshMetrics);

        return () => {
          window.removeEventListener('pointerdown', onPointerDown, true);
          window.removeEventListener('pointermove', onPointerMove, true);
          window.removeEventListener('pointerup', onPointerUp, true);
          window.removeEventListener('pointercancel', onPointerCancel, true);
          window.removeEventListener('lostpointercapture', onLostPointerCapture, true);
          window.removeEventListener('blur', stop);
          window.removeEventListener('resize', refreshMetrics);
          stop();
        };
      }, []);

      const boxStyle = {
        position: 'fixed',
        left: 0,
        top: 0,
        display: 'none',
        zIndex: 1000,
        pointerEvents: 'none',
        willChange: 'transform',
        transform: 'translate3d(0px, 0px, 0) translate(-50%, -50%)',
      };
      const chipStyle = {
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        padding: '3px 7px',
        border: '1px solid var(--dsw-alias-border-l2)',
        borderRadius: 6,
        background: 'var(--dsw-alias-bg-layer-2)',
        color: 'var(--dsw-alias-label-primary)',
        boxShadow: '0 2px 6px rgba(0, 0, 0, 0.22)',
        fontVariantNumeric: 'tabular-nums',
        whiteSpace: 'nowrap',
        lineHeight: '16px',
        fontSize: 13,
      };
      const numberStyle = { fontWeight: 500 };
      const arrowSlotStyle = {
        display: 'none',
        alignItems: 'center',
        color: 'var(--dsw-alias-label-tertiary)',
      };
      const arrowSvgStyle = { display: 'block', transform: `translateY(${ARROW_NUDGE_Y}px)` };

      const arrow = () =>
        h(
          'svg',
          { width: 5, height: 8, viewBox: '0 0 5 8', style: arrowSvgStyle, 'aria-hidden': 'true' },
          h('path', { d: 'M5 0L5 8L0 4Z', fill: 'currentColor' }),
        );

      return h(
        'div',
        { ref: boxRef, style: boxStyle, 'aria-hidden': 'true', 'data-content-width-ruler': '' },
        h(
          'div',
          { ref: chipRef, style: chipStyle },
          h('span', { ref: beforeRef, style: arrowSlotStyle }, arrow()),
          h('span', { ref: numberRef, style: numberStyle }, '0.00'),
          h('span', { ref: afterRef, style: arrowSlotStyle }, arrow()),
        ),
      );
    }

    const rowStyle = {
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      padding: '16px 0',
      borderBottom: '0.5px solid var(--dsw-alias-border-l2)',
      color: 'var(--dsw-alias-label-primary)',
    };
    const rowTextStyle = {
      flex: '1 1 auto',
      minWidth: 0,
      display: 'flex',
      flexDirection: 'column',
      gap: 4,
      paddingRight: 24,
    };
    const rowTitleStyle = {
      fontSize: 14,
      fontWeight: 400,
      lineHeight: '22px',
      color: 'var(--dsw-alias-label-primary)',
    };
    const rowDescStyle = {
      fontSize: 12,
      fontWeight: 400,
      lineHeight: '18px',
      color: 'var(--dsw-alias-label-tertiary)',
    };
    const groupStyle = {
      display: 'inline-flex',
      alignItems: 'center',
      gap: 2,
      padding: 2,
      height: 36,
      flex: 'none',
      borderRadius: 'var(--dsw-radius-md)',
      background: 'var(--dsw-alias-bg-module-platform)',
    };
    const baseButtonStyle = {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      minWidth: 32,
      height: 32,
      padding: '0 8px',
      border: 'none',
      borderRadius: 6,
      background: 'transparent',
      color: 'var(--dsw-alias-label-secondary)',
      font: 'inherit',
      fontSize: 13,
      lineHeight: '18px',
      cursor: 'pointer',
    };
    const activeButtonStyle = {
      ...baseButtonStyle,
      background: 'var(--dsw-alias-bg-base)',
      color: 'var(--dsw-alias-label-primary)',
    };

    function SettingsRow() {
      const [step, setStep] = React.useState(getSnapStep);

      React.useEffect(() => {
        const listener = (value) => setStep(value);
        snapState.listeners.add(listener);
        return () => {
          snapState.listeners.delete(listener);
        };
      }, []);

      return h(
        'div',
        { style: rowStyle },
        h(
          'div',
          { style: rowTextStyle },
          h('div', { style: rowTitleStyle }, '位置吸附'),
          h(
            'div',
            { style: rowDescStyle },
            '仅作用于会话正文宽度。拖动正文宽度时，正文边界按所选步长吸附移动，读数同步跳动；左右侧边栏的读数按原生 1 px 步进，不受此处设置影响。默认步长：2。',
          ),
        ),
        h(
          'div',
          { style: groupStyle, role: 'group', 'aria-label': '正文宽度位置吸附步长' },
          SNAP_OPTIONS.map((option) => {
            const active = option.value === step;
            return h(
              'button',
              {
                key: option.value,
                type: 'button',
                title: option.hint,
                'aria-pressed': active,
                onClick: () => setSnapStep(option.value),
                style: active ? activeButtonStyle : baseButtonStyle,
              },
              option.label,
            );
          }),
        ),
      );
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('shell.overlay', () =>
          ctx.slots.register(
            { name: 'shell.overlay', id: 'content-width-ruler', order: 100 },
            Readout,
          ),
        );
        ctx.slots.inject('settings.general.item', () =>
          ctx.slots.register(
            { name: 'settings.general.item', id: 'content-width-ruler-snap', order: 25 },
            SettingsRow,
          ),
        );
      },
    };
  },
});
