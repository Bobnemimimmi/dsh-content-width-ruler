window.__ModuleLoader__.load({
  id: 'dsh-content-width-ruler',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    // Mirrors the native conversation content-width rules of DSH 0.2.2-rc.5.
    const DEFAULT_MIN = 680;
    const DEFAULT_MAX = 920;
    const DEFAULT_RATIO = 0.64;
    const PREF_MIN = 640;
    const EDGE_BUDGET = 176;
    const DISPLAY_STEP = 10; // quantize the readout to 0.1 CSS px

    // Even with snapping off, the 0.00 default position keeps a tiny magnet:
    // while the one-side displacement stays within this many display px the
    // rendered edge stays exactly on the default width.
    const ZERO_MAGNET = 1;

    // The arrow should sit on the optical center of the digits, which is a
    // little lower than the line-box center because of font metrics.
    const ARROW_NUDGE_Y = 1.5;

    const HANDLE_SELECTOR = '[data-width-handle]';
    const CONTENT_SELECTOR = '[data-conversation-content]';
    const CURSOR_MASK_RULE = '* { cursor: none !important; }';

    // Native content-width preference (read on release when snapping is on).
    const HOST_WIDTH_KEY = 'dsh.conversation.contentWidth';
    const HOST_WIDTH_VAR = '--dsh-chat-user-width';

    const SNAP_KEY = 'dsh-content-width-ruler.snapStep';
    const SNAP_DEFAULT = 2;
    const SNAP_OPTIONS = [
      { value: 0, label: '关', hint: '关闭位置吸附（原生连续拖动，仅保留默认宽度 0.00 的磁吸）' },
      { value: 1, label: '1', hint: '正文边界每次移动 1 像素' },
      { value: 2, label: '2', hint: '正文边界每次移动 2 像素（默认）' },
      { value: 5, label: '5', hint: '正文边界每次移动 5 像素' },
      { value: 10, label: '10', hint: '正文边界每次移动 10 像素' },
    ];

    let cursorMask = null;
    const snapState = { value: null, listeners: new Set() };

    function defaultWidth(columnWidth) {
      return Math.max(DEFAULT_MIN, Math.min(columnWidth * DEFAULT_RATIO, DEFAULT_MAX));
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

    function storedWidth(body) {
      const holder = body.parentElement || body;
      const raw = holder.style.getPropertyValue(HOST_WIDTH_VAR);
      const value = Number.parseFloat(raw);
      return Number.isFinite(value) && value > 0 ? value : null;
    }

    function currentWidth(body) {
      const column = body.offsetWidth;
      const stored = storedWidth(body);
      if (stored !== null) return clampDraggedWidth(stored, column);
      return defaultWidth(column);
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
     * Width a drag would render at the current pointer X. Snapping on: the width
     * follows the step grid. Snapping off: the width stays continuous except for
     * a small magnet that holds the edge on the default width (0.00).
     */
    function dragGeometry(snapshot, clientX) {
      const deltaX = clientX - snapshot.originX;
      const moved = deltaX !== 0;
      const outward = snapshot.side === 'right' ? deltaX : -deltaX;
      const natural = defaultWidth(snapshot.column);
      const raw = clampDraggedWidth(snapshot.base + outward * 2, snapshot.column);
      let width = raw;
      let magnet = false;
      if (moved && snapshot.snap > 0) {
        const snapped = snapDisplacement((raw - natural) / 2, snapshot.snap);
        width = clampDraggedWidth(natural + snapped * 2, snapshot.column);
      } else if (moved && Math.abs((raw - natural) / 2) <= ZERO_MAGNET) {
        width = natural;
        magnet = true;
      }
      return { width, natural, raw, moved, magnet };
    }

    /**
     * While a snapped (or zero-magnet) drag runs the readout drives the rendered
     * column width by overriding the preference variable locally on the content
     * body. The native handle is a child of that body, so it follows the edge too.
     */
    function applyHostWidth(body, width) {
      body.style.setProperty(HOST_WIDTH_VAR, `${width}px`);
    }

    function resetHostWidth(body) {
      body.style.removeProperty(HOST_WIDTH_VAR);
    }

    function addCursorMask() {
      if (cursorMask) return;
      try {
        if (typeof CSSStyleSheet === 'function' && 'adoptedStyleSheets' in document) {
          const sheet = new CSSStyleSheet();
          sheet.replaceSync(CURSOR_MASK_RULE);
          document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
          cursorMask = { type: 'sheet', sheet };
          return;
        }
      } catch (error) {
        // Fall through to a temporary style element.
      }
      try {
        const element = document.createElement('style');
        element.textContent = CURSOR_MASK_RULE;
        (document.head || document.documentElement).appendChild(element);
        cursorMask = { type: 'element', element };
      } catch (error) {
        cursorMask = null;
      }
    }

    function removeCursorMask() {
      const mask = cursorMask;
      if (!mask) return;
      try {
        if (mask.type === 'sheet') {
          document.adoptedStyleSheets = [...document.adoptedStyleSheets].filter(
            (sheet) => sheet !== mask.sheet,
          );
        } else if (mask.element.parentNode) {
          mask.element.parentNode.removeChild(mask.element);
        }
      } catch (error) {
        // Keep the reference so a later attempt can still restore the cursor.
        return;
      }
      if (cursorMask === mask) cursorMask = null;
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

        const stop = (options = {}) => {
          const current = drag;
          drag = null;
          pointer = null;
          if (frame) cancelAnimationFrame(frame);
          frame = 0;
          removeCursorMask();
          const box = boxRef.current;
          if (box) box.style.display = 'none';
          if (current && !options.keepHostOverride) resetHostWidth(current.body);
        };

        const paint = () => {
          frame = 0;
          if (!drag || !pointer) return;
          const { side, centerX, bodyWidth, body } = drag;
          const { width, natural, moved, magnet } = dragGeometry(drag, pointer.x);
          const override = moved && (drag.snap > 0 || magnet);
          if (override) {
            if (drag.appliedWidth !== width) {
              applyHostWidth(body, width);
              drag.appliedWidth = width;
            }
          } else if (drag.appliedWidth !== null) {
            resetHostWidth(body);
            drag.appliedWidth = null;
          }
          const displacement = (width - natural) / 2;
          const magnitude = Math.abs(displacement);
          const distance = drag.snap > 0 ? magnitude : quantize(magnitude);
          const direction =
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
          // The native strip is centered 24px outside the content column and
          // grows inward from there, so its center is analytic from the width.
          const gutter = Math.max(0, Math.min(10, (bodyWidth - width) / 2 - 48));
          const x =
            side === 'left'
              ? centerX - width / 2 - 24 - gutter / 2
              : centerX + width / 2 + 24 + gutter / 2;
          const y = pointer.y;
          const box = boxRef.current;
          const number = numberRef.current;
          if (!box || !number || !beforeRef.current || !afterRef.current) return;

          number.textContent = distance.toFixed(2);
          const slot = side === 'left' ? beforeRef.current : afterRef.current;
          const other = side === 'left' ? afterRef.current : beforeRef.current;
          other.style.display = 'none';
          if (direction === null) {
            slot.style.display = 'none';
          } else {
            slot.style.display = 'inline-flex';
            const svg = slot.firstElementChild;
            const path = svg && svg.firstElementChild;
            if (path) {
              path.setAttribute('d', direction === 'right' ? 'M0 0L0 8L5 4Z' : 'M5 0L5 8L0 4Z');
            }
          }
          const left = Math.min(Math.max(x, 44), Math.max(44, window.innerWidth - 44));
          const top = Math.min(Math.max(y, 20), Math.max(20, window.innerHeight - 20));
          box.style.transform = `translate3d(${left}px, ${top}px, 0) translate(-50%, -50%)`;
          box.style.display = 'inline-flex';
        };

        const schedule = () => {
          if (!frame) frame = requestAnimationFrame(paint);
        };

        const refreshMetrics = () => {
          if (!drag) return;
          const rect = drag.body.getBoundingClientRect();
          drag.column = drag.body.offsetWidth;
          drag.centerX = rect.left + rect.width / 2;
          drag.bodyWidth = rect.width;
          schedule();
        };

        /**
         * The host commits its continuous width synchronously in the same
         * pointerup event, so the final width is written one task later to win.
         */
        const finalizeSnappedWidth = (width, snapshot) => {
          window.setTimeout(() => {
            try {
              const parent = snapshot.body.parentElement;
              if (parent) parent.style.setProperty(HOST_WIDTH_VAR, `${width}px`);
              window.localStorage.setItem(HOST_WIDTH_KEY, String(width));
            } catch (error) {
              // If storage is unavailable the rendered width still snaps.
            }
            resetHostWidth(snapshot.body);
          }, 0);
        };

        /**
         * Releasing on the 0.00 magnet means "use the default width": drop the
         * host preference so the column returns to its responsive default.
         */
        const finalizeDefaultWidth = (snapshot) => {
          window.setTimeout(() => {
            try {
              const parent = snapshot.body.parentElement;
              if (parent) parent.style.removeProperty(HOST_WIDTH_VAR);
              window.localStorage.removeItem(HOST_WIDTH_KEY);
            } catch (error) {
              // If storage is unavailable the rendered width still resets.
            }
            resetHostWidth(snapshot.body);
          }, 0);
        };

        const onPointerDown = (event) => {
          if (drag || event.button !== 0) return;
          const target = event.target;
          if (!target || typeof target.closest !== 'function') return;
          const handle = target.closest(HANDLE_SELECTOR);
          if (!handle) return;
          const body = handle.closest(CONTENT_SELECTOR);
          if (!body) return;
          const side = handle.getAttribute('data-width-handle');
          if (side !== 'left' && side !== 'right') return;
          const rect = handle.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          const bodyRect = body.getBoundingClientRect();
          resetHostWidth(body);
          drag = {
            side,
            handle,
            body,
            base: currentWidth(body),
            originX: event.clientX,
            pointerId: event.pointerId,
            column: body.offsetWidth,
            centerX: bodyRect.left + bodyRect.width / 2,
            bodyWidth: bodyRect.width,
            snap: getSnapStep(),
            appliedWidth: null,
            lastShown: null,
            lastMagnet: false,
          };
          pointer = { x: event.clientX, y: event.clientY };
          addCursorMask();
          schedule();
        };

        const onPointerMove = (event) => {
          if (!drag || event.pointerId !== drag.pointerId) return;
          if (event.buttons === 0) {
            stop();
            return;
          }
          pointer = { x: event.clientX, y: event.clientY };
          schedule();
        };

        const onPointerUp = (event) => {
          if (!drag || event.pointerId !== drag.pointerId) return;
          const current = drag;
          const moved = event.clientX !== current.originX;
          const geometry = moved ? dragGeometry(current, event.clientX) : null;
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
            '拖动正文宽度时，正文边界按所选步长吸附移动，读数同步跳动，关闭后恢复原生连续拖动。默认步长：2。',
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
